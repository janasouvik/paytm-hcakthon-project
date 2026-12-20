# UI/UX Design System — VyaparIQ

**Version:** 1.0.0  
**Companion Documents:** `prd.md`, `trd.md`, `architecture.md`

---

## 1. Design Philosophy

VyaparIQ is engineered to look and feel like an institutional-grade Indian fintech SaaS platform—inspired by **Stripe Dashboard**, **Linear**, **Ramp**, and **Mercury**.

- **Clarity Over Decoration:** Financial operators need immediate legibility of INR values, basis-point changes, and failure causes without visual noise.
- **Trust & Honesty:** Every synthetic dataset, prototype MDR assumption, and simulated workflow action is visibly marked with understated informational badges.
- **Strict Anti-AI-Slop Rules:**
  - Zero purple/neon AI gradients.
  - Zero glassmorphism overlays or floating decorative blobs.
  - Zero emojis used as UI icons (use `lucide-react` strokes consistently).
  - Compact, high-density cards, crisp `1px` borders, subtle shadows, and tabular numerals (`tabular-nums`) for all financial data.

---

## 2. Color Palette (Exact HEX Tokens)

| Token Name | HEX | Usage |
|---|---|---|
| `--color-navy-900` | `#102A43` | Primary brand navy, active sidebar header, key action buttons |
| `--color-navy-800` | `#1B3B5A` | Hover state for primary navy buttons |
| `--color-paytm-blue` | `#00BAF2` | Accent highlights, active chart series, focus rings, brand mark |
| `--color-paytm-blue-soft` | `#E6F8FE` | Subtle info badge / active nav pill tint |
| `--color-text-primary` | `#172B4D` | Primary headings, KPI numbers, table primary cells |
| `--color-text-secondary` | `#62748A` | Labels, timestamps, table secondary metadata |
| `--color-text-muted` | `#8898AA` | Placeholders, disabled controls, subtle footnotes |
| `--color-bg-canvas` | `#F5F7FA` | Main application background canvas |
| `--color-bg-surface` | `#FFFFFF` | Cards, panels, tables, modals, sidebar |
| `--color-bg-subtle` | `#F8FAFC` | Table header rows, code/query blocks, secondary containers |
| `--color-border` | `#E5EAF0` | Default `1px` card, divider, and input borders |
| `--color-success` | `#16845B` | Healthy acceptance rates, positive net deltas |
| `--color-success-soft` | `#E8F5EF` | Success status pill background |
| `--color-warning` | `#D99024` | Elevated MDR drag, medium severity alerts, simulated badges |
| `--color-warning-soft` | `#FEF6E7` | Warning pill background |
| `--color-error` | `#D94B4B` | Failed transactions, critical leakage alerts |
| `--color-error-soft` | `#FDECEC` | Error pill background |

---

## 3. Typography & Hierarchy

- **Primary Font:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
- **Monospace / IDs:** `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace` (used for Transaction IDs, CSV headers)
- **Numeric Rule:** Apply `font-variant-numeric: tabular-nums` (`tabular-nums`) across all KPI figures, currency columns, and percentages so columns align vertically.

| Element | Size / Line Height | Weight | Color |
|---|---|---|---|
| Page Title (`h1`) | `24px / 32px` | `600` (SemiBold) | `#172B4D` |
| Section Heading (`h2`) | `16px / 24px` | `600` (SemiBold) | `#172B4D` |
| Card Title (`h3`) | `14px / 20px` | `600` (SemiBold) | `#172B4D` |
| KPI Hero Figure | `28px / 34px` | `700` (Bold) | `#172B4D` |
| Body / Table Cell | `14px / 20px` | `400` / `500` | `#172B4D` |
| Caption / Micro Label | `12px / 16px` | `500` | `#62748A` |

---

## 4. Spacing, Layout & Grid System

- **Base Spacing Scale:** `4px` (`4, 8, 12, 16, 20, 24, 32, 40, 48px`).
- **App Shell:**
  - **Left Sidebar:** Fixed `248px` width on desktop (`lg+`), collapsible slide-over drawer on tablet/mobile. Grouped cleanly into *Overview*, *Intelligence*, *Actions & Growth*, and *Data & Settings*.
  - **Top Header Bar:** `60px` height (`#FFFFFF`, `1px solid #E5EAF0` bottom border) housing page title breadcrumb, global **Date Range Filter**, **Demo Mode** indicator badge, and merchant profile quick menu.
  - **Main Content Area:** Max width `1400px`, `24px` outer padding, `16px–20px` grid gutters.
