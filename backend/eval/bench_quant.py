"""
Real CUDA Quantization & VRAM Benchmark using Qwen/Qwen2.5-1.5B-Instruct.

Measures identical metrics across fp16, int8 (bitsandbytes), and nf4 (bitsandbytes)
using a fixed real paper text excerpt (backend/eval/sample.txt, ~4000 chars):
- Peak VRAM allocation (MB) via torch.cuda.max_memory_allocated()
- Sliding-window perplexity on the fixed text (max_length=256, stride=128)
- Generation latency (ms/token) and throughput (tokens/sec) for 100 new tokens
  (1 warmup run + average of 3 timed runs)
- Logit RMSE and MAE vs the fp16 reference logits on the fixed prefix

Does NOT import app.* so app.model_runtime's 2,176 MB per-process cap does not block
loading the fp16 baseline. Writes backend/eval/results/quant.json.
"""

from __future__ import annotations

import gc
import json
import math
import os
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")

import bitsandbytes as bnb  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
import transformers  # noqa: E402
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig  # noqa: E402

EVAL_DIR = Path(__file__).resolve().parent
SAMPLE_TXT = EVAL_DIR / "sample.txt"
RESULTS_DIR = EVAL_DIR / "results"
QUANT_JSON = RESULTS_DIR / "quant.json"

MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"
PPL_MAX_LEN = 256
PPL_STRIDE = 128
LOGIT_PREFIX_LEN = 128
GEN_NEW_TOKENS = 100
GEN_TIMED_RUNS = 3


def compute_sliding_perplexity(model: Any, input_ids: torch.Tensor) -> float:
    seq_len = int(input_ids.size(1))
    nlls: List[torch.Tensor] = []
    total_tokens = 0
    prev_end_loc = 0

    for begin_loc in range(0, seq_len, PPL_STRIDE):
        end_loc = min(begin_loc + PPL_MAX_LEN, seq_len)
        trg_len = end_loc - prev_end_loc
        chunk_ids = input_ids[:, begin_loc:end_loc].to("cuda")
        target_ids = chunk_ids.clone()
        target_ids[:, :-trg_len] = -100

        with torch.no_grad():
            outputs = model(chunk_ids, labels=target_ids)
            neg_log_likelihood = outputs.loss.detach().float() * trg_len
            nlls.append(neg_log_likelihood.cpu())
            del outputs, chunk_ids, target_ids

        total_tokens += trg_len
        prev_end_loc = end_loc
        if end_loc == seq_len:
            break

    total_nll = float(torch.stack(nlls).sum().item())
    return math.exp(total_nll / max(1, total_tokens))


def benchmark_config(
    mode: str,
    tokenizer: Any,
    sample_text: str,
    full_input_ids: torch.Tensor,
    prompt_inputs: Dict[str, torch.Tensor],
    ref_logits: Optional[np.ndarray],
) -> tuple[Dict[str, Any], Optional[np.ndarray]]:
    gc.collect()
    torch.cuda.empty_cache()
    torch.cuda.reset_peak_memory_stats()

    print(f"\n[QuantBench] === Benchmarking mode: {mode} ===")
    model = None
    try:
        if mode == "fp16":
            model = AutoModelForCausalLM.from_pretrained(
                MODEL_ID,
                dtype=torch.float16,
                device_map={"": 0},
            )
        elif mode == "int8":
            qconfig = BitsAndBytesConfig(load_in_8bit=True)
            model = AutoModelForCausalLM.from_pretrained(
                MODEL_ID,
                quantization_config=qconfig,
                device_map={"": 0},
            )
        elif mode == "nf4":
            qconfig = BitsAndBytesConfig(
                load_in_4bit=True,
                bnb_4bit_quant_type="nf4",
                bnb_4bit_use_double_quant=True,
                bnb_4bit_compute_dtype=torch.float16,
            )
            model = AutoModelForCausalLM.from_pretrained(
                MODEL_ID,
                quantization_config=qconfig,
                device_map={"": 0},
            )
        else:
            raise ValueError(f"Unsupported mode: {mode}")

        model.eval()
        torch.cuda.synchronize()
        vram_after_load_mb = round(torch.cuda.memory_allocated() / (1024**2), 2)

        # 1. Perplexity on fixed text
        ppl = compute_sliding_perplexity(model, full_input_ids)

        # 2. Logits RMSE & MAE vs FP16 reference
        prefix_ids = full_input_ids[:, :LOGIT_PREFIX_LEN].to("cuda")
        with torch.no_grad():
            logits_tensor = model(prefix_ids).logits.detach().float().cpu()
            logits_np = logits_tensor.numpy()
            del logits_tensor, prefix_ids

        if mode == "fp16":
            ref_logits = logits_np
            rmse: Any = 0.0
            mae: Any = 0.0
        elif ref_logits is not None:
            diff = logits_np.astype(np.float64) - ref_logits.astype(np.float64)
            rmse = round(float(np.sqrt(np.mean(diff ** 2))), 6)
            mae = round(float(np.mean(np.abs(diff))), 6)
        else:
            rmse = "NOT MEASURED"
            mae = "NOT MEASURED"

        # 3. Generation latency & tokens/sec (1 warmup + 3 timed runs of 100 new tokens)
        prompt_gpu = {k: v.to("cuda") for k, v in prompt_inputs.items()}
        gen_kwargs = {
            "max_new_tokens": GEN_NEW_TOKENS,
            "min_new_tokens": GEN_NEW_TOKENS,
            "do_sample": False,
            "pad_token_id": tokenizer.eos_token_id,
        }

        with torch.no_grad():
            _ = model.generate(**prompt_gpu, **gen_kwargs)
        torch.cuda.synchronize()

        run_times_s: List[float] = []
        for _ in range(GEN_TIMED_RUNS):
            torch.cuda.synchronize()
            t0 = time.perf_counter()
            with torch.no_grad():
                _ = model.generate(**prompt_gpu, **gen_kwargs)
            torch.cuda.synchronize()
            run_times_s.append(time.perf_counter() - t0)

        avg_gen_s = sum(run_times_s) / len(run_times_s)
        latency_ms_per_tok = (avg_gen_s / GEN_NEW_TOKENS) * 1000.0
        tokens_per_sec = GEN_NEW_TOKENS / avg_gen_s
        peak_vram_mb = round(torch.cuda.max_memory_allocated() / (1024**2), 2)

        result = {
            "status": "measured",
            "vram_after_load_mb": vram_after_load_mb,
            "peak_vram_mb": peak_vram_mb,
            "perplexity": round(ppl, 4),
            "rmse_vs_fp16": rmse,
            "mae_vs_fp16": mae,
            "avg_gen_time_s": round(avg_gen_s, 4),
            "run_times_s": [round(t, 4) for t in run_times_s],
            "latency_ms_per_token": round(latency_ms_per_tok, 2),
            "tokens_per_sec": round(tokens_per_sec, 2),
            "new_tokens": GEN_NEW_TOKENS,
        }
        print(
            f"  [OK] {mode}: peak_vram={peak_vram_mb} MB, ppl={ppl:.4f}, "
            f"latency={latency_ms_per_tok:.2f} ms/tok ({tokens_per_sec:.2f} tok/s), "
            f"rmse={rmse}, mae={mae}"
        )
        return result, ref_logits

    except Exception as exc:
        err_msg = f"{type(exc).__name__}: {exc}"
        print(f"  [NOT MEASURED] {mode} failed: {err_msg}")
        return {"status": "NOT MEASURED", "error": err_msg}, ref_logits

    finally:
        if model is not None:
            del model
        gc.collect()
        torch.cuda.empty_cache()


