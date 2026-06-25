"""ChromaDB-backed vector store with local SentenceTransformer embeddings.

Lazy-loads the embedding model so the API can start fast.
"""
from __future__ import annotations

import threading
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import os

import chromadb

from ..config import get_settings

os.environ.setdefault("ANONYMIZED_TELEMETRY", "false")

settings = get_settings()

_LOCK = threading.RLock()
_client: Optional[chromadb.api.ClientAPI] = None
_collection = None
_embed_model = None

COLLECTION_NAME = "hr_documents"


def _get_client():
    global _client
    if _client is None:
        Path(settings.chroma_dir).mkdir(parents=True, exist_ok=True)
        _client = chromadb.PersistentClient(path=settings.chroma_dir)
    return _client


def _get_collection():
    global _collection
    if _collection is None:
        _collection = _get_client().get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )
    return _collection


def _get_embedder():
    global _embed_model
    if _embed_model is None:
        from sentence_transformers import SentenceTransformer
        _embed_model = SentenceTransformer(settings.embedding_model)
    return _embed_model


def embed(texts: List[str]) -> List[List[float]]:
    model = _get_embedder()
    vectors = model.encode(texts, convert_to_numpy=True, show_progress_bar=False, normalize_embeddings=True)
    return vectors.tolist()


def add_chunks(document_id: str, filename: str, chunks: List[str]) -> int:
    if not chunks:
        return 0
    with _LOCK:
        coll = _get_collection()
        vectors = embed(chunks)
        ids = [f"{document_id}:{i}" for i in range(len(chunks))]
        metadatas = [
            {"document_id": document_id, "filename": filename, "chunk_index": i}
            for i in range(len(chunks))
        ]
        coll.add(ids=ids, embeddings=vectors, documents=chunks, metadatas=metadatas)
    return len(chunks)


def delete_document(document_id: str) -> int:
    with _LOCK:
        coll = _get_collection()
        existing = coll.get(where={"document_id": document_id})
        ids = existing.get("ids", []) if existing else []
        if ids:
            coll.delete(ids=ids)
        return len(ids)


def reset_index() -> None:
    global _collection
    with _LOCK:
        client = _get_client()
        try:
            client.delete_collection(COLLECTION_NAME)
        except Exception:
            pass
        _collection = None
        _get_collection()


def query(query_text: str, top_k: int = 5) -> List[Dict[str, Any]]:
    with _LOCK:
        coll = _get_collection()
        if coll.count() == 0:
            return []
        q_vec = embed([query_text])
        res = coll.query(
            query_embeddings=q_vec,
            n_results=top_k,
            include=["documents", "metadatas", "distances"],
        )

    hits: List[Dict[str, Any]] = []
    docs = (res.get("documents") or [[]])[0]
    metas = (res.get("metadatas") or [[]])[0]
    dists = (res.get("distances") or [[]])[0]
    for doc, meta, dist in zip(docs, metas, dists):
        # cosine distance in chroma is 1 - cosine_similarity; convert to score
        score = max(0.0, 1.0 - float(dist))
        hits.append({
            "text": doc,
            "document_id": meta.get("document_id"),
            "filename": meta.get("filename"),
            "chunk_index": int(meta.get("chunk_index", 0)),
            "score": score,
        })
    return hits


def count() -> int:
    with _LOCK:
        return _get_collection().count()
