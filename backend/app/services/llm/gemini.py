from __future__ import annotations

from .base import LLMProvider, LLMResult


class GeminiProvider(LLMProvider):
    id = "gemini"
    name = "Google Gemini"
    default_model = "gemini-2.5-flash"
    available_models = [
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite",
        "gemini-2.5-pro",
        "gemini-2.0-flash",
        "gemini-2.0-flash-lite",
    ]
    pricing = {
        "gemini-2.5-flash": {"input": 0.0003, "output": 0.0025},
        "gemini-2.5-flash-lite": {"input": 0.0001, "output": 0.0004},
        "gemini-2.5-pro": {"input": 0.00125, "output": 0.01},
        "gemini-2.0-flash": {"input": 0.0001, "output": 0.0004},
        "gemini-2.0-flash-lite": {"input": 0.000075, "output": 0.0003},
    }

    def generate(self, system_prompt: str, user_prompt: str, *, model: str,
                 temperature: float) -> LLMResult:
        import google.generativeai as genai
        genai.configure(api_key=self.api_key)
        gm = genai.GenerativeModel(
            model_name=model or self.default_model,
            system_instruction=system_prompt,
            generation_config={"temperature": float(temperature)},
        )
        resp = gm.generate_content(user_prompt)
        text = (resp.text or "").strip() if hasattr(resp, "text") else ""
        usage = getattr(resp, "usage_metadata", None)
        prompt_t = int(getattr(usage, "prompt_token_count", 0) or 0) if usage else 0
        comp_t = int(getattr(usage, "candidates_token_count", 0) or 0) if usage else 0
        total = int(getattr(usage, "total_token_count", prompt_t + comp_t) or (prompt_t + comp_t)) if usage else (prompt_t + comp_t)
        return LLMResult(text=text, prompt_tokens=prompt_t, completion_tokens=comp_t, total_tokens=total)
