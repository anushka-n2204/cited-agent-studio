-- =============================================================================
-- Cited Agent Studio - PostgreSQL 16 + pgvector Initialization Script
-- Runs automatically on first container startup via /docker-entrypoint-initdb.d
-- =============================================================================

-- 1. Enable required extensions
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Create service-aligned schemas
CREATE SCHEMA IF NOT EXISTS rag;
CREATE SCHEMA IF NOT EXISTS agent;
CREATE SCHEMA IF NOT EXISTS core;
CREATE SCHEMA IF NOT EXISTS audit;

-- 3. RAG Document Chunks table (hybrid semantic + full-text search)
CREATE TABLE IF NOT EXISTS rag.document_chunks (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id     TEXT NOT NULL,
    title           TEXT NOT NULL,
    source_type     TEXT NOT NULL DEFAULT 'policy_doc',
    source_url      TEXT,
    chunk_index     INTEGER NOT NULL,
    content         TEXT NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- Default 1536 dimensions (compatible with OpenAI text-embedding-3-small / ada-002)
    embedding       vector(1536),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (document_id, chunk_index)
);

-- HNSW index for fast approximate nearest-neighbor cosine similarity search
CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding_hnsw
    ON rag.document_chunks
    USING hnsw (embedding vector_cosine_ops);

-- GIN index for keyword / full-text search (hybrid RAG)
CREATE INDEX IF NOT EXISTS idx_document_chunks_content_tsv
    ON rag.document_chunks
    USING gin (to_tsvector('english', content));

CREATE INDEX IF NOT EXISTS idx_document_chunks_metadata_gin
    ON rag.document_chunks
    USING gin (metadata);

-- 4. Immutable Audit Trail table
CREATE TABLE IF NOT EXISTS audit.audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trace_id        TEXT NOT NULL,
    workflow_id     TEXT,
    actor_sub       TEXT NOT NULL,
    service_name    TEXT NOT NULL,
    event_type      TEXT NOT NULL,
    tool_name       TEXT,
    approval_status TEXT,
    payload         JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_trace_id ON audit.audit_logs (trace_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_workflow_id ON audit.audit_logs (workflow_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit.audit_logs (created_at DESC);
