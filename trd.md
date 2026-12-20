# Technical Requirements Document (TRD) — VyaparIQ

**Version:** 1.0.0  
**Companion Documents:** `prd.md`, `architecture.md`, `design.md`

---

## 1. Complete Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend Runtime** | React 18+, TypeScript, Vite | Fast SPA rendering and strict compile-time safety |
| **Styling & UI** | Tailwind CSS, shadcn/ui-style primitives, Lucide React | Tokenized enterprise fintech design system |
| **Routing & State** | React Router v6/v7, TanStack Query, Zustand | URL routing, server-state caching, auth/filter store |
| **Forms & Validation** | React Hook Form, Zod | Client-side schema validation |
| **Charts** | Recharts | Responsive SVG analytical visualizations |
| **Backend Runtime** | Node.js (v20+/v26), Express.js, TypeScript | Modular REST API server |
| **Database** | MongoDB, Mongoose | Document storage with compound analytical indexes |
| **Auth & Security** | Clerk (`@clerk/react`, `@clerk/express`), `helmet`, `cors`, `express-rate-limit`, input sanitization | Verified Clerk JWT sessions, merchant profile sync, API hardening |
| **File Processing** | `multer` (memory storage), `csv-parse` | Secure CSV upload parsing & validation |
| **AI Integration** | Modular LLM Provider Adapter (`gemini`, `sarvam`, `deterministic`) via native `fetch` | Grounded structured JSON recommendations with deterministic fallback |
| **Testing** | Vitest / Node test runner + Supertest | Unit and integration verification |

---

## 2. Project Root & Workspace Layout

The project strictly maintains **two application directories** at the root (`backend/` and `frontend/`) plus the four documentation files (`prd.md`, `trd.md`, `architecture.md`, `design.md`), `README.md`, and `.gitignore`. Separate `package.json` and `tsconfig.json` files live inside `backend/` and `frontend/`.

---

## 3. Frontend Requirements

- **Design Tokens:** Configured via CSS variables and Tailwind theme matching `design.md` (`#102A43` navy, `#00BAF2` Paytm-inspired blue, `#F5F7FA` canvas, `#FFFFFF` cards, `#E5EAF0` borders).
- **Global Filter Store (Zustand):** Persists selected date preset (`today`, `7d`, `30d`, `90d`, `custom`), custom start/end ISO dates, and authenticated merchant state.
- **Data Fetching (TanStack Query):** Query keys incorporate `[resource, merchantId, dateRange]`, ensuring instant synchronization when date filters, MDR settings, CSV uploads, or demo resets occur.
- **Error Boundaries & States:** Every data-driven module renders dedicated skeleton loading states, actionable empty states, and retryable error states.
- **Strict Disclaimer Badges:** Synthetic demo banners, MDR assumption tooltips, and simulation labels are embedded at the component level.

---

## 4. Backend Requirements

- **Layered Architecture:** `routes -> validators (Zod) -> controllers -> services -> models`.
- **Centralized Error Handling:** Typed `AppError` class returning uniform JSON payloads:
  ```json
  {
    "success": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-readable explanation",
      "details": []
    }
  }
  ```
- **API Response Consistency:** Success responses follow:
  ```json
  {
    "success": true,
    "data": {},
    "meta": { "page": 1, "limit": 20, "total": 450 }
  }
  ```
- **Request Logging & Rate Limiting:** Lightweight structured request logger (`method`, `path`, `status`, `durationMs`) and rate limiter (`120 req/min` general API, `25 req/min` AI endpoint).

---

## 5. Database Requirements & Models

