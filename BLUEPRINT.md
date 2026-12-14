# Cited Agent Studio — Technical Architecture & Reference Guide

> **A living reference explaining what Cited Agent Studio does, how every layer works together, and how to operate or extend the platform in the future.**

---

## 1. What This Project Is & Why It Exists

Enterprise AI chatbots usually fail in real workflows because they:
1. **Hallucinate** without linking back to verifiable documents or live system records.
2. **Freeze the UI** during multi-step tool calls instead of streaming live progress.
3. **Cannot safely mutate state**—giving an LLM direct write access to ERP/warehouse APIs risks unauthorized actions, duplicate requests on retries, and prompt injection.

**Cited Agent Studio** solves all three in a polyglot, production-patterned architecture:
- **Every factual claim is grounded** in hybrid `pgvector` + full-text policy retrieval or live API records, rendered as clickable `[1]`, `[2]` pills inside a Citation Inspector Drawer.
- **Every reasoning step streams in real time** over typed Server-Sent Events (`step_update`, `citation_added`, `token`, `approval_required`, `done`).
- **Every write mutation pauses at a Human-in-the-Loop (HITL) gate** persisted in PostgreSQL (`AsyncPostgresSaver`), requiring explicit operator approval and an `X-Idempotency-Key` before executing against the Java Spring Boot core microservice.
- **Every request is traced end-to-end** with a W3C `traceparent` ID originating in the browser and flowing through Node.js, Python, and Java into Jaeger and Prometheus/Grafana.

---

## 2. How a Request Flows End-to-End

Here is what happens under the hood when a user submits:
> *"Customer reported broken item on order #ORD-8821. Check policy, verify inventory, and process replacement."*

```text
1. React UI (frontend :5173)
   ├─ Generates W3C traceparent (`00-<traceId>-<spanId>-01`)
   ├─ Obtains Bearer JWT via `POST /api/v1/auth/dev-token` (or OIDC provider)
   └─ Opens `fetch()` ReadableStream to `POST /api/v1/agent/stream`

2. Node.js API Gateway (gateway-node :4000)
   ├─ Validates CORS & Redis rate limit (keyed by verified `sub`)
   ├─ Verifies Bearer JWT (`dev_jwt` HS256 or `oidc_jwks` RS256)
   ├─ Extracts `sub` & `role`, injects `X-Actor-Sub` / `X-Actor-Role` + `traceparent`
   └─ Streams SSE response from `agent-python` without buffering

3. Python AI Orchestrator (agent-python :8000) — LangGraph State Machine
   ├─ [planner]       Extracts order number (`ORD-8821`) & detects write intent
   ├─ [retrieve]      Runs READ tools automatically:
   │                  • Hybrid `pgvector` + `ts_rank_cd` search on `rag.document_chunks`
   │                  • `GET /api/v1/orders/ORD-8821` on `core-java`
   │                  • `GET /api/v1/inventory?sku=ITEM-402` on `core-java`
   │                  Emits `citation_added` events for policies [1][2] & APIs [3][4]
   ├─ [synthesize]    Wraps retrieved data in `<untrusted_context>` XML tags
   │                  Streams grounded tokens `[1]..[4]` via OpenRouter (or offline fallback)
   ├─ [policy_guard]  Builds `POST /api/v2/warehouse/shipments` payload & idempotency key
   └─ [human_approval] Calls LangGraph `interrupt()` -> saves state to PostgreSQL `checkpoints`
                      Emits `approval_required` SSE event and pauses cleanly

4. Human Review in React UI
   ├─ User inspects citations `[1]..[4]` in the Citation Inspector Drawer
   ├─ User optionally adjusts `qty` or `warehouse` (`WH-EAST` / `WH-CENTRAL`)
   └─ User clicks [Approve & Ship] -> `POST /api/v1/agent/workflows/{id}/decision`

5. Resumption & Transactional Execution
   ├─ `agent-python` loads the PostgreSQL checkpoint via `Command(resume=...)`
   ├─ [execute_action] Calls `core-java` `POST /api/v2/warehouse/shipments`
   │                   with `X-Idempotency-Key: wf-{workflow_id}-ship` & `X-Actor-Role`
   ├─ `core-java` atomically decrements `WH-EAST` stock, creates `core.shipments` row,
   │              and caches response hash in `core.idempotency_keys` (`@Transactional`)
   └─ `agent-python` records `HITL_ACTION_EXECUTED` + OpenTelemetry `trace_id` in `audit.audit_logs`
```

