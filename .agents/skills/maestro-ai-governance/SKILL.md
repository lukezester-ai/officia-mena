---
name: maestro-ai-governance
description: >-
  Enforces Maestro AI orchestration, human-in-the-loop approval governance,
  least-privilege tool routing, privacy-safe telemetry, opt-in memory, and
  ACL-filtered hybrid RAG in Officia MENA. Use this skill when editing files
  under src/lib/ai/, src/lib/knowledge/, src/app/api/chat/, or the AI Maestro
  dashboard.
---

# Maestro AI Governance & Enterprise Knowledge Engine

Maestro is Officia MENA's governed AI copilot built on Vercel AI SDK v7 (`ai`, `@ai-sdk/anthropic`, `@ai-sdk/google`) with dual-provider AI Gateway fallback (`AI_GATEWAY_PRIMARY_MODEL` / `AI_GATEWAY_FALLBACK_MODEL`).

## Key Modules

- `src/lib/ai/orchestrator.ts` — Multilingual routing (EN/BG/AR) to 6 specialists & `filterTools`
- `src/lib/ai/actions.ts` & `src/lib/ai/governance.ts` — Proposal creation, Zod validation, atomic approval & deterministic execution
- `src/lib/ai/tools.ts`, `memory.ts`, `monitoring.ts`, `model-router.ts`, `gateway-policy.ts`, `evaluation.ts`
- `src/lib/knowledge/ingestion.ts` & `retrieval.ts` — PDF chunking, `text-embedding-004` (`vector(768)`), hybrid RRF retrieval

## Governance & Safety Invariants

1. **Human-in-the-Loop Write Boundary (No Direct Mutations)**:
   - Maestro NEVER executes financial writes, external emails, or ZATCA submissions directly from a tool call.
   - Allowed proposal types (`actionTypeSchema` in `src/lib/ai/actions.ts`): `draft_invoice`, `draft_expense`, `draft_purchase_order`, `send_email`, `submit_zatca`.
   - **Never add a payment-initiation or bank-transfer tool to Maestro.**
   - Every proposal must pass `validateActionPayload(actionType, payload)` (Zod), compute a tenant-scoped SHA-256 `idempotencyKey` (5-minute time bucket), log `AI_PROPOSE` to `auditLogs`, and execute atomically via `approveAndExecuteMaestroProposal` (checking `status = 'pending'` AND `executionStatus = 'not_started'`).
2. **Specialist Least-Privilege Routing**:
   - The 6 specialists (`finance`, `tax`, `hr`, `inventory`, `collections`, `executive`) must only receive their allowlisted tools via `filterTools(tools, route.toolNames)`.
   - Preserve multilingual keyword routing (English, Bulgarian, Arabic) when adding domain triggers in `orchestrator.ts`.
   - Tax/ZATCA outputs must cite retrieved passages, state jurisdiction, and disclaim non-binding legal status. HR outputs must minimize PII.
3. **Opt-In Memory & Privacy-Safe Telemetry**:
   - Memory writes occur ONLY via explicit user request (`rememberExplicitPreference` / `forgetExplicitMemory`).
   - Company-wide memory changes require `'admin'` or `'manager'` role.
   - Telemetry (AI Control Center runs, `knowledgeRetrievalEvents`) stores hashes (`queryHash` SHA-256), token counts, latency, routing, and citation metrics — **never store raw chat prompts or raw user queries**.
4. **Enterprise Knowledge Engine (Hybrid RAG + ACL)**:
   - Ingest PDFs by SHA-256 checksum with filename versioning and page-preserving overlapping chunks (`chunkKnowledgePages`, default `1400` chars / `180` overlap).
   - Retrieval (`retrieveKnowledge`) MUST enforce:
     - Tenant scoping (`user_document` strictly `tenantId = input.tenantId`; `zatca_regulation` allows shared `tenantId IS NULL` or tenant-specific).
     - Lifecycle dates (`status = 'active'`, `effectiveAt <= now`, `expiresAt > now`).
     - Role ACL (`canRead`: if `visibility === 'restricted'`, user's role must be in `allowedRoles`) **before** Reciprocal Rank Fusion (`k = 60`) and before results reach Maestro.

## Verification

```bash
npx vitest run tests/maestro-actions.test.ts tests/maestro-monitoring.test.ts tests/maestro-orchestrator.test.ts tests/maestro-reliability.test.ts tests/knowledge-engine.test.ts src/lib/ai/gateway-policy.test.ts
npm run typecheck
```
