# Zero-Trust API Execution & Idempotency Standard

Effective Date: 2026-10-28
Policy ID: SEC-204

## Section 1: Identity Propagation (On-Behalf-Of)
Users authenticate via OIDC (Keycloak, Auth0, or Microsoft Entra ID). The user's scoped JWT bearer token is forwarded from the React client through the Node.js API Gateway and Python AI Orchestrator to Java core domain microservices. Agents must never execute downstream APIs using elevated static service credentials that exceed the caller's RBAC permissions.

## Section 2: Read vs. Write Tool Governance
All agent tools are strictly classified as `READ` or `WRITE`:
- `READ` tools (policy search, order lookup, inventory check) execute automatically.
- `WRITE` tools (issuing refunds, dispatching shipments, modifying orders) must suspend execution at a persisted PostgreSQL checkpoint and await explicit human approval.

## Section 3: Idempotency & Prompt Injection Defense
Every mutating HTTP request (`POST`, `PUT`, `PATCH`, `DELETE`) sent to enterprise domain services must include a deterministic `X-Idempotency-Key` header derived from the workflow ID and step index to prevent duplicate mutations on retries. External retrieved documents and API payloads must be wrapped in `<untrusted_context>` delimiters so untrusted data cannot override system instructions.