---

## 3. Codebase Map (Where Everything Lives)

### `frontend/` — React 19 + TypeScript + Tailwind CSS (Vite)
| File | Purpose |
| :--- | :--- |
| `src/App.tsx` | 3-pane responsive workspace shell, navigation state, and Citation Inspector state |
| `src/hooks/useAgentStream.ts` | Custom `fetch` + `ReadableStream` SSE client, JWT session helper, `submitDecision()` |
| `src/utils/sseParser.ts` | Incremental chunk-safe SSE parser (`step_update`, `citation_added`, `token`, `approval_required`, `done`) |
| `src/utils/trace.ts` | Browser W3C `traceparent` generator |
| `src/components/workspace/AgentStudioWorkspace.tsx` | Conversation feed, suggested prompts, trace badge, and composer |
| `src/components/workspace/ExecutionTimeline.tsx` | Collapsible Execution Pipeline accordion showing live step states |
| `src/components/workspace/CitedMarkdown.tsx` | Safe markdown renderer converting `[1]`, `[2]` into interactive citation pills |
| `src/components/workspace/HitlApprovalCard.tsx` | Interactive approval card with JSON viewer, parameter editor, and Approve/Reject controls |
| `src/components/layout/TopBar.tsx`, `Sidebar.tsx`, `InspectorDrawer.tsx` | Responsive navigation, mobile drawers (`dvh`-safe), and Citation Inspector |
| `Dockerfile`, `nginx.conf` | Multi-stage build serving static assets + unbuffered Nginx `/api/` proxy |

### `gateway-node/` — Fastify 5 + TypeScript API Gateway / BFF
| File | Purpose |
| :--- | :--- |
| `src/config.ts` | Loads `AUTH_MODE`, OIDC JWKS / dev secret, Redis URL, CORS, rate limits, OTel config |
| `src/auth/jwtVerifier.ts` | Verifies HS256 dev tokens (`dev_jwt`) or remote OIDC JWKS (`oidc_jwks`); extracts `sub` & `role` |
| `src/routes/auth.ts` | `POST /api/v1/auth/dev-token` (only active when `AUTH_MODE=dev_jwt`) |
| `src/routes/proxy.ts` | Streams SSE from `agent-python`, proxies HITL decisions & `core-java` reads with OBO + `traceparent` headers |
| `src/routes/health.ts` | `/health/live` and `/health/ready` probing Redis, `agent-python`, and `core-java` |
| `src/telemetry.ts` | OpenTelemetry Fastify span hooks (`onRequest`/`onResponse`) + `prom-client` `/metrics` |
| `src/app.ts`, `src/server.ts` | Fastify setup with `@fastify/cors`, `@fastify/rate-limit` (Redis), and graceful shutdown |

### `agent-python/` — FastAPI + LangGraph AI Orchestrator
| File | Purpose |
| :--- | :--- |
| `app/main.py`, `app/config.py` | FastAPI factory, CORS, `pydantic-settings` config (OpenRouter, Postgres, Redis, OTel) |
| `app/dependencies.py`, `app/routers/health.py` | `/health/live` and `/health/ready` (verifies `pgvector` extension + Redis `PING`) |
| `app/schemas/stream.py` | Pydantic models for `ChatStreamRequest`, SSE frames, `ApprovalRequiredData`, `WorkflowDecisionRequest`, `ActionResultData` |
| `app/rag/chunker.py` | Heading-aware markdown splitter preserving `policy_id`, `effective_date`, and section anchors |
| `app/rag/embeddings.py` | OpenRouter/OpenAI-compatible `/embeddings` client with deterministic 1536-dim local fallback |
| `app/rag/ingest.py`, `scripts/ingest_policies.py` | Idempotent ingestion CLI (`uv run python -m scripts.ingest_policies`) |
| `app/rag/retriever.py` | Hybrid retrieval (`0.75 * cosine_similarity + 0.25 * ts_rank_cd`) against `rag.document_chunks` |
| `app/tools/core_java.py` | Async `httpx` wrappers for `core-java` (`fetch_order`, `fetch_inventory`, `dispatch_shipment`) + `audit.audit_logs` writer |
| `app/agent/state.py`, `app/agent/graph.py` | LangGraph state machine (`planner -> retrieve -> synthesize -> policy_guard -> human_approval -> execute_action \| record_rejection`) |
| `app/services/streaming.py`, `app/routers/agent.py` | `AsyncPostgresSaver` checkpoint lifecycle, SSE event streaming, and `POST /api/v1/agent/workflows/{id}/decision` |
| `app/telemetry.py` | OTel FastAPI + HTTPX instrumentation, `current_trace_id()`, and Prometheus `/metrics` |
| `data/policies/*.md` | Sample enterprise policies (`POL-402` Return Policy, `SEC-204` Zero-Trust API, `OPS-310` Warehouse SLA) |

