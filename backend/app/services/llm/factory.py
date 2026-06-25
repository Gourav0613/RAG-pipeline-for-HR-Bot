from __future__ import annotations

from typing import Dict, List

from ...config import get_settings
from .base import LLMProvider
from .claude import ClaudeProvider
from .deepseek import DeepSeekProvider
from .gemini import GeminiProvider
from .openai_provider import OpenAIProvider


def _build_registry() -> Dict[str, LLMProvider]:
    s = get_settings()
    return {
        GeminiProvider.id: GeminiProvider(s.gemini_api_key),
        ClaudeProvider.id: ClaudeProvider(s.anthropic_api_key),
        OpenAIProvider.id: OpenAIProvider(s.openai_api_key),
        DeepSeekProvider.id: DeepSeekProvider(s.deepseek_api_key),
    }


_REGISTRY: Dict[str, LLMProvider] = {}


def registry() -> Dict[str, LLMProvider]:
    global _REGISTRY
    if not _REGISTRY:
        _REGISTRY = _build_registry()
    return _REGISTRY


def list_providers() -> List[LLMProvider]:
    return list(registry().values())


def get_provider(provider_id: str) -> LLMProvider:
    reg = registry()
    if provider_id not in reg:
        raise ValueError(f"Unknown provider: {provider_id}")
    return reg[provider_id]
