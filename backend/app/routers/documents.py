from __future__ import annotations

from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from ..config import get_settings
from ..schemas.models import DocumentList, DocumentMeta, StatusResponse, UploadResponse
from ..security import require_admin
from ..services import document_processor, vector_store
from ..storage import (
    add_document,
    clear_documents,
    get_document,
    list_documents,
    remove_document,
)

router = APIRouter(prefix="/api/documents", tags=["documents"])
settings = get_settings()

ALLOWED_EXT = {".pdf", ".docx", ".txt", ".md"}
MAX_BYTES = 25 * 1024 * 1024  # 25 MB


@router.get("", response_model=DocumentList)
def list_docs(_: dict = Depends(require_admin)) -> DocumentList:
    return DocumentList(documents=[DocumentMeta(**d) for d in list_documents()])


@router.post("/upload", response_model=UploadResponse)
async def upload(
    file: UploadFile = File(...),
    _: dict = Depends(require_admin),
) -> UploadResponse:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{suffix}'. Allowed: {sorted(ALLOWED_EXT)}",
        )

    doc_id = uuid4().hex
    safe_name = Path(file.filename).name
    dest_dir = Path(settings.upload_dir)
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = dest_dir / f"{doc_id}{suffix}"

    size = 0
    with dest_path.open("wb") as out:
        while True:
            block = await file.read(1024 * 1024)
            if not block:
                break
            size += len(block)
            if size > MAX_BYTES:
                out.close()
                dest_path.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail="File too large (max 25 MB).")
            out.write(block)

    try:
        text = document_processor.extract_text(dest_path)
        chunks = document_processor.chunk_text(
            text, chunk_size=settings.chunk_size, overlap=settings.chunk_overlap
        )
        if not chunks:
            raise ValueError("No extractable text found in document.")
        n_added = vector_store.add_chunks(doc_id, safe_name, chunks)
        doc = add_document(
            filename=safe_name, size_bytes=size, chunks=n_added, status="ready", doc_id=doc_id
        )
    except Exception as e:
        dest_path.unlink(missing_ok=True)
        vector_store.delete_document(doc_id)
        raise HTTPException(status_code=400, detail=f"Failed to process document: {e}")

    return UploadResponse(document=DocumentMeta(**doc))


@router.delete("/{doc_id}", response_model=StatusResponse)
def delete(doc_id: str, _: dict = Depends(require_admin)) -> StatusResponse:
    doc = get_document(doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    suffix = Path(doc["filename"]).suffix.lower()
    fp = Path(settings.upload_dir) / f"{doc_id}{suffix}"
    fp.unlink(missing_ok=True)
    vector_store.delete_document(doc_id)
    remove_document(doc_id)
    return StatusResponse(ok=True, message="Document deleted")


@router.post("/reindex", response_model=StatusResponse)
def reindex(_: dict = Depends(require_admin)) -> StatusResponse:
    """Rebuild the vector index from files currently on disk."""
    vector_store.reset_index()
    clear_documents()
    upload_dir = Path(settings.upload_dir)
    if not upload_dir.exists():
        return StatusResponse(ok=True, message="Index reset (no documents found)")

    reindexed = 0
    for fp in sorted(upload_dir.iterdir()):
        if fp.is_dir() or fp.suffix.lower() not in ALLOWED_EXT:
            continue
        doc_id = fp.stem
        try:
            text = document_processor.extract_text(fp)
            chunks = document_processor.chunk_text(
                text, chunk_size=settings.chunk_size, overlap=settings.chunk_overlap
            )
            if not chunks:
                continue
            vector_store.add_chunks(doc_id, fp.name, chunks)
            add_document(
                filename=fp.name,
                size_bytes=fp.stat().st_size,
                chunks=len(chunks),
                doc_id=doc_id,
            )
            reindexed += 1
        except Exception:
            continue
    return StatusResponse(ok=True, message=f"Reindexed {reindexed} document(s)")
