# Project Blueprint: Enterprise Verifiable AI Agent & Workflow Automation Platform

## 1. Executive Summary & Problem Statement

### The Problem
Modern organizations possess vast amounts of internal documentation and dozens of disconnected software systems (CRMs, ERPs, ticketing tools, databases). Traditional AI chatbots fail in enterprise environments due to four critical limitations:
1. **Passive Execution:** They generate text advice rather than executing multi-step business workflows across APIs.
2. **Hallucination & Lack of Trust:** Responses lack verifiable links to underlying data sources, preventing adoption in regulated or high-stakes workflows.
3. **Poor Latency UX:** Multi-step reasoning loops take several seconds, leaving users staring at frozen interfaces without visibility into agent progress.
4. **Security & Governance Gaps:** Granting LLMs direct access to write-capable APIs risks privilege escalation, prompt injection, and unapproved state mutations.

### The Solution
Build a **full-stack, cloud-native, and on-premises-ready AI Agent Platform** featuring:
* **Responsive React Frontend:** Real-time streaming UI (Web & Mobile-responsive) displaying live agent execution steps, interactive inline citations, and Human-in-the-Loop (HITL) approval controls.
* **Python AI Orchestration Engine:** State-machine-driven agent capable of multi-step planning, tool selection, retrieval-augmented generation (RAG), and deterministic interruption for human approval.
* **Enterprise Service & Data Layer:** Polyglot microservices (**Java Spring Boot** for core transactional/ERP domains, **Node.js** API Gateway/BFF) backed by relational (**PostgreSQL**), vector (**pgvector**), and caching (**Redis**) stores.
* **Zero-Trust Security & Baked-In Observability:** OAuth 2.0 / OIDC On-Behalf-Of (OBO) authorization, OpenTelemetry distributed tracing, and containerized **Docker / Kubernetes** deployment.

---

## 2. End-to-End System Architecture

```text
+-----------------------------------------------------------------------------------+
|                        CLIENT LAYER (Web & Mobile Responsive)                     |
|   React 19 + TypeScript + Tailwind CSS (SSE Stream Parser, Citation Drawer, HITL)  |
+-----------------------------------------+-----------------------------------------+
                                          | HTTPS / SSE / OAuth2 Bearer Token
                                          v
+-----------------------------------------------------------------------------------+
|                      API GATEWAY & EDGE LAYER (Node.js / Envoy)                   |
|        Rate Limiting • Token Validation • Request Routing • Audit Logging         |
+--------------------+--------------------------------------------+-----------------+
                     |                                            |
                     v                                            v
+-----------------------------------------+  +--------------------------------------+
|   AI ORCHESTRATION SERVICE (Python)     |  |  CORE DOMAIN MICROSERVICES (Java)    |
|   • FastAPI (Async SSE Streaming)       |  |  • Spring Boot 3 (Transactional APIs)|
|   • LangGraph (State Machine & HITL)    |  |  • Strict RBAC & Idempotency Keys    |
|   • Citation Grounding & Verification   |  |  • Legacy / On-Prem ERP Connectors   |
+--------------------+--------------------+  +-------------------+------------------+
                     |                                           |
                     +---------------------+---------------------+
                                           |
                                           v
+-----------------------------------------------------------------------------------+
|                           PERSISTENCE & MESSAGING LAYER                           |
|  • PostgreSQL + pgvector (Relational State, Checkpoints, Embeddings, Audit Logs)  |
|  • Redis (Session Cache, Rate Limiting, Distributed Locks)                        |
|  • Kafka / RabbitMQ (Async Event Processing & Audit Trail Ingestion)              |
+-----------------------------------------------------------------------------------+
                                           |
                                           v
+-----------------------------------------------------------------------------------+
|                    OBSERVABILITY & INFRASTRUCTURE (K8s / Docker)                  |
|  • OpenTelemetry Collector -> Prometheus (Metrics), Grafana, Jaeger (Traces)      |
|  • LLM Observability (Langfuse) • Helm Charts (Cloud EKS/GKE & On-Prem K3s/OCP)   |
+-----------------------------------------------------------------------------------+
```

---

## 3. Full-Stack Technical Breakdown