def main() -> None:
    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    if not SAMPLE_TXT.exists():
        raise FileNotFoundError(f"Missing fixed text file: {SAMPLE_TXT}. Run backend/eval/build_dataset.py first.")

    sample_text = SAMPLE_TXT.read_text(encoding="utf-8").strip()

    if not torch.cuda.is_available():
        payload = {
            "timestamp_utc": datetime.now(timezone.utc).isoformat(),
            "status": "NOT MEASURED",
            "reason": "CUDA is not available on this machine.",
            "gpu_name": "NONE",
            "model_id": MODEL_ID,
            "sample_chars": len(sample_text),
            "configs": {mode: {"status": "NOT MEASURED", "error": "CUDA unavailable"} for mode in ("fp16", "int8", "nf4")},
        }
        QUANT_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        print(f"[QuantBench] CUDA unavailable; wrote NOT MEASURED report to {QUANT_JSON}")
        return

    gpu_name = torch.cuda.get_device_name(0)
    gpu_total_vram_mb = round(torch.cuda.get_device_properties(0).total_memory / (1024**2), 2)
    print(f"[QuantBench] GPU: {gpu_name} ({gpu_total_vram_mb} MB total)")
    print(f"[QuantBench] Model: {MODEL_ID} | Sample text: {len(sample_text)} chars")

    tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
    full_input_ids = tokenizer(sample_text, return_tensors="pt").input_ids
    prompt_text = f"Summarize the key methodology and findings of this research excerpt:\n\n{sample_text[:400]}\n\nSummary:"
    prompt_inputs = tokenizer(prompt_text, return_tensors="pt")

    print(f"[QuantBench] Sample tokenized length: {int(full_input_ids.size(1))} tokens")

    configs_out: Dict[str, Any] = {}
    ref_logits: Optional[np.ndarray] = None

    for mode in ("fp16", "int8", "nf4"):
        res, ref_logits = benchmark_config(
            mode=mode,
            tokenizer=tokenizer,
            sample_text=sample_text,
            full_input_ids=full_input_ids,
            prompt_inputs=prompt_inputs,
            ref_logits=ref_logits,
        )
        configs_out[mode] = res

    payload = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "status": "completed",
        "gpu_name": gpu_name,
        "gpu_total_vram_mb": gpu_total_vram_mb,
        "torch_version": torch.__version__,
        "transformers_version": transformers.__version__,
        "bitsandbytes_version": getattr(bnb, "__version__", "unknown"),
        "model_id": MODEL_ID,
        "sample_file": "backend/eval/sample.txt",
        "sample_chars": len(sample_text),
        "sample_tokens": int(full_input_ids.size(1)),
        "perplexity_window": {"max_length": PPL_MAX_LEN, "stride": PPL_STRIDE},
        "logit_prefix_tokens": min(LOGIT_PREFIX_LEN, int(full_input_ids.size(1))),
        "generation_config": {"new_tokens": GEN_NEW_TOKENS, "warmup_runs": 1, "timed_runs": GEN_TIMED_RUNS, "do_sample": False},
        "configs": configs_out,
    }
    QUANT_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"\n[QuantBench] Saved quantization benchmark results to {QUANT_JSON}")


if __name__ == "__main__":
    main()
