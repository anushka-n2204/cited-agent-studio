# Cited Agent Studio

> **A full-stack, verifiable AI agent platform that streams source-cited answers and automates multi-step workflows through secure, human-approved API calls.**

[![React](https://img.shields.io/badge/React-19_%2B_TypeScript-61DAFB.svg)](#service-inventory)
[![Node.js](https://img.shields.io/badge/Node.js-Fastify_5_Gateway-339933.svg)](#service-inventory)
[![Python](https://img.shields.io/badge/Python-3.12_%2B_LangGraph-3776AB.svg)](#service-inventory)
[![Java](https://img.shields.io/badge/Java-21_%2B_Spring_Boot_3.4-ED8B00.svg)](#service-inventory)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16_%2B_pgvector-4169E1.svg)](#service-inventory)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-Helm_Cloud_%26_On--Prem-326CE5.svg)](#production-docker--kubernetes-deployment)

---

## Overview

**Cited Agent Studio** bridges the gap between conversational AI and reliable enterprise workflow automation. Across a polyglot microservice architecture (**React + TypeScript**, **Node.js/Fastify**, **Python/FastAPI + LangGraph**, **Java 21/Spring Boot 3**), every factual claim is grounded in verifiable citations (`pgvector` policies and live API records) while state-mutating actions are gated behind OIDC/JWT permissions, `X-Idempotency-Key` enforcement, and PostgreSQL-checkpointed **Human-in-the-Loop (HITL)** approval.

### Key Capabilities
- **Typed Real-Time SSE Streaming:** Browser `fetch` + `ReadableStream` client consumes `step_update`, `citation_added`, `token`, `approval_required`, and `done` events without losing custom `Authorization` or `traceparent` headers.
- **Interactive Citation Inspector:** Inline `[1]`, `[2]` badges open a responsive Citation Inspector Drawer displaying document metadata, source type (`policy_doc` / `api_record`), confidence score, timestamp, and exact excerpt.
- **Hybrid RAG + LangGraph State Machine:** Combines `pgvector` HNSW cosine similarity with PostgreSQL `ts_rank_cd` full-text search, wraps retrieved context in `<untrusted_context>` delimiters, and streams grounded answers via OpenRouter (or any OpenAI-compatible / self-hosted vLLM / Ollama endpoint, plus an offline grounded fallback).
- **Checkpointed Human-in-the-Loop (HITL):** Uses LangGraph `interrupt()` + `AsyncPostgresSaver` to persist workflow state in PostgreSQL before any `WRITE` API call (`POST /api/v2/warehouse/shipments`), letting operators inspect/modify parameters and approve or reject execution.
- **Zero-Trust Gateway & Idempotent Core Services:** Node.js Fastify BFF enforces CORS, Redis-backed rate limiting, and JWT verification (`dev_jwt` or OIDC JWKS) with `X-Actor-Sub` / `X-Actor-Role` forwarding; Java Spring Boot enforces `X-Idempotency-Key` replay/conflict detection and `@Transactional` stock mutations.
- **End-to-End Observability:** W3C `traceparent` propagation from React through Node.js, Python, and Java into **OpenTelemetry Collector -> Jaeger**, alongside **Prometheus** `/metrics` scraping and a **Grafana** Golden Signals dashboard.

---

## System Architecture

```text
+-----------------------------------------------------------------------------------+
|                        CLIENT LAYER (frontend - Vite :5173)                       |
|   React 19 + TypeScript + Tailwind CSS • SSE Stream Parser • Citation Drawer      |
|   • Interactive HITL Approval Card • W3C traceparent Originator                   |
+-----------------------------------------+-----------------------------------------+
                                          | HTTP / SSE + Bearer JWT + traceparent
                                          v
+-----------------------------------------------------------------------------------+
|                     API GATEWAY / BFF (gateway-node - Fastify :4000)              |
|   CORS • Redis Rate Limiting • OIDC/JWT Verification • OBO Header Forwarding      |
+--------------------+--------------------------------------------+-----------------+
                     |                                            |
                     v                                            v
+-----------------------------------------+  +--------------------------------------+
| AI ORCHESTRATOR (agent-python :8000)    |  | CORE DOMAIN SERVICE (core-java :8081)|
| • FastAPI + LangGraph + AsyncPostgres   |  | • Spring Boot 3.4 + JPA + OpenAPI    |
| • Hybrid pgvector + Full-Text RAG       |  | • READ Orders & Warehouse Stock      |
| • OpenRouter / OpenAI-Compatible LLM    |  | • WRITE Shipments (X-Idempotency-Key)|
+--------------------+--------------------+  +-------------------+------------------+
                     |                                           |
                     +---------------------+---------------------+
                                           |
                                           v
+-----------------------------------------------------------------------------------+
|                 PERSISTENCE & OBSERVABILITY STACK (deploy/docker-compose.yml)     |
| • PostgreSQL 16 + pgvector (:5433) • Redis 7 (:6379) • OTel Collector (:4317/4318)|
| • Jaeger UI (:16686) • Prometheus (:9090) • Grafana (:3001)                       |
+-----------------------------------------------------------------------------------+
```

---

## Service Inventory

| Directory | Stack | Default Port | Role |
| :--- | :--- | :--- | :--- |
| [`frontend/`](./frontend) | React 19, TypeScript, Tailwind CSS, Vite | `5173` (Nginx `8080` in Docker) | Responsive 3-pane workspace, SSE stream consumer, Citation Inspector Drawer, HITL approval UI |
| [`gateway-node/`](./gateway-node) | Node.js, Fastify 5, TypeScript, `jose`, `ioredis` | `4000` | BFF edge gateway: JWT auth (`dev_jwt` / `oidc_jwks`), Redis rate limiting, CORS, SSE & REST proxying, `/metrics` |
| [`agent-python/`](./agent-python) | Python 3.12 (`uv`), FastAPI, LangGraph, `psycopg` | `8000` | Stateful planner/retriever/synthesizer/HITL agent, `pgvector` ingestion & hybrid search, `AsyncPostgresSaver` checkpoints |
| [`core-java/`](./core-java) | Java 21, Spring Boot 3.4, Spring Data JPA, Maven | `8081` | Transactional CRM Orders (`ORD-8821`, `ORD-8822`), Warehouse Inventory (`WH-EAST`, `WH-CENTRAL`), idempotent Shipments API |
| [`deploy/`](./deploy) | Docker Compose, OTel, Prometheus, Grafana, Helm | `5433`, `6379`, `16686`, `9090`, `3001` | Local backing services, observability configs, and cloud/on-prem Kubernetes Helm chart |

---

## Quick Start (Local Development)

### Prerequisites
- **Docker & Docker Compose**
- **Node.js 22+** & `npm`
- **Python 3.12+** & [`uv`](https://docs.astral.sh/uv/)
- **Java 21** (`openjdk@21`) & **Maven 3.9+**

### 1. Start Infrastructure & Observability (`deploy/docker-compose.yml`)
Starts PostgreSQL 16 (`pgvector` on host port `5433` to avoid colliding with a local Postgres on `5432`), Redis (`6379`), Jaeger (`16686`), OpenTelemetry Collector (`4317`/`4318`), Prometheus (`9090`), and Grafana (`3001`):

```bash
cp -n deploy/.env.example deploy/.env
docker compose -f deploy/docker-compose.yml up -d --wait
docker compose -f deploy/docker-compose.yml ps
```

### 2. Configure Environments & Ingest Sample Policies
```bash
cp -n agent-python/.env.example agent-python/.env
cp -n gateway-node/.env.example gateway-node/.env
cp -n core-java/.env.example core-java/.env
```

*(Optional)* Add your OpenRouter (or OpenAI-compatible) API key in `agent-python/.env` (`LLM_API_KEY=...`). Without an API key, `agent-python` automatically uses deterministic local embeddings and an offline grounded synthesis fallback.

Install Python dependencies and load the 3 sample enterprise policy documents (`POL-402`, `SEC-204`, `OPS-310`) into `rag.document_chunks`:

```bash
cd agent-python
uv sync
uv run python -m scripts.ingest_policies
```

### 3. Run All 4 Application Services
Open four terminals from the repository root:

```bash
# Terminal 1: Java Core Domain Microservice (:8081)
cd core-java
# On macOS with Homebrew OpenJDK 21:
# export JAVA_HOME="/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home"
# export PATH="/opt/homebrew/opt/openjdk@21/bin:$PATH"
mvn spring-boot:run

# Terminal 2: Python AI Orchestrator (:8000)
cd agent-python
uv run uvicorn app.main:app --reload --port 8000

# Terminal 3: Node.js API Gateway (:4000)
cd gateway-node
npm install && npm run dev

# Terminal 4: React Frontend (:5173)
cd frontend
npm install && npm run dev
```

Open **http://localhost:5173** and try either:
- **Cited Policy Q&A:** *"What is the refund approval policy?"*
- **Full HITL Workflow:** *"Customer reported broken item on order #ORD-8821. Check policy, verify inventory, and process replacement."* — Inspect `[1]`–`[4]` citations (policy docs + live Java CRM/Inventory API records), optionally edit `qty` / `warehouse`, and click **Approve & Ship** or **Reject Action**.

---

## Testing & Verification

```bash
# Python (ruff lint + pytest unit/graph/HITL tests)
cd agent-python && OTEL_ENABLED=false uv run ruff check . && OTEL_ENABLED=false uv run pytest -v

# Frontend (SSE parser & W3C trace unit tests + TypeScript check + Vite build)
cd frontend && npm test && npm run typecheck && npm run build

# Node.js Gateway (TypeScript check + build + JWT/rate-limit/OBO tests)
cd gateway-node && npm run typecheck && npm run build && npm test

# Java Core Microservice (Order/Inventory READ + Idempotency/RBAC WRITE tests)
cd core-java && mvn test
```

---

## Observability & Dashboards

Once `deploy/docker-compose.yml` and the local services are running:
- **Jaeger Traces:** [http://localhost:16686](http://localhost:16686) — Inspect unified traces spanning `cited-gateway-node`, `cited-agent-python`, and `cited-core-java` from browser-generated `traceparent` headers.
- **Prometheus Metrics:** [http://localhost:9090](http://localhost:9090) — Scrapes `/metrics` on `gateway-node` (`:4000`), `/metrics` on `agent-python` (`:8000`), `/actuator/prometheus` on `core-java` (`:8081`), and `otel-collector:8889`.
- **Grafana Golden Signals:** [http://localhost:3001](http://localhost:3001) (default credentials `admin` / `admin`) — Pre-provisioned with Prometheus & Jaeger datasources and the **Cited Agent Studio - Golden Signals** dashboard.

---

## Production Docker & Kubernetes Deployment

### Multi-Stage Container Builds
```bash
docker build -t cited-agent/frontend:0.1.0 ./frontend
docker build -t cited-agent/gateway-node:0.1.0 ./gateway-node
docker build -t cited-agent/agent-python:0.1.0 ./agent-python
docker build -t cited-agent/core-java:0.1.0 ./core-java
```

### Kubernetes Helm Chart (`deploy/helm/cited-agent-studio/`)
Includes Deployments, ClusterIP Services, liveness/readiness probes, `agent-python` HorizontalPodAutoscaler, SSE-ready Nginx Ingress (`proxy-buffering: "off"`), and environment profiles:
- **Cloud Kubernetes (`values-cloud.yaml`):** ExternalSecrets reference, OIDC JWKS auth, cloud OpenAI-compatible/OpenRouter LLM config, HPA scaling up to 12 replicas.
- **Air-Gapped On-Premises (`values-onprem.yaml`):** Internal container registry, internal Keycloak OIDC, self-hosted `vLLM` endpoint, and local embeddings (`EMBEDDING_PROVIDER=local`).

```bash
# Lint and render manifests (using local helm or alpine/helm container)
helm lint ./deploy/helm/cited-agent-studio -f ./deploy/helm/cited-agent-studio/values-cloud.yaml
helm template cited-agent ./deploy/helm/cited-agent-studio -f ./deploy/helm/cited-agent-studio/values-onprem.yaml
```

---

## Documentation

- [BLUEPRINT.md](./BLUEPRINT.md) — Complete technical reference covering end-to-end request flows, file-by-file codebase map, API/SSE contracts, database schemas, and extension guides.
