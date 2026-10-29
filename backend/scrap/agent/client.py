"""
LM Studio Local API Client for Gemma and other local models.
Communicates via OpenAI-compatible endpoints (/v1/chat/completions, /v1/models).
"""
import logging
from typing import List, Dict, Any, Optional, Tuple
import httpx

logger = logging.getLogger(__name__)


class LMStudioClient:
    def __init__(self, api_base: str = "http://localhost:1234/v1", model: Optional[str] = None, timeout: int = 60):
        base = api_base.rstrip("/")
        if not base.endswith("/v1"):
            base = f"{base}/v1"
        self.api_base = base
        self.model = model
        self.timeout = timeout

    def check_connection(self) -> Tuple[bool, List[str], str]:
        """
        Check if LM Studio server is running and discover available models.
        """
        url = f"{self.api_base}/models"
        try:
            with httpx.Client(timeout=5) as client:
                resp = client.get(url)
            if resp.status_code == 200:
                data = resp.json()
                models = [m.get("id") for m in data.get("data", []) if m.get("id")]
                if not self.model and models:
                    self.model = models[0]
                return True, models, f"Connected to LM Studio at {self.api_base}. Active model: {self.model}"
            else:
                return False, [], f"LM Studio responded with HTTP {resp.status_code}: {resp.text}"
        except Exception as e:
            return (
                False,
                [],
                f"Could not connect to LM Studio at {self.api_base}: {str(e)}",
            )

    def chat_completion(
        self,
        messages: List[Dict[str, Any]],
        tools: Optional[List[Dict[str, Any]]] = None,
        temperature: float = 0.2,
        max_tokens: int = 1024,
    ) -> Dict[str, Any]:
        """
        Send chat completion request to LM Studio with optional tools parameter.
        """
        url = f"{self.api_base}/chat/completions"
        payload = {
            "model": self.model or "default",
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }

        if tools:
            payload["tools"] = tools
            payload["tool_choice"] = "auto"

        headers = {
            "Content-Type": "application/json",
        }

        try:
            with httpx.Client(timeout=self.timeout) as client:
                resp = client.post(url, json=payload, headers=headers)
            if resp.status_code != 200:
                return {
                    "error": True,
                    "status_code": resp.status_code,
                    "message": f"LM Studio returned status {resp.status_code}: {resp.text}",
                }
            return resp.json()
        except Exception as e:
            return {
                "error": True,
                "status_code": 500,
                "message": f"Request to LM Studio failed: {str(e)}",
            }
