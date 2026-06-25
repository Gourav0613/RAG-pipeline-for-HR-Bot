"""FastAPI entry point for the HR Chatbot API."""
from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .routers import auth, chat, documents, settings as settings_router
from .schemas.models import StatusResponse
from .storage import seed_admin_if_empty

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.ensure_dirs()
    seed_admin_if_empty()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="HR chatbot backend with RAG over uploaded HR policy documents.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list() or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=StatusResponse, tags=["health"])
def health() -> StatusResponse:
    return StatusResponse(ok=True, message="HR Chatbot API is running")


app.include_router(auth.router)
app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(settings_router.router)


# Serve the statically exported Next.js frontend (frontend/out) from the same
# port as the API. Mounted last so the /api/* routes and /docs take precedence.
# html=True maps "/" -> index.html and serves <route>/index.html for deep links.
_frontend_dir = Path(__file__).resolve().parents[2] / "frontend" / "out"
if _frontend_dir.is_dir():
    app.mount("/", StaticFiles(directory=str(_frontend_dir), html=True), name="frontend")
