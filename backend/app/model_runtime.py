"""
=============================================================================
ResearchSathi - Model Runtime: Quantization, Device Routing & Inference Setup
=============================================================================

Single place that decides *how* every local model is loaded:

  Device routing   : CUDA -> MPS -> CPU (override with RS_DEVICE)
  LLM precision    : NF4 4-bit (bitsandbytes, bf16/fp16 compute, double quant),
                     INT8 (LLM.int8), FP16/BF16, or CPU dynamic INT8.
                     Override with RS_LLM_QUANT = auto|nf4|int8|fp16|fp32
  Encoder precision: (embedding / NLI cross-encoder / reranker / classifier)
                     CUDA -> FP16 (or bnb INT8), CPU -> torch dynamic INT8,
                     MPS -> FP16. Override with RS_ENCODER_QUANT = auto|fp16|int8|fp32
  Attention kernel : FlashAttention-2 when `flash_attn` is importable and the
                     dtype is half precision, otherwise PyTorch SDPA.
  KV cache         : enabled for every generate() call (use_cache=True).

Every load is recorded in RUNTIME_REGISTRY so /api/health/runtime can report the
real device, precision and memory footprint of each model.
"""

import importlib
import importlib.util
import os
import gc
import time
import logging
from typing import Any, Dict, List, Optional, Tuple

import torch
import torch.ao.quantization

from app.core.config import get_settings
from app.core.exceptions import VRAMExceededError

logger = logging.getLogger("researchsathi.model_runtime")

RUNTIME_REGISTRY: Dict[str, Dict[str, Any]] = {}

# Set CUDA allocator configuration for fragmented allocation mitigation on platforms supporting it
if os.name != "nt" and "PYTORCH_CUDA_ALLOC_CONF" not in os.environ:
    os.environ["PYTORCH_CUDA_ALLOC_CONF"] = "expandable_segments:True"

# Hard VRAM guard for NVIDIA RTX 4050 Profile (<= 2,176 MB)
HARD_VRAM_CEILING_MB = get_settings().VRAM_BUDGET_MB

# TF32 matmuls on Ampere+ are free speed for the fp32 paths.
try:
    torch.backends.cuda.matmul.allow_tf32 = True
    torch.backends.cudnn.allow_tf32 = True
    torch.set_float32_matmul_precision("high")
    torch.set_num_threads(min(4, os.cpu_count() or 1))
    if torch.cuda.is_available():
        total_gpu_mb = torch.cuda.get_device_properties(0).total_memory / (1024 ** 2)
        fraction = min(1.0, HARD_VRAM_CEILING_MB / max(1.0, total_gpu_mb))
        torch.cuda.set_per_process_memory_fraction(fraction, 0)
        logger.info(f"[ModelRuntime] Enforced VRAM ceiling: {HARD_VRAM_CEILING_MB} MB ({fraction:.1%} of {total_gpu_mb:.0f} MB total)")
except Exception as e:
    logger.debug(f"[ModelRuntime] VRAM setup notice: {e}")


def get_vram_usage_mb() -> float:
    """Returns currently allocated CUDA VRAM in megabytes."""
    if torch.cuda.is_available():
        return round(torch.cuda.memory_allocated(0) / (1024 ** 2), 2)
    return 0.0


def check_vram_ceiling(extra_mb: float = 0.0) -> bool:
    """Verifies that current allocation plus extra_mb remains below 2,176 MB ceiling."""
    current = get_vram_usage_mb()
    return (current + extra_mb) <= HARD_VRAM_CEILING_MB


def assert_within_vram_budget(extra_mb: float = 0.0) -> None:
    """Raises VRAMExceededError if allocation breaches the hard 2,176 MB budget."""
    current = get_vram_usage_mb()
    if (current + extra_mb) > HARD_VRAM_CEILING_MB:
        raise VRAMExceededError(current_mb=current + extra_mb, ceiling_mb=HARD_VRAM_CEILING_MB)