- **Grid Breakpoints:**
  - KPI Row: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4` (`16px` gap).
  - Analytics Split: 12-column grid (`8 cols` primary chart + `4 cols` summary/breakdown).

---

## 5. Component Specifications

- **Buttons:**
  - *Primary:* `#102A43` background, `#FFFFFF` text, `8px` radius, `38px` height, subtle `hover:#1B3B5A`.
  - *Accent / CTA:* `#00BAF2` background, `#FFFFFF` / `#102A43` high-contrast text (use `#0077A8` or `#102A43` text/bg combinations meeting WCAG AA contrast!). Specifically, for white text on blue, use `#0086B3` or `#102A43` button with `#00BAF2` accent border/icon, reserving `#00BAF2` for focus rings, icons, and dark-text badges (`#064E6B` text on `#E6F8FE` or `#00BAF2` icon fills).
  - *Secondary:* `#FFFFFF` background, `1px solid #E5EAF0`, `#172B4D` text.
  - *Danger:* `#D94B4B` text/border or solid `#D94B4B` for destructive confirmation.
- **Cards:** `#FFFFFF` surface, `1px solid #E5EAF0`, `10px` border radius, `20px` internal padding, `0 1px 2px rgba(16, 42, 67, 0.04)` shadow.
- **Tables:** Sticky `#F8FAFC` header (`12px` uppercase `#62748A`), `48px` row height, `1px solid #E5EAF0` row dividers, right-aligned numeric columns (`tabular-nums`), subtle row hover `#F8FAFC`.
- **Charts (Recharts):** Clean horizontal dashed gridlines (`#E5EAF0`), no heavy axis borders, consistent palette (`#102A43` Primary, `#00BAF2` UPI/QR, `#16845B` Success, `#D99024` Wallet/Warning, `#D94B4B` Failures, `#62748A` Baseline), interactive white tooltip with `1px solid #E5EAF0`.
- **Modals & Drawers:** Accessible native-pattern / focus-trapped overlays with ESC & backdrop close, clear title, body, and explicit primary/cancel footer.
- **States:**
  - *Loading:* Neutral `#E5EAF0`/`#F1F5F9` pulse skeleton blocks matching final card/table geometry.
  - *Empty:* Centered `40px` icon in muted circle, concise headline, explanatory line, single CTA button.
  - *Error:* Subtle `#FDECEC` banner with `#D94B4B` border, clear message, and "Retry" button.
- **Responsive & Accessibility:** Keyboard focus rings (`2px solid #00BAF2`, `2px` offset), semantic landmarks (`<nav>`, `<main>`, `<header>`), ARIA labels on icon buttons and charts, responsive horizontal scroll wrappers around wide financial tables.

---

## 6. Page-by-Page Design Guidelines

1. **Landing (`/`):** High-trust fintech header, crisp two-column hero with live-style interactive KPI preview card, 6-step closed-loop diagram strip, module breakdown, "Explore Demo (Aarav Electronics)" CTA.
2. **Login & Register (`/login/*`, `/register/*`):** Centered VyaparIQ-branded auth layout on `#F5F7FA` rendering Clerk `<SignIn />` and `<SignUp />` components, paired with one-click synthetic demo data loading inside the workspace.
3. **Dashboard (`/dashboard`):** 4 primary KPI cards + 4 secondary health indicators, main Revenue & Success Rate dual-axis chart, Channel Mix donut/bar chart, Recent Transactions table.
4. **Payment Intelligence (`/payments`):** Channel summary strip, 6-channel comparison matrix table (Volume, Success %, Failure %, Gross, MDR %, MDR Cost, Refunds, Net Proceeds, Share %), interactive channel trend chart, configurable MDR notice bar.
5. **AI Growth Advisor (`/advisor`):** Two-pane workspace: left conversation history & quick-prompt chips; right grounded Q&A thread rendering inline backend metrics + structured Recommendation Cards with direct **"Send to Action Center"** buttons.
6. **Revenue Leakage (`/leakage`):** Top risk summary cards (At-Risk Attempted Value, High-Severity Rules Triggered, Top Vulnerable Channel) + expandable leakage cards showing **Observed Facts** vs **Suspected Causes** side by side.
7. **What-If Simulator (`/simulator`):** Left control panel (mix sliders summing to 100%, MDR %, target success %, volume, ATV + preset scenarios); right live comparison table & grouped bar chart (Current vs Proposed) with explicit Simulation watermark.
8. **Growth Actions (`/actions`):** Status filter tabs (`All`, `Pending Review`, `Approved`, `Scheduled`, `Executed`), action cards with audit timestamps, Approve / Reject / Schedule / Run Simulation controls.
9. **Merchant Segmentation (`/merchants`):** Segment summary pills, scatter/bar comparison across 6 merchant profiles, Paytm acquisition/retention priority table highlighting where Aarav Electronics sits.
10. **Impact Tracker (`/impact`):** Cumulative impact summary cards + per-action before/after comparison table & visual bar delta chart with data-attribution disclosure.
11. **Transaction History (`/transactions`):** Search + Channel + Status + Date filters, paginated ledger table, click-to-open right-side transaction detail drawer.
12. **Data Upload (`/upload`):** 4-step stepper: Upload CSV -> Map Columns -> Validate & Preview Errors -> Commit & View Summary.
13. **Settings (`/settings`):** Tabbed interface: Business Profile, Channel & MDR Assumptions, AI & Notifications, Data Export & Demo Reset.
