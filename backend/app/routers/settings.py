from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException

from ..config import get_settings
from ..schemas.models import ProviderInfo, SettingsOut, SettingsUpdate
from ..security import require_admin
from ..services.llm.factory import get_provider, list_providers
from ..storage import get_runtime_settings, update_runtime_settings

router = APIRouter(prefix="/api/settings", tags=["settings"])
settings = get_settings()


def _providers_info() -> list[ProviderInfo]:
    return [
        ProviderInfo(
            id=p.id,
            name=p.name,
            models=list(p.available_models),
            configured=p.is_configured(),
        )
        for p in list_providers()
    ]


@router.get("", response_model=SettingsOut)
def get_settings_endpoint() -> SettingsOut:
    rt = get_runtime_settings()
    return SettingsOut(
        providers=_providers_info(),
        active_provider=rt["active_provider"],
        active_model=rt["active_model"],
        default_temperature=rt["default_temperature"],
        default_top_k=rt["default_top_k"],
        rerank_enabled=rt["rerank_enabled"],
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
    )


@router.patch("", response_model=SettingsOut)
def update_settings_endpoint(
    patch: SettingsUpdate, _: dict = Depends(require_admin)
) -> SettingsOut:
    if patch.active_provider is not None:
        try:
            provider = get_provider(patch.active_provider)
        except ValueError as e:
            raise HTTPException(status_code=400, detail=str(e))
        if patch.active_model and patch.active_model not in provider.available_models:
            raise HTTPException(
                status_code=400,
                detail=f"Model '{patch.active_model}' not available for provider '{provider.id}'",
            )
        # When switching provider without a model, pick its default.
        if not patch.active_model:
            patch.active_model = provider.default_model

    update_runtime_settings(patch.model_dump())
    rt = get_runtime_settings()
    return SettingsOut(
        providers=_providers_info(),
        active_provider=rt["active_provider"],
        active_model=rt["active_model"],
        default_temperature=rt["default_temperature"],
        default_top_k=rt["default_top_k"],
        rerank_enabled=rt["rerank_enabled"],
        chunk_size=settings.chunk_size,
        chunk_overlap=settings.chunk_overlap,
    )
