---
name: zatca-phase2-compliance
description: >-
  Guides implementation, auditing, and hardening of Saudi Arabia ZATCA Phase 2
  e-invoicing (UBL 2.1 XML, XAdES, ECDSA secp256k1 cryptographic stamping, PIH
  chaining, TLV Base64 QR codes, clearance/reporting API) as well as KSA Zakat
  and GCC VAT rules in Officia MENA. Use this skill when modifying invoices,
  ZATCA utilities, tax dashboards, or Zakat calculators.
---

# ZATCA Phase 2, KSA Zakat & GCC VAT Compliance

Officia MENA targets KSA and UAE businesses. ZATCA Phase 2 is currently transitioning from MVP/sandbox scaffolding to production compliance.

## Key Modules

- `src/lib/accounting/zatca/xml.ts` — UBL 2.1 XML generation (`generateUblXml`)
- `src/lib/accounting/zatca/crypto.ts` — SHA-256 invoice hash, ECDSA `secp256k1` stamp, PIH chain
- `src/lib/accounting/zatca-qr.ts` — TLV Base64 QR generator & readiness check
- `src/lib/billing/generate-zatca-invoice.ts`, `src/lib/zatca.ts`, `src/lib/utils/zatca.ts`
- `src/lib/accounting/zakat.ts` — Zakat Base (2.5% over Hijri year, Nisab threshold)
- `src/lib/integrations/connectors.ts` — ZATCA Fatoora API connector (`ZATCA_API_URL`, `ZATCA_CSID`, `ZATCA_CSID_SECRET`, `ZATCA_TENANT_ID`, `ZATCA_ENV`)

## ZATCA Phase 2 Hardening Requirements

1. **XML Safety & Canonicalization (`xml.ts`)**:
   - Never interpolate raw invoice strings into XML templates without XML entity escaping (prevents XML injection / malformed UBL).
   - Migrate template string assembly to a proper XML builder + Canonical XML 1.1 (`c14n`) before computing the invoice hash.
   - Populate all mandatory UBL 2.1 fields: `ProfileID` (`reporting:1.0`), `InvoiceTypeCode` (`388` standard, `381` credit note, `383` debit note, subtype `0100000` B2B standard vs `0200000` B2C simplified), `ICV` (Invoice Counter Value), `PIH`, supplier/buyer VAT TRN (15 digits starting and ending with `3` for KSA), line-level VAT categories (`S`, `Z`, `E`, `O`), and `ext:UBLExtensions` XAdES signature block.
2. **Cryptographic Stamping & PIH Chain (`crypto.ts`)**:
   - Strip `UBLExtensions`, `cac:Signature`, and `QR` `AdditionalDocumentReference` before canonicalizing and SHA-256 hashing.
   - Sign the invoice hash with ECDSA over `secp256k1` using the tenant's CSID private key; never log or expose private keys or `ZATCA_CSID_SECRET`.
   - Verify the initial PIH constant for the first invoice in a chain matches ZATCA's exact specification: Base64 of the hex SHA-256 of `'0'` (`NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ==`) — audit and fix any truncated placeholder values before production clearance.
   - Enforce strict per-tenant sequential ordering (`ICV` + `PIH`) inside a DB transaction so concurrent invoices cannot fork the hash chain.
3. **TLV QR Code (`zatca-qr.ts`)**:
   - Phase 1 tags (`1`–`5`): Seller Name, VAT Number, ISO 8601 Timestamp, Invoice Total (incl. VAT), VAT Total.
   - Phase 2 requires adding tags `6` (XML Invoice Hash), `7` (ECDSA Signature), `8` (ECDSA Public Key), and for simplified invoices tag `9` (CSID Certificate Signature).
   - Guard TLV length encoding: single-byte length fails if a UTF-8 field exceeds 255 bytes; validate byte lengths before constructing buffers.
4. **Clearance vs Reporting Modes & Governance**:
   - B2B standard tax invoices require **clearance** before delivery; B2C simplified invoices require **reporting** within 24 hours.
   - Verify `ZATCA_TENANT_ID` matches the active tenant before using environment CSID credentials, and default `ZATCA_ENV` safely to `sandbox`.
   - AI-proposed ZATCA submissions (`submit_zatca`) MUST go through the Maestro human-in-the-loop approval workflow (`src/lib/ai/actions.ts`).
5. **Zakat & VAT Rules (`zakat.ts`)**:
   - KSA standard VAT rate is `15%`, UAE is `5%`; never hardcode a single rate across jurisdictions without tenant country/tax settings.
   - Zakat calculator (`2.5%`, Hijri 354-day year, Nisab ≈ 85g gold) must clearly label estimates as informational, not a binding ZATCA tax filing, and make Nisab configurable rather than relying on a stale hardcoded SAR constant.

## Verification

```bash
npm run typecheck
npm run test
```

Check `src/app/api/admin/seed-zatca/route.ts` and ZATCA connector paths to confirm sandbox isolation and tenant scoping whenever modifying ZATCA logic.