1. **User:** `name`, `email` (unique index), `passwordHash`, `role` (`merchant_owner`, `analyst`), `merchantId` (ref `Merchant`), `isDemoUser`, `notificationPrefs`, `resetTokenHash`, `resetTokenExpiresAt`.
2. **Merchant:** `businessName`, `ownerName`, `category`, `city`, `state`, `currency` (`INR`), `tier` (`SMB`, `MID_MARKET`, `ENTERPRISE`), `isDemo`, `aiSettings` (`preferredProvider`, `autoSuggestActions`), `mdrRates` (map of 6 channels), `createdAt`.
3. **PaymentChannelConfig:** `merchantId`, `channel` (`UPI` | `QR` | `DEBIT_CARD` | `CREDIT_CARD` | `WALLET` | `POS`), `displayName`, `assumedMdrPercent`, `settlementDays`, `isEnabled`, `notes`.
4. **Transaction:** `merchantId`, `transactionId` (unique per merchant compound index), `timestamp` (indexed), `channel`, `amount` (INR), `status` (`SUCCESS` | `FAILED` | `REFUNDED`), `failureReason`, `customerRef`, `deviceOrGateway`, `latencyMs`, `refundAmount`, `mdrRateApplied`, `estimatedMdrAmount`, `netAmount`, `isSimulated`, `batchId`.
5. **Recommendation:** `merchantId`, `title`, `problemIdentified`, `supportingEvidence` (array of metric citations), `rootCauseHypothesis`, `recommendedAction`, `targetChannel`, `estimatedImpact` (`successRateLiftPct`, `monthlyNetGainInr`, `mdrSavingsInr`), `confidenceLevel` (`HIGH` | `MEDIUM` | `LOW`), `priority` (`CRITICAL` | `HIGH` | `MEDIUM` | `LOW`), `approvalRequired`, `uncertaintyNotes`, `status` (`OPEN` | `CONVERTED` | `DISMISSED`), `source` (`AI_LLM` | `DETERMINISTIC_ENGINE`).
6. **GrowthAction:** `merchantId`, `recommendationId`, `title`, `actionType`, `description`, `targetChannel`, `status` (`PENDING_REVIEW` | `APPROVED` | `REJECTED` | `SCHEDULED` | `EXECUTED_SIMULATED`), `scheduledFor`, `approvedAt`, `executedAt`, `executionNotes`, `simulationParams`, `isSimulated`.
7. **AIConversation:** `merchantId`, `userId`, `title`, `messages` (`role`, `content`, `structuredRecommendations`, `analyticsSnapshot`, `providerUsed`, `createdAt`).
8. **Campaign:** `merchantId`, `growthActionId`, `name`, `channel`, `targetSegment`, `incentiveType`, `budgetInr`, `impressions`, `conversions`, `incrementalGtvInr`, `status`, `isSimulated`.
9. **ImpactRecord:** `merchantId`, `growthActionId`, `actionTitle`, `baselinePeriod`, `postPeriod`, `baselineMetrics` (`successRate`, `gtv`, `mdrCost`, `netProceeds`, `txCount`), `currentMetrics`, `deltas` (`successRateDeltaPct`, `gtvDeltaInr`, `estimatedCostSavingsInr`, `netProceedsDeltaInr`), `attributionNotes`, `isSimulated`.

### Key Indexes
- `Transaction`: `{ merchantId: 1, timestamp: -1 }`, `{ merchantId: 1, channel: 1, status: 1 }`, `{ merchantId: 1, transactionId: 1 }` (unique), `{ merchantId: 1, customerRef: 1, timestamp: -1 }`.
- `Recommendation`: `{ merchantId: 1, status: 1, createdAt: -1 }`.
- `GrowthAction`: `{ merchantId: 1, status: 1, createdAt: -1 }`.

---

## 6. Deterministic Analytics & Financial Formulas

All financial calculations execute strictly in backend TypeScript services (`backend/src/services/analytics/`):

1. **Success Rate:**
   $$\text{Success Rate (\%)} = \frac{\text{Successful Transactions}}{\text{Total Attempted Transactions}} \times 100$$
2. **Gross Transaction Value (GTV):** Sum of `amount` where `status` is `SUCCESS` or `REFUNDED` (gross settled before refund subtraction; failed attempts are tracked separately as **Attempted Failed Value**, never mixed into realized GTV).
3. **Estimated MDR Cost (Configurable Assumption):**
   $$\text{Estimated MDR}_i = \text{Amount}_i \times \frac{\text{Assumed MDR \%}_{\text{channel}}}{100}$$
   *(Applied only to `SUCCESS` transactions.)*
4. **Net Merchant Proceeds:**
   $$\text{Net Proceeds} = \text{Successful GTV} - \text{Refunded Amount} - \text{Estimated MDR Cost}$$
5. **Channel Dependency Share:**
   $$\text{Channel Share (\%)} = \frac{\text{Channel Successful GTV}}{\text{Total Successful GTV}} \times 100$$