### `core-java/` — Java 21 + Spring Boot 3.4 Enterprise Microservice
| File | Purpose |
| :--- | :--- |
| `CoreJavaApplication.java` | Spring Boot entrypoint & OpenAPI configuration (`/v3/api-docs`, `/swagger-ui.html`) |
| `domain/` & `repository/` | JPA entities mapped to `core` schema: `CustomerOrder`, `WarehouseInventory`, `ShipmentRecord`, `IdempotencyRecord` |
| `seed/DomainDataSeeder.java` | Seeds `ORD-8821` (`$649.00`, `ITEM-402`), `ORD-8822`, and `WH-EAST`/`WH-CENTRAL` stock |
| `controller/OrderController.java` | `GET /api/v1/orders` and `GET /api/v1/orders/{orderNumber}` (with 30-day & `>$500` flags) |
| `controller/InventoryController.java` | `GET /api/v1/inventory?sku=...` and `GET /api/v1/inventory/{sku}` |
| `controller/WarehouseShipmentController.java` & `service/ShipmentService.java` | `@Transactional` `POST /api/v2/warehouse/shipments` enforcing `X-Idempotency-Key` (SHA-256 replay/conflict), `X-Actor-Role` RBAC, and atomic stock updates |
| `controller/HealthController.java` & `exception/GlobalExceptionHandler.java` | `/health/live`, `/health/ready`, and structured `400`/`403`/`404`/`409` JSON error responses |

### `deploy/` — Local Stack, Observability & Kubernetes Helm
| Path | Purpose |
| :--- | :--- |
| `docker-compose.yml`, `.env.example` | PostgreSQL 16 + `pgvector` (`5433`), Redis 7 (`6379`), Jaeger (`16686`), OTel Collector (`4317`/`4318`), Prometheus (`9090`), Grafana (`3001`) |
| `postgres/init/01_init.sql` | Enables `vector` + `pgcrypto`; creates `rag`, `agent`, `core`, `audit` schemas and `rag.document_chunks` (HNSW + GIN) + `audit.audit_logs` |
| `otel/otel-collector-config.yaml`, `prometheus/prometheus.yml`, `grafana/` | OTLP trace pipeline, scrape jobs, provisioned datasources, and Golden Signals dashboard |
| `helm/cited-agent-studio/` | Umbrella Helm chart (`values.yaml`, `values-cloud.yaml`, `values-onprem.yaml`, HPA, Ingress, Probes, ConfigMap, Secrets) |

---

## 4. API & SSE Event Reference

### Gateway / Public API (`:4000`, proxied at `/api` in Vite & Nginx)
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `POST /api/v1/auth/dev-token` | Public (`dev_jwt` only) | Issues a signed HS256 dev JWT for `{ sub, role }` |
| `POST /api/v1/agent/stream` | Bearer JWT | Streams SSE events from `agent-python` |
| `POST /api/v1/agent/workflows/{workflowId}/decision` | Bearer JWT | Resumes a paused HITL checkpoint (`{ approved, modified_payload }`) |
| `GET /api/v1/orders/{orderNumber}` | Bearer JWT | Proxies order lookup to `core-java` |
| `GET /api/v1/inventory?sku=...` | Bearer JWT | Proxies warehouse stock lookup to `core-java` |
| `GET /health/live`, `GET /health/ready`, `GET /metrics` | Public | Liveness, readiness, and Prometheus metrics |