### 3.1 Frontend Layer (React + TypeScript)
Designed for desktop browsers and mobile viewports (PWA-ready) to support field and desk workers alike.
* **Typed SSE Stream Consumer:** Uses `fetch` with `ReadableStream` (supporting custom `Authorization` headers, unlike native `EventSource`) to parse structured JSON events in real time:
  * `step_update`: Renders an expandable timeline of agent actions (e.g., *"Querying Policy DB..."*, *"Validating Inventory..."*).
  * `citation_added`: Registers source metadata (`id`, `title`, `source_type`, `snippet`, `url`) into local state.
  * `token`: Appends markdown text smoothly while converting inline markers like `[1]` into interactive citation pills.
  * `approval_required`: Renders an inline action card showing exact API parameters and `[Approve]` / `[Reject]` controls.
* **Citation Inspector Drawer:** Clicking any `[1]` badge opens a side drawer (or bottom sheet on mobile) displaying the exact source excerpt, document timestamp, and confidence score.

### 3.2 API Gateway & Edge Layer (Node.js)
* **Backend-for-Frontend (BFF):** Built with **Node.js (Fastify/Express)** to handle session management, CORS, request sanitization, and response compression.
* **Resilience Patterns:** Implements token-bucket rate limiting (via Redis), circuit breakers for downstream LLM providers, and automatic retry with exponential backoff.

### 3.3 AI Agent Orchestrator (Python)
* **Framework:** **FastAPI** + **LangGraph** (or **PydanticAI**).
* **State Machine Design:**
  1. `Planner Node`: Analyzes user intent and conversation state to determine required tools.
  2. `Retrieval & Read Node`: Executes read-only tools (Vector Search, SQL read views, Java GET endpoints) in parallel.
  3. `Citation Synthesizer Node`: Generates the response while enforcing strict grounding—every factual claim must reference a retrieved `source_id`.
  4. `Policy & Guardrail Node`: Inspects proposed write actions against risk rules.
  5. `Human Interrupt Node`: Persists graph state to PostgreSQL (`AsyncPostgresSaver`) and suspends execution until the user submits an approval decision via API.
  6. `Action Executor Node`: Calls mutating downstream APIs upon approval and streams final confirmation.

### 3.4 Enterprise Domain Services (Java Spring Boot)
* **Why Java Here:** Enterprise core systems (billing, inventory, HR, CRM) require strong typing, mature transaction management (`@Transactional`), and native integration with legacy on-premises databases or SOAP/REST middleware.
* **Tool Contract Exposure:** Exposes clean OpenAPI 3.1 specifications that the Python orchestrator dynamically ingests as callable agent tools.
* **Idempotency Enforcement:** Every mutating endpoint requires an `X-Idempotency-Key` header (generated per agent workflow step) to prevent duplicate execution on network retries.

### 3.5 Database & Storage Layer
* **PostgreSQL 16 + `pgvector`:**
  * Stores structured application data, user profiles, and immutable audit logs.
  * Stores LangGraph workflow checkpoints so paused workflows survive server restarts.
  * Stores chunked document embeddings (`HNSW` index) alongside metadata filters for hybrid semantic + keyword search.
* **Redis:** Handles low-latency session caching, distributed locks during workflow resumption, and rate-limiting counters.

---

## 4. Security & Governance Architecture

| Security Pillar | Implementation Strategy |
| :--- | :--- |
| **Identity & Access (OBO)** | Users authenticate via OIDC (Keycloak / Auth0 / Entra ID). The user's scoped JWT is forwarded from React -> Node.js -> Python -> Java, ensuring the agent **never** exceeds the user's RBAC permissions. |
| **Prompt Injection Defense** | External data retrieved from documents or APIs is wrapped in strict XML delimiters (`<untrusted_context>...</untrusted_context>`) with system instructions separating data from executable commands. |
| **Human-in-the-Loop (HITL)** | Tools are tagged as `READ` (auto-approved) or `WRITE` (requires human sign-off). High-impact actions require explicit cryptographic approval tokens tied to the paused workflow ID. |
| **Secrets Management** | Zero secrets in code or `.env` files in production. Uses **HashiCorp Vault** or Kubernetes External Secrets Operator for dynamic database credentials and LLM API keys. |
| **Immutable Audit Trail** | Every prompt, retrieved chunk ID, tool payload, user approval decision, and API response is logged to an append-only audit table with trace IDs. |

---

## 5. Baked-In Observability & Reliability

Observability is treated as a first-class feature rather than an afterthought:

1. **End-to-End Distributed Tracing (OpenTelemetry):**
   * A single `traceparent` ID originates in the React client, passes through Node.js and Python, and terminates in Java database queries.
   * Visualized in **Jaeger** or **Grafana Tempo** to pinpoint bottlenecks across network hops.
