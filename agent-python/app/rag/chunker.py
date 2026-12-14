"""Heading-aware markdown chunker for enterprise policy documents."""

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class DocumentChunk:
    """A single chunk ready for embedding and insertion into `rag.document_chunks`."""

    document_id: str
    title: str
    source_type: str
    source_url: str
    chunk_index: int
    content: str
    metadata: dict[str, str | int]


_HEADING_RE = re.compile(r"^(#{1,3})\s+(.+)$")


def _extract_title_and_metadata(text: str, fallback_title: str) -> tuple[str, dict[str, str]]:
    title = fallback_title
    doc_meta: dict[str, str] = {}

    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("# ") and title == fallback_title:
            title = stripped.removeprefix("# ").strip()
        elif stripped.startswith("Effective Date:"):
            doc_meta["effective_date"] = stripped.removeprefix("Effective Date:").strip()
        elif stripped.startswith("Policy ID:"):
            doc_meta["policy_id"] = stripped.removeprefix("Policy ID:").strip()

    return title, doc_meta


def _split_with_overlap(text: str, max_chars: int, overlap_chars: int) -> list[str]:
    clean = text.strip()
    if not clean:
        return []
    if len(clean) <= max_chars:
        return [clean]

    chunks: list[str] = []
    start = 0
    step_overlap = min(overlap_chars, max_chars // 3)

    while start < len(clean):
        end = min(start + max_chars, len(clean))
        if end < len(clean):
            # Prefer breaking on a whitespace boundary so words stay intact
            space_idx = clean.rfind(" ", start + (max_chars // 2), end)
            if space_idx != -1:
                end = space_idx
        piece = clean[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= len(clean):
            break
        start = max(end - step_overlap, start + 1)

    return chunks


def chunk_markdown_document(
    document_id: str,
    markdown_text: str,
    source_url: str,
    source_type: str = "policy_doc",
    max_chars: int = 700,
    overlap_chars: int = 120,
) -> list[DocumentChunk]:
    """Split a markdown policy document into section-aware overlapping chunks."""
    title, doc_meta = _extract_title_and_metadata(markdown_text, fallback_title=document_id)

    sections: list[tuple[str, list[str]]] = []
    current_section = "Overview"
    current_lines: list[str] = []

    for line in markdown_text.splitlines():
        match = _HEADING_RE.match(line.strip())
        if match and len(match.group(1)) >= 2:
            if current_lines:
                sections.append((current_section, current_lines))
                current_lines = []
            current_section = match.group(2).strip()
        else:
            current_lines.append(line)

    if current_lines:
        sections.append((current_section, current_lines))

    chunks: list[DocumentChunk] = []
    chunk_index = 0

    for section_name, lines in sections:
        section_body = "\n".join(lines).strip()
        if not section_body:
            continue

        # Skip pure header-only blocks containing only title/date/id metadata
        non_meta_lines = [
            ln
            for ln in section_body.splitlines()
            if ln.strip()
            and not ln.strip().startswith("# ")
            and not ln.strip().startswith("Effective Date:")
            and not ln.strip().startswith("Policy ID:")
        ]
        if not non_meta_lines:
            continue

        for piece in _split_with_overlap(section_body, max_chars=max_chars, overlap_chars=overlap_chars):
            slug = re.sub(r"[^a-z0-9]+", "-", section_name.lower()).strip("-")
            metadata: dict[str, str | int] = {
                **doc_meta,
                "section": section_name,
                "char_count": len(piece),
            }
            chunks.append(
                DocumentChunk(
                    document_id=document_id,
                    title=title,
                    source_type=source_type,
                    source_url=f"{source_url}#{slug}" if slug else source_url,
                    chunk_index=chunk_index,
                    content=piece,
                    metadata=metadata,
                )
            )
            chunk_index += 1

    return chunks
