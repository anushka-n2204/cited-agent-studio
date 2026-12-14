"""Unit tests for markdown chunking and local pgvector embedding helpers."""

import math
from pathlib import Path

from app.rag.chunker import chunk_markdown_document
from app.rag.embeddings import compute_local_embedding, format_pgvector
from app.rag.ingest import DEFAULT_POLICIES_DIR, load_policy_chunks


def _cosine(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b, strict=True))


def test_chunk_markdown_document_preserves_sections_and_metadata() -> None:
    sample = (
        "# Sample Policy\n\n"
        "Effective Date: 2026-12-01\n"
        "Policy ID: POL-999\n\n"
        "## Section 1: Rules\n"
        "All write requests require HITL approval before execution.\n\n"
        "## Section 2: Exceptions\n"
        "Read-only queries are auto-approved.\n"
    )
    chunks = chunk_markdown_document(
        document_id="sample_policy",
        markdown_text=sample,
        source_url="/docs/policies/sample.md",
    )

    assert len(chunks) == 2
    assert chunks[0].title == "Sample Policy"
    assert chunks[0].metadata["policy_id"] == "POL-999"
    assert chunks[0].metadata["section"] == "Section 1: Rules"
    assert chunks[0].source_url == "/docs/policies/sample.md#section-1-rules"
    assert chunks[1].chunk_index == 1


def test_load_sample_policy_corpus() -> None:
    chunks, doc_count = load_policy_chunks(Path(DEFAULT_POLICIES_DIR))
    assert doc_count == 3
    assert len(chunks) >= 6


def test_compute_local_embedding_is_unit_normalized_and_semantic() -> None:
    vec_refund = compute_local_embedding("Damaged item refund approval policy over $500")
    vec_related = compute_local_embedding("Supervisor approval for damaged item refund")
    vec_unrelated = compute_local_embedding("Kubernetes Helm chart horizontal pod autoscaling")

    assert len(vec_refund) == 1536
    norm = math.sqrt(sum(v * v for v in vec_refund))
    assert abs(norm - 1.0) < 1e-6

    sim_related = _cosine(vec_refund, vec_related)
    sim_unrelated = _cosine(vec_refund, vec_unrelated)
    assert sim_related > sim_unrelated

    literal = format_pgvector(vec_refund)
    assert literal.startswith("[") and literal.endswith("]")
