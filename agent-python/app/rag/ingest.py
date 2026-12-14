"""Database ingestion pipeline storing chunked policies and vectors in `rag.document_chunks`."""

import json
from dataclasses import dataclass
from pathlib import Path

import psycopg

from app.config import Settings
from app.rag.chunker import DocumentChunk, chunk_markdown_document
from app.rag.embeddings import format_pgvector, generate_embeddings

DEFAULT_POLICIES_DIR = Path(__file__).resolve().parents[2] / "data" / "policies"

_UPSERT_SQL = """
INSERT INTO rag.document_chunks (
    document_id,
    title,
    source_type,
    source_url,
    chunk_index,
    content,
    metadata,
    embedding
)
VALUES (
    %(document_id)s,
    %(title)s,
    %(source_type)s,
    %(source_url)s,
    %(chunk_index)s,
    %(content)s,
    %(metadata)s::jsonb,
    %(embedding)s::vector
)
ON CONFLICT (document_id, chunk_index) DO UPDATE SET
    title = EXCLUDED.title,
    source_type = EXCLUDED.source_type,
    source_url = EXCLUDED.source_url,
    content = EXCLUDED.content,
    metadata = EXCLUDED.metadata,
    embedding = EXCLUDED.embedding;
"""


@dataclass(frozen=True)
class IngestionSummary:
    """Summary metrics returned after ingesting policy documents."""

    documents_processed: int
    chunks_upserted: int
    embedding_provider: str


def load_policy_chunks(policies_dir: Path) -> tuple[list[DocumentChunk], int]:
    """Read and chunk all `.md` policy files inside `policies_dir`."""
    files = sorted(policies_dir.glob("*.md"))
    all_chunks: list[DocumentChunk] = []

    for file_path in files:
        document_id = file_path.stem
        markdown_text = file_path.read_text(encoding="utf-8")
        source_url = f"/docs/policies/{file_path.name}"
        file_chunks = chunk_markdown_document(
            document_id=document_id,
            markdown_text=markdown_text,
            source_url=source_url,
        )
        all_chunks.extend(file_chunks)

    return all_chunks, len(files)


async def ingest_directory(
    settings: Settings,
    policies_dir: Path = DEFAULT_POLICIES_DIR,
) -> IngestionSummary:
    """Chunk policy markdown files, embed them, and upsert into PostgreSQL `pgvector`."""
    chunks, doc_count = load_policy_chunks(policies_dir)
    if not chunks:
        return IngestionSummary(
            documents_processed=doc_count,
            chunks_upserted=0,
            embedding_provider="none",
        )

    vectors, provider_used = await generate_embeddings(
        [chunk.content for chunk in chunks],
        settings=settings,
    )

    async with await psycopg.AsyncConnection.connect(settings.database_url) as conn:
        async with conn.cursor() as cur:
            for chunk, vector in zip(chunks, vectors, strict=True):
                meta = {**chunk.metadata, "embedding_provider": provider_used}
                await cur.execute(
                    _UPSERT_SQL,
                    {
                        "document_id": chunk.document_id,
                        "title": chunk.title,
                        "source_type": chunk.source_type,
                        "source_url": chunk.source_url,
                        "chunk_index": chunk.chunk_index,
                        "content": chunk.content,
                        "metadata": json.dumps(meta),
                        "embedding": format_pgvector(vector),
                    },
                )
        await conn.commit()

    return IngestionSummary(
        documents_processed=doc_count,
        chunks_upserted=len(chunks),
        embedding_provider=provider_used,
    )
