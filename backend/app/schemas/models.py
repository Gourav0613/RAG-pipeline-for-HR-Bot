from datetime import datetime
from typing import List, Optional, Literal

from pydantic import BaseModel, EmailStr, Field


# --- Auth ---

class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    email: EmailStr
    role: str


class UserOut(BaseModel):
    email: EmailStr
    role: str


# --- Documents ---

class DocumentMeta(BaseModel):
    id: str
    filename: str
    size_bytes: int
    uploaded_at: datetime
    chunks: int
    status: Literal["ready", "processing", "error"] = "ready"
    error: Optional[str] = None


class UploadResponse(BaseModel):
    document: DocumentMeta


class DocumentList(BaseModel):
    documents: List[DocumentMeta]


# --- Chat ---

class Citation(BaseModel):
    document_id: str
    filename: str
    chunk_index: int
    text: str
    score: float


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    conversation_id: Optional[str] = None
    provider: Optional[str] = None
    model: Optional[str] = None
    temperature: Optional[float] = Field(None, ge=0.0, le=1.0)
    top_k: Optional[int] = Field(None, ge=1, le=20)
    rerank: Optional[bool] = None


class TokenUsage(BaseModel):
    prompt_tokens: int = 0
    completion_tokens: int = 0
    total_tokens: int = 0


class ChatResponse(BaseModel):
    conversation_id: str
    answer: str
    citations: List[Citation]
    confidence: float
    provider: str
    model: str
    usage: TokenUsage
    estimated_cost_usd: float = 0.0
    grounded: bool = True


class ConversationMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str
    timestamp: datetime
    citations: Optional[List[Citation]] = None


class Conversation(BaseModel):
    id: str
    title: str
    created_at: datetime
    updated_at: datetime
    messages: List[ConversationMessage]


class ConversationList(BaseModel):
    conversations: List[Conversation]


# --- Settings ---

class ProviderInfo(BaseModel):
    id: str
    name: str
    models: List[str]
    configured: bool


class SettingsOut(BaseModel):
    providers: List[ProviderInfo]
    active_provider: str
    active_model: str
    default_temperature: float
    default_top_k: int
    rerank_enabled: bool
    chunk_size: int
    chunk_overlap: int


class SettingsUpdate(BaseModel):
    active_provider: Optional[str] = None
    active_model: Optional[str] = None
    default_temperature: Optional[float] = Field(None, ge=0.0, le=1.0)
    default_top_k: Optional[int] = Field(None, ge=1, le=20)
    rerank_enabled: Optional[bool] = None


class StatusResponse(BaseModel):
    ok: bool
    message: str = ""
