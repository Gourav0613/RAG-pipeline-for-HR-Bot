"""Chat endpoints.

- POST /chat, POST /transcribe  — open to all (no login required)
- GET /conversations             — returns own conversations; empty for guests
- GET /conversations/{id}        — owner or guest (if no owner) only
- DELETE /conversations/{id}     — requires login
- GET /conversations/{id}/export — requires login
"""
from __future__ import annotations

import io
import json
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse

from ..schemas.models import (
    ChatRequest,
    ChatResponse,
    Citation,
    Conversation,
    ConversationList,
    StatusResponse,
    TokenUsage,
)
from ..security import get_current_user, get_optional_user
from ..services.rag_pipeline import answer_question
from ..storage import (
    append_message,
    delete_conversation,
    get_conversation,
    get_runtime_settings,
    list_conversations,
)

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
def chat(req: ChatRequest, user: Optional[dict] = Depends(get_optional_user)) -> ChatResponse:
    """Anyone can chat — authenticated or not."""
    rt = get_runtime_settings()
    provider_id = req.provider or rt["active_provider"]
    model = req.model or rt["active_model"]
    temperature = req.temperature if req.temperature is not None else rt["default_temperature"]
    top_k = req.top_k if req.top_k is not None else rt["default_top_k"]
    rerank = req.rerank if req.rerank is not None else rt["rerank_enabled"]

    try:
        out = answer_question(
            req.message,
            provider_id=provider_id,
            model=model,
            temperature=temperature,
            top_k=top_k,
            rerank=rerank,
        )
    except RuntimeError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"RAG pipeline error: {e}")

    user_email = user["email"] if user else None

    conv = append_message(
        conv_id=req.conversation_id,
        role="user",
        content=req.message,
        title_hint=req.message,
        user_email=user_email,
    )
    conv = append_message(
        conv_id=conv["id"],
        role="assistant",
        content=out.answer,
        citations=out.citations,
        user_email=user_email,
    )

    return ChatResponse(
        conversation_id=conv["id"],
        answer=out.answer,
        citations=[Citation(**c) for c in out.citations],
        confidence=out.confidence,
        provider=out.provider,
        model=out.model,
        usage=TokenUsage(
            prompt_tokens=out.prompt_tokens,
            completion_tokens=out.completion_tokens,
            total_tokens=out.total_tokens,
        ),
        estimated_cost_usd=out.estimated_cost_usd,
        grounded=out.grounded,
    )


@router.post("/transcribe")
async def transcribe_audio(
    audio: UploadFile = File(...),
    user: Optional[dict] = Depends(get_optional_user),
):
    """Transcribe audio via OpenAI Whisper — open to all."""
    try:
        from openai import OpenAI
        from ..config import get_settings
        cfg = get_settings()
        if not cfg.openai_api_key:
            raise HTTPException(status_code=400, detail="OpenAI API key not configured for transcription")

        audio_bytes = await audio.read()
        client = OpenAI(api_key=cfg.openai_api_key)
        response = client.audio.transcriptions.create(
            model="whisper-1",
            file=(audio.filename or "audio.webm", audio_bytes, audio.content_type or "audio/webm"),
        )
        return {"text": response.text}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {e}")


@router.get("/conversations", response_model=ConversationList)
def conversations(user: Optional[dict] = Depends(get_optional_user)) -> ConversationList:
    """Logged-in users see their own conversations. Guests get an empty list."""
    if user is None:
        return ConversationList(conversations=[])
    user_email = None if user.get("role") == "admin" else user["email"]
    return ConversationList(
        conversations=[Conversation(**c) for c in list_conversations(user_email)]
    )


@router.get("/conversations/{conv_id}", response_model=Conversation)
def conversation(conv_id: str, user: Optional[dict] = Depends(get_optional_user)) -> Conversation:
    """
    Guests can retrieve conversations that have no owner (their own session chats).
    Authenticated users can only retrieve their own. Admins can retrieve any.
    """
    if user is None:
        # Guest: only allow access to ownerless conversations
        c = get_conversation(conv_id)
        if not c or c.get("user_email") is not None:
            raise HTTPException(status_code=404, detail="Conversation not found")
        return Conversation(**c)

    user_email = None if user.get("role") == "admin" else user["email"]
    c = get_conversation(conv_id, user_email)
    if not c:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return Conversation(**c)


@router.delete("/conversations/{conv_id}", response_model=StatusResponse)
def conversation_delete(conv_id: str, user: dict = Depends(get_current_user)) -> StatusResponse:
    """Delete a conversation — login required."""
    user_email = None if user.get("role") == "admin" else user["email"]
    ok = delete_conversation(conv_id, user_email)
    if not ok:
        raise HTTPException(status_code=404, detail="Conversation not found or access denied")
    return StatusResponse(ok=True, message="Conversation deleted")


@router.get("/conversations/{conv_id}/export")
def conversation_export(conv_id: str, user: dict = Depends(get_current_user)):
    """Export a conversation — login required."""
    user_email = None if user.get("role") == "admin" else user["email"]
    c = get_conversation(conv_id, user_email)
    if not c:
        raise HTTPException(status_code=404, detail="Conversation not found")
    body = json.dumps(c, indent=2, default=str).encode("utf-8")
    return StreamingResponse(
        io.BytesIO(body),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="conversation_{conv_id}.json"'},
    )
