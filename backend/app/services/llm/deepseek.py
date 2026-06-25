from __future__ import annotations

import httpx

from .base import LLMProvider, LLMResult


class DeepSeekProvider(LLMProvider):
    id = "deepseek"
    name = "DeepSeek"
    default_model = "deepseek-chat"
    available_models = ["deepseek-chat", "deepseek-reasoner"]
    pricing = {
        "deepseek-chat": {"input": 0.00027, "output": 0.0011},
        "deepseek-reasoner": {"input": 0.00055, "output": 0.00219},
    }
    BASE_URL = "https://api.deepseek.com/v1/chat/completions"

    def generate(self, system_prompt: str, user_prompt: str, *, model: str,
                 temperature: float) -> LLMResult:
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": model or self.default_model,
            "temperature": float(temperature),
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        with httpx.Client(timeout=60.0) as client:
            r = client.post(self.BASE_URL, headers=headers, json=payload)
            r.raise_for_status()
            data = r.json()
        text = (data["choices"][0]["message"]["content"] or "").strip()
        usage = data.get("usage", {})
        prompt_t = int(usage.get("prompt_tokens", 0))
        comp_t = int(usage.get("completion_tokens", 0))
        total = int(usage.get("total_tokens", prompt_t + comp_t))
        return LLMResult(text=text, prompt_tokens=prompt_t, completion_tokens=comp_t, total_tokens=total)
