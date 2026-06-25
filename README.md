# HR Chatbot — RAG over Your HR Policies

A production-ready full-stack HR chatbot:

- **Backend:** Python FastAPI + ChromaDB + local SentenceTransformer embeddings.
- **Frontend:** Next.js 14 (App Router) + Tailwind CSS, dark/light mode.
- **LLMs:** swap between **Gemini, Claude, OpenAI, DeepSeek** from the UI.
- **RAG:** PDF/DOCX/TXT ingestion → semantic-ish chunking with overlap → vector store →
  top-k retrieval → lexical rerank → grounded prompt → citations + confidence + token usage + cost.
- **Anti-hallucination first:** strict system prompt, low temperature default, top-k retrieval, reranking,
  citation panel, and an explicit "not found in policy" fallback.

---

## Folder Structure

```
APPwithAPI/
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   └── app/
│       ├── main.py                 # FastAPI entry
│       ├── config.py               # Settings (pydantic-settings, .env)
│       ├── security.py             # JWT + password hashing
│       ├── storage.py              # JSON-file storage (users, docs, conversations, runtime)
│       ├── schemas/models.py       # Pydantic API models
│       ├── routers/
│       │   ├── auth.py             # /api/auth/login, /me
│       │   ├── documents.py        # /api/documents (upload, list, delete, reindex)
│       │   ├── chat.py             # /api/chat + conversations CRUD + export
│       │   └── settings.py         # /api/settings (active provider, temp, top-k, rerank)
│       └── services/
│           ├── document_processor.py   # PDF/DOCX/TXT extract + sentence-aware chunker
│           ├── vector_store.py         # ChromaDB persistent client + embeddings
│           ├── rag_pipeline.py         # Retrieval → rerank → grounded prompt → LLM
│           └── llm/
│               ├── base.py             # LLMProvider ABC + LLMResult + pricing helper
│               ├── gemini.py           # google-generativeai
│               ├── claude.py           # anthropic
│               ├── openai_provider.py  # openai
│               ├── deepseek.py         # httpx → DeepSeek REST
│               └── factory.py          # registry + get_provider(id)
└── frontend/
    ├── package.json
    ├── next.config.mjs
    ├── tailwind.config.ts
    ├── tsconfig.json
    ├── postcss.config.js
    ├── lib/api.ts                  # Typed API client + token storage
    ├── components/
    │   ├── ThemeProvider.tsx       # Dark / light mode
    │   ├── AuthProvider.tsx        # Login state + route guards
    │   └── Shell.tsx               # Sidebar + nav
    └── app/
        ├── layout.tsx              # Root layout (theme + auth providers)
        ├── globals.css             # Tailwind layers + chat prose
        ├── page.tsx                # Index → redirects
        ├── login/page.tsx          # Login page
        ├── dashboard/page.tsx      # HR admin dashboard 
        ├── documents/page.tsx      # Upload / manage / reindex
        ├── chat/page.tsx           # Chatbot + citations panel + history sidebar
        └── settings/page.tsx       # Provider, model, temperature, top-k, rerank
```

---

## 1. Prerequisites

- **Python 3.10+** (3.11 recommended)
- **Node.js 18+** (20 recommended)
- ~1 GB free disk (for the local embedding model on first run)
- At least one LLM API key: Gemini, Anthropic, OpenAI, or DeepSeek.

---

## 2. Backend Setup

```bash
cd backend

# 1. Create venv and install deps
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS/Linux
source .venv/bin/activate

pip install -r requirements.txt

# 2. Configure environment
cp .env.example .env       # Windows: copy .env.example .env
# Edit .env and add at least one API key. Also change ADMIN_PASSWORD and JWT_SECRET.

# 3. Run the API (creates data/, data/uploads/, data/chroma/ on first start)
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API is now live at:

- Swagger UI: <http://localhost:8000/docs>
- Health: <http://localhost:8000/api/health>

The admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD` is seeded automatically on first start.

### Key environment variables (`backend/.env`)

| Variable | Purpose |
| --- | --- |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Seed admin account (change before deploying) |
| `JWT_SECRET` | JWT signing secret |
| `CORS_ORIGINS` | Comma-separated; defaults to `http://localhost:3000` |
| `EMBEDDING_MODEL` | HuggingFace SentenceTransformer (free, local) |
| `CHUNK_SIZE`, `CHUNK_OVERLAP` | Chunking params (rebuild index after change) |
| `DEFAULT_TOP_K`, `DEFAULT_TEMPERATURE`, `RERANK_ENABLED` | RAG defaults |
| `DEFAULT_LLM_PROVIDER`, `DEFAULT_LLM_MODEL` | Initial active LLM |
| `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `DEEPSEEK_API_KEY` | LLM keys |

---

## 3. Frontend Setup

```bash
cd frontend
cp .env.local.example .env.local       # Windows: copy .env.local.example .env.local
# NEXT_PUBLIC_API_BASE defaults to http://localhost:8000

