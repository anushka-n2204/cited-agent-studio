"""CLI script to ingest enterprise policy documents into PostgreSQL pgvector."""

import argparse
import asyncio
from pathlib import Path

from app.config import get_settings
from app.rag.ingest import DEFAULT_POLICIES_DIR, ingest_directory


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Chunk and embed enterprise policy documents into PostgreSQL pgvector.",
    )
    parser.add_argument(
        "--dir",
        type=Path,
        default=DEFAULT_POLICIES_DIR,
        help="Directory containing markdown policy files (default: data/policies)",
    )
    args = parser.parse_args()

    settings = get_settings()
    summary = asyncio.run(ingest_directory(settings=settings, policies_dir=args.dir))
    print(
        f"Ingested {summary.documents_processed} documents -> "
        f"{summary.chunks_upserted} chunks into rag.document_chunks "
        f"(embedding_provider={summary.embedding_provider})"
    )


if __name__ == "__main__":
    main()