6. **What-If Simulation Engine (`services/simulation/`):**
   Given current baseline $(V_{\text{total}}, \text{ATV}, \{w_c, s_c, m_c\})$ and proposed overrides $(\Delta V, \text{ATV}', \{w'_c, s'_c, m'_c\})$ where $\sum w'_c = 100\%$:
   - Per-channel attempted count: $A_c = V'_{\text{total}} \times \frac{w'_c}{100}$
   - Per-channel successful count: $S_c = A_c \times \frac{s'_c}{100}$
   - Per-channel successful GTV: $\text{GTV}_c = S_c \times \text{ATV}'$
   - Per-channel MDR cost: $\text{MDR}_c = \text{GTV}_c \times \frac{m'_c}{100}$
   - Proposed Net Proceeds: $\sum_c (\text{GTV}_c - \text{MDR}_c)$
   - Delta = Proposed − Current.

---

## 7. Revenue Leakage Detection Rules

Executed deterministically by `leakageService.ts`:
1. **High Channel Failure Rate:** Channel failure rate > 8% with >= 10 transactions in window.
2. **Channel Deterioration:** Recent half-window failure rate exceeds prior half-window failure rate by >= 3.5 percentage points.
3. **Repeated Failed Transactions:** Same `customerRef` fails >= 2 times within 30 minutes on the same or alternate channel.
4. **Excessive Single-Channel Dependency:** Any single channel represents > 65% of successful GTV or > 70% of transaction count.
5. **ATV Shift Anomaly:** Recent period ATV shifts by >= 20% compared to trailing baseline ATV.
6. **Potential At-Risk Value:** Calculated from failed attempts with explicit disclaimer that retry recovery means not 100% of failed value equals permanently lost revenue.

---

## 8. AI Integration & Fallback Architecture

- **Provider Adapter (`services/ai/llmProvider.ts`):**
  - Supports `sarvam` (`POST https://api.sarvam.ai/v2/chat/completions`, default model `sarvam-105b`), `gemini` (`generativelanguage.googleapis.com`), and `deterministic`.
  - Reads `LLM_PROVIDER`, `SARVAM_API_KEY`, `SARVAM_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL` strictly on the backend.
  - Handles timeouts (`AbortController`), transient `429`/5xx retries, and schema validation with automatic deterministic fallback.
- **Grounding Pipeline:**
  1. Receive user question + date filter.
  2. Run `analyticsService`, `channelService`, and `leakageService` to build a verified **Analytics Fact Packet** (all exact INR totals, counts, rates).
  3. Pass question + Fact Packet to LLM adapter requesting strict JSON schema (`answerSummary`, `keyFindings`, `recommendations[]`, `uncertaintyAndLimitations`).
  4. Validate LLM JSON with Zod; overwrite/attach exact backend metric numbers; if LLM is unconfigured, offline, or returns invalid JSON, seamlessly invoke `deterministicAdvisor.ts` to produce equivalent structured evidence-backed guidance.

---

## 9. Complete REST API Specification

Base prefix: `/api/v1`

### Health, Auth & User Sync (`/health`, `/users`, `/auth`)
- `GET /api/health` & `GET /api/v1/health` -> `200 { service, status, environment, database, timestamp }`
- `GET /api/health/ready` & `GET /api/v1/health/ready` -> `200` when MongoDB is connected, `503` when disconnected
- `GET /api/users/me` & `GET /api/v1/users/me` & `GET /api/v1/auth/me` — Clerk Auth required -> `200 { user, merchant }`
- `POST /api/users/sync` & `POST /api/v1/users/sync` — Clerk Auth required (idempotent) -> `200 { synced, user, merchant }`
- `POST /api/v1/auth/demo` — Clerk Auth required -> `200 { message, transactionsCount, user, merchant }` (populates isolated Aarav Electronics synthetic dataset into the user's workspace)

### Dashboard & Analytics (`/analytics`)
- `GET /analytics/dashboard?preset=30d&startDate=&endDate=` -> `200 { kpis, trends, channelDistribution, healthIndicators, recentTransactions, period }`
- `GET /analytics/channels?preset=30d&startDate=&endDate=` -> `200 { channels[], totals, dailyChannelTrends[], mdrDisclaimer }`
- `GET /analytics/leakage?preset=30d&startDate=&endDate=` -> `200 { summary, alerts[], factVsCauseNote }`

### Transactions & CSV Ingestion (`/transactions`)
- `GET /transactions?page=1&limit=20&channel=&status=&search=&startDate=&endDate=` -> `200 { items[], meta }`
- `GET /transactions/:id` -> `200 { transaction }`
- `POST /transactions/import/preview` — Multipart CSV -> `200 { headers[], sampleRows[], suggestedMapping }`
- `POST /transactions/import/commit` — Body: `{ mapping, rows[] }` or Multipart CSV + mapping JSON -> `201 { insertedCount, duplicateCount, invalidCount, errors[] }`
- `GET /transactions/export?format=csv|json&preset=30d` -> File download

### AI Growth Advisor (`/ai`)
- `GET /ai/conversations` -> `200 { conversations[] }`
- `POST /ai/ask` — Body: `{ question, conversationId?, preset?, startDate?, endDate? }` -> `200 { conversationId, reply, recommendations[], analyticsContext, providerUsed }`
- `GET /ai/recommendations` -> `200 { recommendations[] }`
- `POST /ai/recommendations/refresh` -> `200 { recommendations[] }`

### What-If Simulator (`/simulator`)
- `GET /simulator/baseline?preset=30d` -> `200 { currentScenario }`
- `POST /simulator/run` — Body: `{ preset?, channelMix[], totalVolume?, averageTransactionValue? }` -> `200 { currentScenario, proposedScenario, delta, simulationDisclaimer }`

### Growth Actions & Impact Tracker (`/actions`, `/impact`)
- `GET /actions?status=` -> `200 { actions[] }`
- `POST /actions` — Body: `{ recommendationId?, title, actionType, description, targetChannel, simulationParams? }` -> `201 { action }`
- `PATCH /actions/:id/status` — Body: `{ status: 'APPROVED'|'REJECTED'|'SCHEDULED'|'EXECUTED_SIMULATED', scheduledFor?, notes? }` -> `200 { action, impactRecord? }`
- `GET /impact` -> `200 { summary, records[], campaigns[] }`

### Merchant Segmentation (`/merchants`)
- `GET /merchants/segments` -> `200 { segments[], merchants[], priorityMatrix[] }`

### Settings & Demo Management (`/settings`)
- `GET /settings` -> `200 { merchant, channels[], aiSettings, notificationPrefs }`
- `PATCH /settings/merchant` — Body: `{ businessName, category, city, mdrRates, aiSettings, notificationPrefs }` -> `200 { merchant, channels[] }`
- `POST /settings/demo-reset` -> `200 { message, seededSummary }`

---

## 10. Environment Variables

### `backend/.env.example`
```env
PORT=5001
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/vyapariq
CLERK_PUBLISHABLE_KEY=pk_test_replace_with_clerk_publishable_key
CLERK_SECRET_KEY=sk_test_replace_with_clerk_secret_key
CLIENT_ORIGIN=http://localhost:5173
LLM_PROVIDER=deterministic
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
SARVAM_API_KEY=
SARVAM_MODEL=sarvam-105b
```

### `frontend/.env.example`
```env
VITE_API_URL=http://localhost:5001/api/v1
VITE_API_BASE_URL=/api/v1
VITE_CLERK_PUBLISHABLE_KEY=pk_test_replace_with_clerk_publishable_key
VITE_APP_NAME=VyaparIQ
```

---

## 11. Testing & Verification Strategy

- **Backend Unit & Integration Tests (`backend/tests/`):**
  - Auth registration/login/demo token issuance.
  - Deterministic MDR, net proceeds, and channel aggregation math.
  - Revenue leakage detection rules (repeated failures, dependency, deterioration).
  - What-If simulator conservation of volume and net proceeds delta math.
  - CSV validation, duplicate rejection, and error reporting.
  - Growth action approval -> simulated execution -> ImpactRecord creation.
  - AI advisor fallback execution without external API keys.
- **Frontend Verification:**
  - TypeScript typecheck (`tsc --noEmit`) & Vite production build (`npm run build`).
  - Browser-based E2E walkthrough of the 8-step Aarav Electronics hackathon scenario.
