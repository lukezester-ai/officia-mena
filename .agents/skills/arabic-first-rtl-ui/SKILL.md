---
name: arabic-first-rtl-ui
description: >-
  Guides Arabic-first, right-to-left React UI work in Officia MENA: Next.js 15
  App Router pages, Tailwind CSS v4 tokens and dark theme, bidi isolation for
  numbers/IBANs/emails, Arabic copy, server-action forms, icons and data
  visualisation. Use this skill when creating or editing pages, layouts or
  components under src/app/ or src/components/, styling with globals.css, or
  touching Arabic user-facing text and error states.
---

# Arabic-First RTL UI

Officia MENA ships Arabic as the default and only fully authored interface. The root layout in `src/app/layout.tsx` renders `<html lang="ar" dir="rtl" className="dark">`, metadata and Open Graph are Arabic with `locale: "ar_SA"`, and page wrappers repeat `dir="rtl"`. Treat English as the exception, not the baseline.

## Key Modules

- `src/app/layout.tsx` — root `lang="ar" dir="rtl"`, dark class, Arabic metadata
- `src/app/globals.css` — Tailwind CSS v4 entry (`@import "tailwindcss"`), `@custom-variant dark (&:is(.dark *))`, HSL semantic tokens (`--color-background`, `--color-primary`, ...), gold scale (`--color-gold-500` etc.)
- `src/app/dashboard/layout.tsx` — client shell with Arabic `NAV_ITEMS` and `lucide-react` icons
- `src/components/layout/{Sidebar,Header}.tsx`, `src/components/marketing/*` — shared chrome and landing sections (Framer Motion in `Hero`, `Pricing`, `TrustBadges`)
- `src/lib/utils.ts` — `cn()` (`clsx` + `tailwind-merge`)
- `src/app/global-error.tsx`, `src/app/dashboard/error.tsx` — Arabic error fallbacks
- Print view: `src/app/dashboard/invoices/[id]/print/page.tsx`

## Rules

1. **Direction and language**:
   - Keep `lang="ar" dir="rtl"` on `<html>`; new top-level pages or portals must not switch it to `en`/`ltr`. A page-level `dir="rtl"` on a wrapper is acceptable only as the existing pages do, never as a substitute for the root.
   - All user-facing copy — headings, buttons, table headers, empty states, validation and error messages, toasts, `aria-label`/`title` — is written in Modern Standard Arabic. Error strings returned from server actions are Arabic where the action already does so (e.g. `الفاتورة غير موجودة`); success payloads stay `{ success, error }` and are translated in the component.
   - Do not add mixed-language labels such as `AI توقعات النقد` unless the existing nav already uses that exact term; match the surrounding vocabulary.
2. **Bidi isolation for technical strings**:
   - Prices, totals, invoice numbers, TRNs, CRNs, IBANs, emails, dates, codes, URLs and keyboard input for them must be rendered with `dir="ltr"` (or wrapped in `<bdi>`/`<span dir="ltr">`) so Arabic punctuation and RTL ordering do not scramble them. Follow the pattern in `src/app/dashboard/accounting/zakat/page.tsx` (`<span dir="ltr">{zakatDue.toLocaleString()}</span>`) and the `dir="ltr"` email input in `src/app/contact/page.tsx`.
   - Keep `type="email"`, `type="tel"`, `inputMode` and `autoComplete` on technical inputs; placeholders for those inputs may be Latin (e.g. `name@company.com`).
3. **Tailwind v4 and the dark-only theme**:
   - Use the semantic tokens from `globals.css` (`bg-background`, `text-foreground`, `border-border`, `bg-card`, `text-muted-foreground`, `text-destructive`, ...) or the existing zinc/amber/gold palette; do not introduce raw hex colours when a token exists. The app is always dark (`className="dark"`), so text must not assume a white background.
   - Prefer logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`) over `ml-*`/`mr-*`/`pl-*`/`pr-*` for spacing and alignment, and `rtl:` variants only when a property has no logical form (e.g. transforms, icon flips). Directional icons (`ArrowLeft`, `ChevronRight`) must be flipped or swapped for RTL.
   - Merge conditional classes with `cn()` from `@/lib/utils`; do not concatenate class strings manually.
4. **Server actions, forms and state**:
   - Mutations are `'use server'` actions resolved with `requireTenant()` / `requireRole(...)` (see `tenant-rls-security`). Client components (`'use client'`) call them with plain typed arguments and read `{ success, error }` — no `fetch` to internal API routes for dashboard CRUD.
   - Validate and normalize input on the server with Zod even if the form has `required`/`min`/`max`; show the Arabic error returned by the action in an `aria-live="polite"` region and move focus to the error summary. Disable submit buttons while a transition is pending.
   - Tables, lists and KPI cards must handle the empty and error states with Arabic copy; never render a raw `Error.message` or stack trace. Include `scope="col"` on header cells.
5. **Icons, motion, charts**:
   - Icons come from `lucide-react`; keep them `aria-hidden="true"` when adjacent text already labels the control, and give icon-only buttons an Arabic `aria-label`.
   - Framer Motion is reserved for marketing components; dashboard interactivity uses plain React state and Tailwind transitions. Respect `prefers-reduced-motion` for any new animation.
   - Recharts labels, tooltips, axes and legends are Arabic and formatted with `toLocaleString`; chart containers need a fixed height and `dir="ltr"` on the chart wrapper so numeric axes read correctly while surrounding text stays RTL.
   - Barcode/QR camera flows (`html5-qrcode`, `qrcode.react`) render inside an LTR container with Arabic instructions outside it.
6. **Accessibility and layout**:
   - Maintain visible focus styles (`focus-visible:ring`), colour contrast on dark surfaces, labelled form controls (`<label htmlFor>`), and keyboard reachability for modals/menus.
   - Mobile layouts use the existing responsive Tailwind breakpoints; the dashboard is a client shell with a collapsible sidebar — do not duplicate navigation items outside `NAV_ITEMS`.

## Verification

```bash
npx tsc --noEmit
npx eslint src/app src/components
npm run build
npx playwright test e2e/public-smoke.spec.ts --project=public-chromium
```

Visually check any changed screen in an RTL browser session: mixed Arabic/Latin rows keep numbers and identifiers intact, no horizontal scrollbar appears at 375px width, and error states render Arabic text from a forced server-action failure.