def unload_model_from_vram(model_or_name: Any) -> None:
    """
    Explicit lifecycle manager: unloads model, triggers garbage collection,
    and flushes CUDA cache to guarantee clean VRAM handoff between pipeline stages.
    """
    if isinstance(model_or_name, str):
        if model_or_name in RUNTIME_REGISTRY:
            RUNTIME_REGISTRY.pop(model_or_name, None)
    del model_or_name
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()


# ---------------------------------------------------------------------------
# Capability detection
# ---------------------------------------------------------------------------
def has_module(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def detect_device() -> str:
    """CUDA -> MPS -> CPU, with RS_DEVICE override."""
    forced = os.getenv("RS_DEVICE", "").strip().lower()
    if forced in ("cuda", "mps", "cpu"):
        return forced
    if torch.cuda.is_available():
        return "cuda"
    mps = getattr(torch.backends, "mps", None)
    if mps is not None and mps.is_available():
        return "mps"
    return "cpu"


def bnb_usable(device: str) -> bool:
    """bitsandbytes only supports CUDA devices."""
    if device != "cuda" or not has_module("bitsandbytes"):
        return False
    try:
        importlib.import_module("bitsandbytes")
        return True
    except Exception:
        return False


def compute_dtype(device: str) -> torch.dtype:
    if device == "cuda":
        return torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    if device == "mps":
        return torch.float16
    return torch.float32


def attention_implementation(device: str, dtype: torch.dtype) -> str:
    """FlashAttention-2 where installed + supported, otherwise SDPA."""
    if device == "cuda" and dtype in (torch.float16, torch.bfloat16) and has_module("flash_attn"):
        return "flash_attention_2"
    return "sdpa"


def _dtype_kwarg(dtype: torch.dtype) -> Dict[str, Any]:
    """transformers >= 4.56 renamed torch_dtype -> dtype."""
    import transformers
    parts = transformers.__version__.split(".")
    try:
        major, minor = int(parts[0]), int(parts[1])
    except ValueError:
        major, minor = 5, 0
    return {"dtype": dtype} if (major, minor) >= (4, 56) else {"torch_dtype": dtype}


def resolve_llm_quant(device: str, requested: Optional[str] = None) -> str:
    """Returns one of nf4 | int8 | fp16 | bf16 | fp32 | int8-dynamic."""
    req = (requested or os.getenv("RS_LLM_QUANT", "auto")).strip().lower()
    if req in ("nf4", "int8") and not bnb_usable(device):
        print(f"[ModelRuntime] '{req}' needs bitsandbytes on CUDA; falling back on {device}.")
        req = "auto"
    if req != "auto":
        if req == "fp16" and device == "cpu":
            return "fp32"
        return req
    if device == "cuda":
        return "nf4" if bnb_usable(device) else "fp16"
    if device == "mps":
        return "fp16"
    return "int8-dynamic"


def resolve_encoder_quant(device: str, requested: Optional[str] = None) -> str:
    """Returns one of fp16 | int8 | int8-dynamic | fp32."""
    req = (requested or os.getenv("RS_ENCODER_QUANT", "auto")).strip().lower()
    if req == "int8":
        if bnb_usable(device):
            return "int8"
        return "int8-dynamic" if device == "cpu" else ("fp16" if device != "cpu" else "fp32")
    if req in ("fp16", "fp32"):
        return "fp32" if (req == "fp16" and device == "cpu") else req
    if device in ("cuda", "mps"):
        return "fp16"
    return "int8-dynamic"


# ---------------------------------------------------------------------------
# Footprint / registry helpers
# ---------------------------------------------------------------------------
def model_footprint_mb(model: Any) -> float:
    """Resident parameter + buffer memory in MB (works for bnb-quantized models)."""
    try:
        if hasattr(model, "get_memory_footprint"):
            return round(model.get_memory_footprint() / (1024 ** 2), 1)
    except Exception:
        pass
    total = 0
    for t in list(model.parameters()) + list(model.buffers()):
        total += t.numel() * t.element_size()
    return round(total / (1024 ** 2), 1)


def register_model(name: str, model: Any, device: str, quant: str, load_s: float, extra: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    info = {
        "device": device,
        "quantization": quant,
        "footprintMB": model_footprint_mb(model),
        "loadSeconds": round(load_s, 2),
        "warmedUp": False,
    }
    if extra:
        info.update(extra)
    RUNTIME_REGISTRY[name] = info
    print(f"[ModelRuntime] {name}: device={device} quant={quant} footprint={info['footprintMB']} MB load={info['loadSeconds']}s")
    return info


def mark_warm(name: str, warm_ms: float) -> None:
    if name in RUNTIME_REGISTRY:
        RUNTIME_REGISTRY[name]["warmedUp"] = True
        RUNTIME_REGISTRY[name]["warmupMs"] = round(warm_ms, 1)


def runtime_report() -> Dict[str, Any]:
    device = detect_device()
    gpu: Dict[str, Any] = {}
    if device == "cuda":
        props = torch.cuda.get_device_properties(0)
        gpu = {
            "name": props.name,
            "totalMB": round(props.total_memory / (1024 ** 2)),
            "allocatedMB": round(torch.cuda.memory_allocated(0) / (1024 ** 2), 1),
            "reservedMB": round(torch.cuda.memory_reserved(0) / (1024 ** 2), 1),
        }
    return {
        "device": device,
        "gpu": gpu,
        "bitsandbytes": bnb_usable(device),
        "flashAttention2": has_module("flash_attn"),
        "attention": attention_implementation(device, compute_dtype(device)),
        "models": RUNTIME_REGISTRY,
    }


# ---------------------------------------------------------------------------
# Encoders (classification / cross-encoder / sentence-embedding)
# ---------------------------------------------------------------------------
def quantize_module_dynamic_int8(model: Any) -> Any:
    """Post-training dynamic INT8 quantization of every nn.Linear (CPU kernels)."""
    if model is None:
        return None
    return torch.ao.quantization.quantize_dynamic(model, {torch.nn.Linear}, dtype=torch.qint8)


def load_sequence_classifier(
    model_id: str,
    name: str,
    device: Optional[str] = None,
    quant: Optional[str] = None,
    **from_pretrained_kwargs: Any,
) -> Tuple[Any, Any, str, str]:
    """
    Loads AutoModelForSequenceClassification with the encoder quantization policy.
    Returns (tokenizer, model, device, quant).
    """
    from transformers import AutoTokenizer, AutoModelForSequenceClassification

    device = device or detect_device()
    quant = resolve_encoder_quant(device, quant)
    t0 = time.time()

    tokenizer = AutoTokenizer.from_pretrained(model_id)
    kwargs = dict(from_pretrained_kwargs)

    if quant == "int8":  # bnb LLM.int8 on CUDA
        from transformers import BitsAndBytesConfig
        model = AutoModelForSequenceClassification.from_pretrained(
            model_id,
            quantization_config=BitsAndBytesConfig(load_in_8bit=True),
            device_map={"": 0},
            **kwargs,
        )
    elif quant == "fp16":
        model = AutoModelForSequenceClassification.from_pretrained(model_id, **_dtype_kwarg(torch.float16), **kwargs).to(device)
    elif quant == "int8-dynamic":
        model = AutoModelForSequenceClassification.from_pretrained(model_id, **kwargs)
        if model is not None:
            model = quantize_module_dynamic_int8(model.to("cpu"))
        device = "cpu"
    else:
        model = AutoModelForSequenceClassification.from_pretrained(model_id, **kwargs).to(device)

    model.eval()
    register_model(name, model, device, quant, time.time() - t0)
    return tokenizer, model, device, quant


def load_sentence_encoder(model_id: str, name: str, device: Optional[str] = None, quant: Optional[str] = None, fallback_id: Optional[str] = None):
    """SentenceTransformer / CrossEncoder-compatible loader with the same policy."""
    from sentence_transformers import SentenceTransformer

    device = device or detect_device()
    quant = resolve_encoder_quant(device, quant)
    t0 = time.time()

    def _load(mid: str):
        st_device = "cpu" if quant == "int8-dynamic" else device
        kwargs: Dict[str, Any] = {"device": st_device}
        if quant == "fp16":
            kwargs["model_kwargs"] = _dtype_kwarg(torch.float16)
        st = SentenceTransformer(mid, **kwargs)
        if quant == "int8-dynamic" and st is not None:
            st = quantize_module_dynamic_int8(st)
        return st

    try:
        model = _load(model_id)
    except Exception as e:
        if not fallback_id:
            raise
        print(f"[ModelRuntime] '{model_id}' failed ({e}); falling back to '{fallback_id}'.")
        model_id = fallback_id
        model = _load(model_id)

    eff_device = "cpu" if quant == "int8-dynamic" else device
    register_model(name, model, eff_device, quant, time.time() - t0, {"modelId": model_id})
    return model, eff_device, quant


def load_cross_encoder_reranker(model_id: str, name: str, device: Optional[str] = None, quant: Optional[str] = None):
    """Relevance cross-encoder (query, passage) -> score, quantized per encoder policy."""
    from sentence_transformers import CrossEncoder

    device = device or detect_device()
    quant = resolve_encoder_quant(device, quant)
    t0 = time.time()
    st_device = "cpu" if quant == "int8-dynamic" else device
    kwargs: Dict[str, Any] = {"device": st_device}
    if quant == "fp16":
        kwargs["model_kwargs"] = _dtype_kwarg(torch.float16)
    ce = CrossEncoder(model_id, **kwargs)
    if quant == "int8-dynamic" and ce is not None:
        ce = quantize_module_dynamic_int8(ce)
    register_model(name, ce, st_device, quant, time.time() - t0, {"modelId": model_id})
    return ce, st_device, quant


# ---------------------------------------------------------------------------
# Causal LLM
# ---------------------------------------------------------------------------
def load_causal_lm(model_id: str, name: str = "llm", device: Optional[str] = None, quant: Optional[str] = None) -> Tuple[Any, Any, str, str]:
    """
    Loads the instruction-tuned LLM with NF4 / INT8 / FP16 / dynamic-INT8 and the
    best available attention kernel. Returns (tokenizer, model, device, quant).
    """
    from transformers import AutoTokenizer, AutoModelForCausalLM, BitsAndBytesConfig

    device = device or detect_device()
    quant = resolve_llm_quant(device, quant)
    cdtype = compute_dtype(device)
    t0 = time.time()

    tokenizer = AutoTokenizer.from_pretrained(model_id, trust_remote_code=True)
    attn = attention_implementation(device, cdtype if quant not in ("fp32", "int8-dynamic") else torch.float32)

    common: Dict[str, Any] = {"trust_remote_code": True, "attn_implementation": attn}

    if quant == "nf4":
        bnb_cfg = BitsAndBytesConfig(
            load_in_4bit=True,
            bnb_4bit_quant_type="nf4",
            bnb_4bit_compute_dtype=cdtype,
            bnb_4bit_use_double_quant=True,
        )
        model = AutoModelForCausalLM.from_pretrained(model_id, quantization_config=bnb_cfg, device_map={"": 0}, **common)
    elif quant == "int8":
        bnb_cfg = BitsAndBytesConfig(load_in_8bit=True)
        model = AutoModelForCausalLM.from_pretrained(model_id, quantization_config=bnb_cfg, device_map={"": 0}, **common)
    elif quant in ("fp16", "bf16"):
        dt = torch.bfloat16 if quant == "bf16" else torch.float16
        model = AutoModelForCausalLM.from_pretrained(model_id, **_dtype_kwarg(dt), **common).to(device)
    elif quant == "int8-dynamic":
        model = AutoModelForCausalLM.from_pretrained(model_id, **_dtype_kwarg(torch.float32), **common)
        if model is not None:
            model = quantize_module_dynamic_int8(model.to("cpu"))
        device = "cpu"
    else:
        model = AutoModelForCausalLM.from_pretrained(model_id, **_dtype_kwarg(torch.float32), **common).to(device)

    model.eval()
    gen_cfg = getattr(model, "generation_config", None)
    if gen_cfg is not None:
        try:
            setattr(gen_cfg, "use_cache", True)
        except Exception:
            pass
    cfg = getattr(model, "config", None)
    if cfg is not None:
        try:
            setattr(cfg, "use_cache", True)
        except Exception:
            pass
    register_model(name, model, device, quant, time.time() - t0, {"modelId": model_id, "attention": attn})
    return tokenizer, model, device, quant


def generate_chat(
    tokenizer: Any,
    model: Any,
    device: str,
    messages: List[Dict[str, str]],
    max_new_tokens: int = 450,
    temperature: float = 0.1,
    top_p: float = 0.9,
    repetition_penalty: float = 1.1,
    max_input_tokens: int = 3072,
) -> str:
    """
    Chat-template + KV-cached generation. temperature<=0.05 -> greedy decoding.
    Left-truncates the prompt to `max_input_tokens` so VRAM for the KV cache is bounded.
    """
    prompt = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
    inputs = tokenizer(prompt, return_tensors="pt", truncation=False)
    if inputs["input_ids"].shape[1] > max_input_tokens:
        inputs["input_ids"] = inputs["input_ids"][:, -max_input_tokens:]
        inputs["attention_mask"] = inputs["attention_mask"][:, -max_input_tokens:]
    inputs = {k: v.to(device) for k, v in inputs.items()}

    gen_kwargs: Dict[str, Any] = {
        "max_new_tokens": max_new_tokens,
        "use_cache": True,
        "repetition_penalty": repetition_penalty,
        "pad_token_id": tokenizer.pad_token_id if tokenizer.pad_token_id is not None else tokenizer.eos_token_id,
    }
    if temperature and temperature > 0.05:
        gen_kwargs.update({"do_sample": True, "temperature": temperature, "top_p": top_p})
    else:
        gen_kwargs.update({"do_sample": False})

    with torch.inference_mode():
        if device == "cuda":
            from contextlib import AbstractContextManager
            from typing import cast as _cast
            with _cast(AbstractContextManager[Any], torch.amp.autocast(device_type="cuda", dtype=compute_dtype("cuda"))):
                out = model.generate(**inputs, **gen_kwargs)
        else:
            out = model.generate(**inputs, **gen_kwargs)
    new_tokens = out[0][inputs["input_ids"].shape[1]:]
    return tokenizer.decode(new_tokens, skip_special_tokens=True).strip()


# ---------------------------------------------------------------------------
# Warm-up (so the first user request does not pay CUDA-kernel / allocator cost)
# ---------------------------------------------------------------------------
def warmup_llm(tokenizer: Any, model: Any, device: str, name: str = "llm") -> None:
    t0 = time.time()
    try:
        generate_chat(tokenizer, model, device, [{"role": "user", "content": "Hello"}], max_new_tokens=4, temperature=0.0)
        mark_warm(name, (time.time() - t0) * 1000)
    except Exception as e:
        print(f"[ModelRuntime] LLM warm-up skipped: {e}")


def warmup_classifier(tokenizer: Any, model: Any, device: str, name: str) -> None:
    t0 = time.time()
    try:
        inputs = tokenizer("warm up", "warm up", return_tensors="pt", truncation=True, max_length=64)
        inputs = {k: v.to(device) for k, v in inputs.items() if k != "token_type_ids"} if device != "cpu" else {k: v for k, v in inputs.items() if k != "token_type_ids"}
        with torch.inference_mode():
            model(**inputs)
        mark_warm(name, (time.time() - t0) * 1000)
    except Exception as e:
        print(f"[ModelRuntime] {name} warm-up skipped: {e}")


def warmup_encoder(model: Any, name: str) -> None:
    t0 = time.time()
    try:
        model.encode(["warm up"] * 8, batch_size=8, show_progress_bar=False)
        mark_warm(name, (time.time() - t0) * 1000)
    except Exception as e:
        print(f"[ModelRuntime] {name} warm-up skipped: {e}")

