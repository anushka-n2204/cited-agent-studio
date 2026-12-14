# Cited Agent Studio

> **A full-stack, verifiable AI agent platform that streams source-cited answers and automates multi-step workflows through secure, human-approved API calls.**

[![Python](https://img.shields.io/badge/Python-3.11+-blue.svg)](#)
[![React](https://img.shields.io/badge/React-18+-61DAFB.svg)](#)
[![FastAPI](https://img.shields.io/badge/FastAPI-Streaming_SSE-009688.svg)](#)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-Cloud_%26_On--Prem-326CE5.svg)](#)

## Overview

**Cited Agent Studio** bridges the gap between conversational AI and reliable enterprise automation. Built across a polyglot stack (**React**, **Python/FastAPI**, **Java/Node.js**), it ensures every AI-generated claim is grounded in verifiable citations while gating state-mutating API actions behind user-scoped OAuth permissions and explicit human approval.

### Core Capabilities
* **Multi-Step Agent Orchestration:** Stateful reasoning loops in Python that plan, query internal services, recover from tool errors, and synthesize results.
* **Real-Time Typed SSE Streaming:** Live React UI updates displaying agent execution steps, clickable inline citations (`[1]`, `[2]`), and token-by-token responses.
* **Zero-Trust API Execution:** Propagates user identity tokens (OAuth/OIDC) for downstream RBAC enforcement and pauses write actions for Human-in-the-Loop (HITL) confirmation.
* **Full-Stack Observability:** End-to-end OpenTelemetry tracing across frontend interactions, LLM reasoning steps, tool latency, and database queries.
* **Portable Deployment:** Containerized with Docker and packaged via Helm for cloud, hybrid, or air-gapped on-premises Kubernetes clusters.

## Architecture & Build Plan

See [BLUEPRINT.md](./BLUEPRINT.md) for the full system architecture, security model, observability design, and sequential build plan.