npm install
npm run dev
```

Open <http://localhost:3000>, sign in with your admin credentials, and you're in.

---

## 4. How the RAG Pipeline Works

1. **Ingestion** — `services/document_processor.py`
   - PDF → `pypdf`, DOCX → `python-docx`, TXT/MD → plain read.
   - Sentence-aware sliding-window chunker with character-based size + overlap.
2. **Embedding** — `services/vector_store.py`
   - Local SentenceTransformer (default `all-MiniLM-L6-v2`). Free, runs on CPU.
   - Vectors are L2-normalized and stored in **ChromaDB** with cosine space.
3. **Retrieval** — top-k nearest chunks for the query.
4. **Reranking** — `_rerank` in `rag_pipeline.py`
   - Lightweight lexical reranker (blends embedding score with token overlap).
   - Avoids pulling in a heavier cross-encoder while still improving order.
5. **Grounded prompting** — strict system prompt forces the model to answer only from
   the provided excerpts and to emit `"This information is not available in company policy."`
   when the answer isn't supported. The prompt requires bracketed citations `[1] [2] …`.
6. **Response** — final answer + citations (filename, chunk index, snippet, score)
   + confidence score + provider/model + token usage + estimated cost.

### Anti-hallucination measures

- Strict system prompt with explicit "no invent" rule.
- Default temperature **0.1** (configurable 0.0–0.2 via UI).
- Top-k retrieval with reranking.
- Sources panel in the UI surfaces exactly what the model saw.
- If no chunks retrieve, the API short-circuits and returns the fallback message — the
  LLM is never called with empty context.

---

## 5. API Reference (quick)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | none | Returns JWT |
| GET | `/api/auth/me` | bearer | Current user |
| GET | `/api/documents` | admin | List uploaded docs |
| POST | `/api/documents/upload` | admin | multipart `file` |
| DELETE | `/api/documents/{id}` | admin | Remove doc + vectors |
| POST | `/api/documents/reindex` | admin | Rebuild vector index from disk |
| POST | `/api/chat` | bearer | Ask a question (RAG) |
| GET | `/api/chat/conversations` | bearer | List conversations |
| GET | `/api/chat/conversations/{id}` | bearer | Conversation history |
| DELETE | `/api/chat/conversations/{id}` | bearer | Delete conversation |
| GET | `/api/chat/conversations/{id}/export` | bearer | Download JSON |
| GET | `/api/settings` | admin | Current runtime + providers |
| PATCH | `/api/settings` | admin | Update provider/model/temp/top-k/rerank |

---

## 6. Switching LLM Providers

Open **Settings** in the UI and pick a provider + model. Providers without a configured API key
are disabled in the dropdown. The active selection is persisted in `data/runtime_settings.json`
and used as the default for every chat request unless overridden per-call via the API.

Adding a new provider:

1. Add a new file under `backend/app/services/llm/` extending `LLMProvider`.
2. Register it in `backend/app/services/llm/factory.py`.

---

## 7. Production Notes

- Replace the JSON file store in `app/storage.py` with Postgres (SQLAlchemy) once you
  outgrow single-process. The module's public functions are the seam.
- Put the backend behind a reverse proxy (nginx / Caddy) and terminate TLS.
- Set `CORS_ORIGINS` to your real frontend origin.
- Rotate `JWT_SECRET`, change admin credentials.
- For high throughput, swap the SentenceTransformer for a hosted embedding API and ChromaDB
  for a managed vector DB (Pinecone, Weaviate Cloud, Qdrant Cloud).
- Add request rate limits in front of `/api/chat`.

---

## 8. Troubleshooting

- **`sentence-transformers` first-run is slow.** It's downloading the embedding model
  (~90 MB). Subsequent runs are instant.
- **"Provider 'X' is not configured."** Set the relevant API key in `backend/.env`
  and restart the API.
- **Wrong / no answers.** Open the citations panel — if it's empty or off-topic, your
  documents aren't covering the question or chunk size is wrong. Try **Rebuild Index** after
  changing `CHUNK_SIZE`/`CHUNK_OVERLAP`.
- **CORS errors.** Add the frontend URL to `CORS_ORIGINS` and restart the API.

---

## License

MIT — bring it into your stack and ship it.
