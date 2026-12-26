---
name: mena-hr-inventory-compliance
description: >-
  Guides GCC/KSA HR compliance (Saudi Labor Law EOSB, WPS SIF payroll export,
  Iqama/visa expiry monitoring) and MENA inventory compliance (Halal Hijri/Gregorian
  certification checks, controlled petroleum volumetric conversion, fertilizer MOI
  security clearance) in Officia MENA. Use this skill when working on src/lib/hr/,
  src/lib/inventory/, HR/payroll pages, or inventory/POS/scanner flows.
---

# MENA HR & Inventory Compliance

Officia MENA encodes strict GCC/KSA regulatory checks for workforce payroll and regulated inventory goods.

## Key Modules

- `src/lib/hr/eosb-calc.ts` — Saudi Labor Law End-of-Service Benefits (`calculateEOSB`)
- `src/lib/hr/wps-generator.ts` — GCC/KSA Wage Protection System SIF CSV (`generateSifCsv`)
- `src/app/dashboard/hr/**`, `src/app/api/hr/employees/route.ts`
- `src/lib/inventory/halal-checker.ts` — Halal certificate & Umm al-Qura Hijri expiry blocker (`checkHalalComplianceForSale`)
- `src/lib/inventory/controlled-goods.ts` — Petroleum 15°C volumetric conversion (`convertToStandardVolume15C`) & fertilizer MOI clearance (`checkFertilizerSecurity`)
- `src/components/inventory/BarcodeScanner.tsx`, `src/app/dashboard/inventory/**`

## HR Compliance Rules

1. **EOSB (`eosb-calc.ts`)**:
   - Saudi Labor Law Article 84 baseline: `0.5` month wage per year for the first 5 years, `1.0` month wage per year thereafter (pro-rated for partial years, `0` when `yearsOfService <= 0`).
   - When expanding EOSB for resignation scenarios (Article 85), explicitly differentiate termination vs resignation tiers (`<2 yrs = 0`, `2–5 yrs = 1/3`, `5–10 yrs = 2/3`, `>=10 yrs = full`) and clarify wage base (last actual wage including fixed allowances vs basic-only).
2. **WPS SIF Payroll Export (`wps-generator.ts`)**:
   - Output `H` (header: establishment ID, `YYYYMM` period, `YYYYMMDD` creation date, `HHMM` time, record count, total net amount) followed by `D` detail rows (National ID / Iqama, IBAN, basic, housing, other allowances, deductions, net salary, payment method).
   - **Hardening checks**: Reject or flag missing/invalid Saudi IBANs (`SA` + 22 chars) or missing Iqama/National IDs instead of silently emitting `'UNKNOWN'` in production bank exports; sanitize CSV fields against formula injection (`=`, `+`, `-`, `@`); use integer cents to prevent header/detail sum rounding mismatches.
3. **PII & Document Deadlines**:
   - Guard HR endpoints and payroll actions with `requireTenant()` + `requireRole('admin', 'manager', 'finance')`.
   - Keep Iqama/visa/passport expiry monitoring aligned with Maestro's `getExpiringEmployeeDocuments` tool and minimize PII returned to AI prompts.

## Inventory Compliance Rules

1. **Halal Sale Blocking (`halal-checker.ts`)**:
   - If `isHalalCertified` is `true`, check BOTH Gregorian `halalExpiryDate` AND `expiryDateHijri` (`YYYY-MM-DD` compared against `Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'Asia/Riyadh' })`).
   - Any expired or malformed Hijri date MUST return `{ isValid: false, severity: 'BLOCK' }` and prevent POS/invoice sale completion.
2. **Controlled & Hazardous Goods (`controlled-goods.ts`)**:
   - **Petroleum**: `convertToStandardVolume15C` requires finite non-negative `observedVolume`, finite `observedTempC` and `apiGravity`, and a verified ASTM/API Table 54B `volumeCorrectionFactor` strictly in `(0, 2]`. Never invent or approximate VCF silently.
   - **Controlled Fertilizers** (e.g., Ammonium Nitrate): When `isFertilizer` is `true`, sale MUST fail closed (`isValid: false`) if `securityClearanceExpiry` (MOI clearance) is missing or expired.
3. **Barcode / Receipt OCR Scanners**:
   - `Permissions-Policy` in `next.config.ts` allows `camera=(self)` specifically for `html5-qrcode`. Validate scanned SKUs/OCR outputs with Zod before mutating stock levels.

## Verification

```bash
npx vitest run src/lib/inventory/controlled-goods.test.ts tests/utils.test.ts
npm run typecheck
```
