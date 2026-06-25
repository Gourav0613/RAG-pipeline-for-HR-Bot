"""Extract text from PDF/DOCX/TXT and chunk with overlap.

Chunking strategy:
- Split into paragraphs, then sentences, then sliding-window by characters
  with overlap. This is a practical 'semantic-ish' chunker that does not
  require an extra model.
"""
from __future__ import annotations

import re
from pathlib import Path
from typing import List

from pypdf import PdfReader
from docx import Document as DocxDocument


def _read_pdf(path: Path) -> str:
    reader = PdfReader(str(path))
    parts: List[str] = []
    for page in reader.pages:
        try:
            parts.append(page.extract_text() or "")
        except Exception:
            continue
    return "\n\n".join(parts)


def _read_docx(path: Path) -> str:
    doc = DocxDocument(str(path))
    parts: List[str] = []
    for p in doc.paragraphs:
        if p.text:
            parts.append(p.text)
    for table in doc.tables:
        for row in table.rows:
            cells = [c.text.strip() for c in row.cells if c.text and c.text.strip()]
            if cells:
                parts.append(" | ".join(cells))
    return "\n".join(parts)


def _read_txt(path: Path) -> str:
    return path.read_text(encoding="utf-8", errors="ignore")


def extract_text(path: Path) -> str:
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        return _read_pdf(path)
    if suffix in (".docx",):
        return _read_docx(path)
    if suffix in (".txt", ".md"):
        return _read_txt(path)
    raise ValueError(f"Unsupported file type: {suffix}")


_SENT_SPLIT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9])")


def _normalize(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def chunk_text(text: str, chunk_size: int = 800, overlap: int = 120) -> List[str]:
    """Sentence-aware sliding window chunking with character-based size.

    Builds chunks by accumulating sentences until ~chunk_size chars, then
    starts the next chunk overlapping the tail of the previous one by
    ~overlap chars. Preserves paragraph boundaries when possible.
    """
    if chunk_size <= 0:
        raise ValueError("chunk_size must be > 0")
    if overlap < 0 or overlap >= chunk_size:
        raise ValueError("overlap must be in [0, chunk_size)")

    text = _normalize(text)
    if not text:
        return []

    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    units: List[str] = []
    for para in paragraphs:
        sentences = _SENT_SPLIT.split(para)
        units.extend(s.strip() for s in sentences if s.strip())

    chunks: List[str] = []
    buf: List[str] = []
    buf_len = 0
    for unit in units:
        ulen = len(unit) + 1
        if buf_len + ulen <= chunk_size or not buf:
            buf.append(unit)
            buf_len += ulen
        else:
            chunk = " ".join(buf).strip()
            if chunk:
                chunks.append(chunk)
            # build overlap tail
            tail = chunk[-overlap:] if overlap > 0 else ""
            buf = [tail, unit] if tail else [unit]
            buf_len = sum(len(x) + 1 for x in buf)

    if buf:
        last = " ".join(buf).strip()
        if last:
            chunks.append(last)

    # Deduplicate identical chunks while preserving order
    seen = set()
    deduped: List[str] = []
    for c in chunks:
        key = c[:200]
        if key in seen:
            continue
        seen.add(key)
        deduped.append(c)
    return deduped