2. **LLM & Agent Telemetry (Langfuse / OpenLLMetry):**
   * Tracks token consumption, cost per workflow, latency per agent node, retrieval relevance scores, and citation grounding accuracy.
3. **Golden Signals & Health Probes (Prometheus + Grafana):**
   * Exposes `/health/live` and `/health/ready` endpoints across all containers.
   * Alerts on error rates, p95 stream first-token latency, and paused workflow queue depth.

---

## 6. Deployment: Cloud, Mobile & On-Premises Portability

To ensure seamless deployment across AWS/GCP/Azure as well as air-gapped on-premises data centers:

* **Containerization (Docker):** Multi-stage distroless/slim Dockerfiles for React (Nginx static bundle), Node.js, Python, and Java (GraalVM native or Eclipse Temurin JRE).
* **Kubernetes Orchestration (Helm):**
  * Packaged as a single umbrella **Helm Chart** with environment-specific `values-cloud.yaml` and `values-onprem.yaml`.
  * **Horizontal Pod Autoscaling (HPA):** Scales Python worker pods based on active SSE connections and CPU/memory metrics.
* **Model Agnosticism (Cloud vs. On-Prem):**
  * The Python orchestrator communicates with LLMs via an OpenAI-compatible abstraction layer—allowing seamless switching between cloud frontier models and self-hosted on-premises models (**vLLM** / **Ollama**) without changing application code.
* **Mobile Readiness:**
  * Responsive React layout packaged as a **Progressive Web App (PWA)** with offline draft queuing and push notifications when a background workflow requires human approval.

---

## 7. Sequential Build Plan

### Step 0: GitHub Repository & Monorepo Initialization
* **0.1:** Initialize Git, create a comprehensive multi-language `.gitignore` (Python, Node, Java, Docker, `.env`), add `README.md` and this blueprint, and push the initial commit to GitHub.
* **0.2:** Create clean empty directory placeholders (`/frontend`, `/gateway-node`, `/agent-python`, `/core-java`, `/deploy`) and commit the folder structure.

### Step 1: Local Infrastructure & Databases (`docker-compose`)
* **1.1:** Create `deploy/docker-compose.yml` for **PostgreSQL 16 + `pgvector`** and **Redis**, with initialization SQL scripts for schemas and vector extensions. Verify database connectivity.

### Step 2: Python AI Streaming Backend (Vertical Slice)
* **2.1:** Initialize the FastAPI project in `/agent-python` with clean dependency management and health check endpoints.
* **2.2:** Implement the typed Server-Sent Events (SSE) streaming endpoint emitting `step_update`, `citation_added`, and `token` events.

### Step 3: React Streaming Frontend & Citation UI
* **3.1:** Scaffold the React + TypeScript + Tailwind CSS app in `/frontend` (mobile-responsive layout).
* **3.2:** Build the custom `fetch` + `ReadableStream` SSE client hook to render live step indicators, streaming markdown text, and clickable `[1]` citation pills opening a Citation Inspector Drawer.

### Step 4: Real LangGraph Agent & Cited RAG Pipeline
* **4.1:** Build the document ingestion script to chunk sample enterprise policies and store embeddings in `pgvector`.
* **4.2:** Replace mock responses in `/agent-python` with a real **LangGraph** state machine that searches `pgvector` and enforces inline citations (`[1]`, `[2]`).

### Step 5: Java Spring Boot Core Domain Microservice
* **5.1:** Scaffold a **Java Spring Boot 3** service in `/core-java` representing an enterprise system (e.g., Order/Ticket Management) backed by PostgreSQL.
* **5.2:** Implement `READ` endpoints and protected `WRITE` endpoints enforcing `X-Idempotency-Key` headers.

### Step 6: Human-in-the-Loop (HITL) Workflow & Node.js Gateway
* **6.1:** Connect `/agent-python` to `/core-java` tools, adding LangGraph PostgreSQL checkpointing (`AsyncPostgresSaver`) and pausing before any `WRITE` API call to request user approval in React.
* **6.2:** Add the **Node.js** API Gateway (`/gateway-node`) with Redis rate limiting, CORS, and JWT auth forwarding (Keycloak / OIDC).

### Step 7: Observability, Dockerfiles & Kubernetes (Helm)
* **7.1:** Add OpenTelemetry tracing across React, Node.js, Python, and Java + Prometheus/Grafana dashboards in `docker-compose`.
* **7.2:** Write production multi-stage Dockerfiles for all services and create the Kubernetes **Helm** chart (`values-cloud.yaml` and `values-onprem.yaml`).
