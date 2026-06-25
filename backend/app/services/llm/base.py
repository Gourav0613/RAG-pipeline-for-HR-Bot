from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Dict, List


@dataclass
class LLMResult:
    text: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0


class LLMProvider(ABC):
    id: str = ""
    name: str = ""
    default_model: str = ""
    available_models: List[str] = []

    # USD per 1K tokens (approximate, public list prices — used only for UI estimates)
    pricing: Dict[str, Dict[str, float]] = {}

    def __init__(self, api_key: str):
        self.api_key = api_key

    def is_configured(self) -> bool:
        return bool(self.api_key)

    @abstractmethod
    def generate(self, system_prompt: str, user_prompt: str, *, model: str,
                 temperature: float) -> LLMResult:
        ...

    def estimate_cost_usd(self, model: str, prompt_tokens: int, completion_tokens: int) -> float:
        p = self.pricing.get(model)
        if not p:
            return 0.0
        return round(
            (prompt_tokens / 1000.0) * p.get("input", 0.0)
            + (completion_tokens / 1000.0) * p.get("output", 0.0),
            6,
        )
