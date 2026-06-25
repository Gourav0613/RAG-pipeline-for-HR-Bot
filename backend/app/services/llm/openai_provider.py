from __future__ import annotations

from .base import LLMProvider, LLMResult


class OpenAIProvider(LLMProvider):
    id = "openai"
    name = "OpenAI"
    default_model = "gpt-4o-mini"
    available_models = ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-3.5-turbo"]
    pricing = {
        "gpt-4o-mini": {"input": 0.00015, "output": 0.0006},
        "gpt-4o": {"input": 0.005, "output": 0.015},
        "gpt-4.1-mini": {"input": 0.0004, "output": 0.0016},
        "gpt-3.5-turbo": {"input": 0.0005, "output": 0.0015},
    }

    def generate(self, system_prompt: str, user_prompt: str, *, model: str,
                 temperature: float) -> LLMResult:
        from openai import OpenAI
        client = OpenAI(api_key=self.api_key)
        resp = client.chat.completions.create(
            model=model or self.default_model,
            temperature=float(temperature),
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        text = (resp.choices[0].message.content or "").strip()
        usage = resp.usage
        prompt_t = getattr(usage, "prompt_tokens", 0) or 0
        comp_t = getattr(usage, "completion_tokens", 0) or 0
        total = getattr(usage, "total_tokens", prompt_t + comp_t) or (prompt_t + comp_t)
        return LLMResult(text=text, prompt_tokens=prompt_t, completion_tokens=comp_t, total_tokens=total)