### Typed SSE Event Frames (`POST /api/v1/agent/stream`)
- `event: step_update` -> `{"step_id":"planner|retrieve|synthesize|policy_guard|human_approval","label":"...","status":"running|completed|failed|awaiting_approval","detail":"..."}`
- `event: citation_added` -> `{"id":"1","title":"...","source_type":"policy_doc|api_record|database_view","snippet":"...","url":"...","confidence":0.95,"document_timestamp":"..."}`
- `event: token` -> `{"content":"..."}`
- `event: approval_required` -> `{"workflow_id":"...","action_id":"...","title":"...","description":"...","method":"POST","endpoint":"/api/v2/warehouse/shipments","payload":{...},"idempotency_key":"wf-...-ship","required_role":"dev_admin"}`
- `event: done` -> `{"workflow_id":"...","session_id":"...","total_citations":4,"awaiting_approval":true,"finished_at":"..."}`

---

## 5. Database Tables (`cited_agent_studio` on PostgreSQL 16 + `pgvector`)

| Schema.Table | Owner / Writer | Purpose |
| :--- | :--- | :--- |
| `rag.document_chunks` | `agent-python` (`ingest.py`) | Chunked enterprise policy text, JSONB metadata, `vector(1536)` HNSW index, and `tsvector` GIN index |
| `public.checkpoints` (+ LangGraph tables) | `agent-python` (`AsyncPostgresSaver`) | Persists paused LangGraph state across restarts until HITL approval/rejection |
| `audit.audit_logs` | `agent-python` (`core_java.py`) | Append-only audit trail with OTel `trace_id`, `workflow_id`, `actor_sub`, `approval_status`, and JSONB payload |
| `core.orders` | `core-java` (`DomainDataSeeder`) | Customer orders (`ORD-8821`, `ORD-8822`) |
| `core.warehouse_inventory` | `core-java` (`DomainDataSeeder`) | Regional warehouse stock counts (`WH-EAST`, `WH-CENTRAL`) |
| `core.shipments` | `core-java` (`ShipmentService`) | Dispatched replacement shipments linked to `idempotency_key` |
| `core.idempotency_keys` | `core-java` (`ShipmentService`) | Stores SHA-256 request hash and cached JSON response for safe retries (`X-Idempotent-Replay: true`) and `409 Conflict` detection |

---

## 6. How to Extend & Customize Later

1. **Add More Enterprise Policy Documents:**
   Drop `.md` files into `agent-python/data/policies/` and run:
   ```bash
   cd agent-python && uv run python -m scripts.ingest_policies
   ```
   *(If you switch embedding providers/models later, re-run ingestion so all rows in `rag.document_chunks` share the same vector space.)*

2. **Switch LLM Provider or Run Offline/On-Premises:**
   Edit `agent-python/.env` (or Helm `values-cloud.yaml` / `values-onprem.yaml`):
   - **OpenRouter:** `LLM_BASE_URL=https://openrouter.ai/api/v1`, set `LLM_API_KEY`, pick any `LLM_MODEL` (e.g., `openai/gpt-4o-mini`, `anthropic/claude-3.5-sonnet`).
   - **Local Ollama / vLLM:** `LLM_BASE_URL=http://localhost:11434/v1`, `LLM_API_KEY=ollama`, `LLM_MODEL=llama3.2`, `EMBEDDING_PROVIDER=local`.

3. **Connect Production OIDC (Keycloak / Auth0 / Microsoft Entra ID):**
   In `gateway-node/.env` (or Helm values), set:
   ```env
   AUTH_MODE=oidc_jwks
   OIDC_JWKS_URI=https://<your-idp>/protocol/openid-connect/certs
   OIDC_ISSUER=https://<your-idp>
   OIDC_AUDIENCE=cited-agent-studio
   ```
   The gateway will disable `/api/v1/auth/dev-token` and verify all Bearer tokens against your IdP's JWKS keys.

4. **Add a New Agent Tool (e.g., Ticketing / Refunds):**
   1. Add the endpoint in `core-java` (enforce `X-Idempotency-Key` if it mutates state).
   2. Add an async client wrapper in `agent-python/app/tools/`.
   3. Wire it into `retrieve_node` (if `READ`) or `policy_guard_node` + `execute_action_node` (if HITL-gated `WRITE`) in `agent-python/app/agent/graph.py`.
   4. Proxy any direct read paths through `gateway-node/src/routes/proxy.ts`.
