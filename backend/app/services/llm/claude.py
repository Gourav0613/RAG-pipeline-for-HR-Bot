from __future__ import annotations

from .base import LLMProvider, LLMResult


class ClaudeProvider(LLMProvider):
    id = "anthropic"
    name = "Anthropic Claude"
    default_model = "claude-3-5-sonnet-latest"
    available_models = [
        "claude-3-5-sonnet-latest",
        "claude-3-5-haiku-latest",
        "claude-3-opus-latest",
    ]
    pricing = {
        "claude-3-5-sonnet-latest": {"input": 0.003, "output": 0.015},
        "claude-3-5-haiku-latest": {"input": 0.0008, "output": 0.004},
        "claude-3-opus-latest": {"input": 0.015, "output": 0.075},
    }

    def generate(self, system_prompt: str, user_prompt: str, *, model: str,
                 temperature: float) -> LLMResult:
        from anthropic import Anthropic
        client = Anthropic(api_key=self.api_key)
        resp = client.messages.create(
            model=model or self.default_model,
            max_tokens=1024,
            temperature=float(temperature),
            system=system_prompt,
            messages=[{"role": "user", "content": user_prompt}],
        )
        text_parts = []
        for block in resp.content or []:
            if getattr(block, "type", None) == "text":
                text_parts.append(block.text)
        text = "".join(text_parts).strip()
        usage = resp.usage
        prompt_t = getattr(usage, "input_tokens", 0) or 0
        comp_t = getattr(usage, "output_tokens", 0) or 0
        return LLMResult(text=text, prompt_tokens=prompt_t, completion_tokens=comp_t,
                         total_tokens=prompt_t + comp_t)
