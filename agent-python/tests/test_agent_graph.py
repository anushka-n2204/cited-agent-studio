"""Tests for the LangGraph `planner -> retrieve -> synthesize` state machine."""

from app.agent.graph import build_agent_graph, build_grounded_user_prompt
from app.config import Settings
from app.rag.retriever import RetrievedSource


def _sample_sources() -> list[RetrievedSource]:
    return [
        RetrievedSource(
            citation_id="1",
            document_id="01_return_and_replacement_policy",
            title="Enterprise Return & Damage Replacement Policy (v4.0)",
            source_type="policy_doc",
            source_url="/docs/policies/01_return_and_replacement_policy.md#section-2",
            section="Section 2: High-Value & Out-of-Window Escalation",
            content="Orders exceeding $500 require explicit supervisor sign-off via HITL.",
            effective_date="2026-11-15T00:00:00Z",
            confidence=0.94,
        ),
        RetrievedSource(
            citation_id="2",
            document_id="02_zero_trust_api_security",
            title="Zero-Trust API Execution & Idempotency Standard",
            source_type="policy_doc",
            source_url="/docs/policies/02_zero_trust_api_security.md#section-3",
            section="Section 3: Idempotency & Prompt Injection Defense",
            content="Every mutating HTTP request must include an X-Idempotency-Key header.",
            effective_date="2026-10-28T00:00:00Z",
            confidence=0.91,
        ),
    ]


def test_build_grounded_user_prompt_wraps_sources_in_untrusted_context() -> None:
    prompt = build_grounded_user_prompt("What is the refund policy?", _sample_sources())
    assert "<untrusted_context>" in prompt
    assert "</untrusted_context>" in prompt
    assert 'id="[1]"' in prompt
    assert 'id="[2]"' in prompt


async def _fake_retriever(_query: str, _settings: Settings, top_k: int = 3) -> list[RetrievedSource]:
    return _sample_sources()[:top_k]


def test_langgraph_executes_with_offline_grounded_synthesis() -> None:
    import asyncio

    settings = Settings(llm_api_key="")
    graph = build_agent_graph(settings=settings, retriever_fn=_fake_retriever)
    result = asyncio.run(
        graph.ainvoke(
            {
                "query": "What is the refund approval policy?",
                "session_id": "s1",
                "workflow_id": "w1",
            }
        )
    )

    assert len(result["citations"]) == 2
    assert "[1]" in result["answer"]
    assert "[2]" in result["answer"]
