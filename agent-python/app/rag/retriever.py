"""Hybrid pgvector + PostgreSQL full-text retriever for grounded citations."""

from dataclasses import dataclass

import psycopg

from app.config import Settings
from app.rag.embeddings import (
    compute_local_embedding,
    format_pgvector,
    generate_embeddings,
)


@dataclass(frozen=True)
class RetrievedSource:
    """A ranked policy chunk retrieved from `rag.document_chunks`."""

    citation_id: str
    document_id: str
    title: str
    source_type: str
    source_url: str
    section: str
    content: str
    effective_date: str
    confidence: float


_HYBRID_SEARCH_SQL = """
WITH ranked AS (
    SELECT
        document_id,
        title,
        source_type,
        COALESCE(source_url, '/docs/policies/' || document_id) AS source_url,
        COALESCE(metadata->>'section', 'General') AS section,
        COALESCE(metadata->>'effective_date', '2026-11-01T00:00:00Z') AS effective_date,
        content,
        GREATEST(0.0, LEAST(1.0, 1.0 - (embedding <=> %(query_vec)s::vector))) AS vec_score,
        LEAST(
            1.0,
            ts_rank_cd(
                to_tsvector('english', content),
                plainto_tsquery('english', %(query_text)s)
            )
        ) AS text_score
    FROM rag.document_chunks
    WHERE embedding IS NOT NULL
)
SELECT
    document_id,
    title,
    source_type,
    source_url,
    section,
    effective_date,
    content,
    (0.75 * vec_score + 0.25 * text_score) AS combined_score
FROM ranked
ORDER BY combined_score DESC
LIMIT %(top_k)s;
"""

_DETECT_PROVIDER_SQL = """
SELECT metadata->>'embedding_provider' AS provider
FROM rag.document_chunks
WHERE metadata ? 'embedding_provider'
GROUP BY 1
ORDER BY COUNT(*) DESC
LIMIT 1;
"""


async def _detect_stored_embedding_provider(conn: psycopg.AsyncConnection) -> str | None:
    async with conn.cursor() as cur:
        await cur.execute(_DETECT_PROVIDER_SQL)
        row = await cur.fetchone()
        return str(row[0]) if row and row[0] else None


async def retrieve_relevant_chunks(
    query: str,
    settings: Settings,
    top_k: int = 4,
) -> list[RetrievedSource]:
    """Query `rag.document_chunks` using hybrid pgvector cosine + full-text ranking."""
    async with await psycopg.AsyncConnection.connect(settings.database_url) as conn:
        stored_provider = await _detect_stored_embedding_provider(conn)

        # Match the stored embedding space so vector cosine distances remain comparable
        if stored_provider == "local":
            query_vec = compute_local_embedding(query, dimensions=settings.embedding_dimensions)
        else:
            vectors, _ = await generate_embeddings([query], settings=settings)
            query_vec = vectors[0]

        async with conn.cursor() as cur:
            await cur.execute(
                _HYBRID_SEARCH_SQL,
                {
                    "query_vec": format_pgvector(query_vec),
                    "query_text": query,
                    "top_k": top_k,
                },
            )
            rows = await cur.fetchall()

    sources: list[RetrievedSource] = []
    for idx, row in enumerate(rows, start=1):
        document_id, title, source_type, source_url, section, effective_date, content, score = row
        # Normalize date string to ISO-8601 timestamp if stored as YYYY-MM-DD
        timestamp = (
            f"{effective_date}T00:00:00Z"
            if len(str(effective_date)) == 10
            else str(effective_date)
        )
        # Scale hybrid similarity into an intuitive [0.55, 0.99] confidence range
        confidence = round(min(0.99, max(0.55, 0.45 + float(score) * 0.65)), 2)

        sources.append(
            RetrievedSource(
                citation_id=str(idx),
                document_id=str(document_id),
                title=str(title),
                source_type=str(source_type),
                source_url=str(source_url),
                section=str(section),
                content=str(content),
                effective_date=timestamp,
                confidence=confidence,
            )
        )

    return sources
