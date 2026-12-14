"""Embedding generation with OpenRouter / OpenAI-compatible API and deterministic local fallback."""

import hashlib
import logging
import math
import re
import struct

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)

_WORD_RE = re.compile(r"[a-z0-9_]+")


def compute_local_embedding(text: str, dimensions: int = 1536) -> list[float]:
    """Compute a deterministic L2-normalized feature-hashing vector for offline/local RAG."""
    vector = [0.0] * dimensions
    normalized = text.lower()
    tokens = _WORD_RE.findall(normalized)

    features: list[tuple[str, float]] = [(tok, 1.5) for tok in tokens]
    # Add character trigrams so partial/inflected terms retain similarity
    for tok in tokens:
        if len(tok) >= 3:
            for idx in range(len(tok) - 2):
                features.append((f"tri:{tok[idx : idx + 3]}", 0.5))

    for feat, weight in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        raw_idx, sign_byte = struct.unpack("<IB", digest[:5])
        bucket = raw_idx % dimensions
        sign = 1.0 if (sign_byte & 1) == 0 else -1.0
        vector[bucket] += sign * weight

    norm = math.sqrt(sum(v * v for v in vector))
    if norm == 0.0:
        return vector
    return [v / norm for v in vector]


async def _fetch_remote_embeddings(
    texts: list[str],
    base_url: str,
    api_key: str,
    model: str,
    site_url: str,
    app_name: str,
) -> list[list[float]]:
    url = f"{base_url.rstrip('/')}/embeddings"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": site_url,
        "X-Title": app_name,
    }
    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            url,
            headers=headers,
            json={"model": model, "input": texts},
        )
        response.raise_for_status()
        payload = response.json()

    data = sorted(payload["data"], key=lambda item: item["index"])
    return [item["embedding"] for item in data]


async def generate_embeddings(texts: list[str], settings: Settings) -> tuple[list[list[float]], str]:
    """Generate embeddings using OpenRouter/OpenAI-compatible API or local fallback.

    Returns `(embeddings, provider_used)` where `provider_used` is `"openai_compatible"` or `"local"`.
    """
    if not texts:
        return [], "local"

    api_key = settings.embedding_api_key or settings.llm_api_key
    wants_remote = settings.embedding_provider == "openai_compatible" or (
        settings.embedding_provider == "auto" and bool(api_key)
    )

    if wants_remote:
        if not api_key:
            raise ValueError(
                "EMBEDDING_PROVIDER=openai_compatible requires EMBEDDING_API_KEY or LLM_API_KEY"
            )
        try:
            vectors = await _fetch_remote_embeddings(
                texts=texts,
                base_url=settings.embedding_base_url,
                api_key=api_key,
                model=settings.embedding_model,
                site_url=settings.openrouter_site_url,
                app_name=settings.openrouter_app_name,
            )
            return vectors, "openai_compatible"
        except (httpx.HTTPError, KeyError, ValueError) as exc:
            if settings.embedding_provider == "openai_compatible":
                raise
            logger.warning(
                "Remote embedding call failed (%s); falling back to local embeddings",
                exc,
            )

    local_vectors = [
        compute_local_embedding(text, dimensions=settings.embedding_dimensions) for text in texts
    ]
    return local_vectors, "local"


def format_pgvector(vector: list[float]) -> str:
    """Format a Python float list into a pgvector literal string."""
    return "[" + ",".join(f"{value:.6f}" for value in vector) + "]"
