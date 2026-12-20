# System Architecture — VyaparIQ

**Version:** 1.0.0  
**Companion Documents:** `prd.md`, `trd.md`, `design.md`

---

## 1. High-Level Architecture

VyaparIQ follows a clean, decoupled **MERN + Modular AI** architecture organized strictly into two root workspaces: `frontend/` (React + TypeScript + Vite) and `backend/` (Node.js + Express + TypeScript + MongoDB).

```mermaid
flowchart TB
    subgraph Client["Frontend Workspace (frontend/)"]
        UI["React 18 + Tailwind + Recharts"]
        ClerkUI["Clerk React SDK (ClerkProvider / SignIn / SignUp / UserButton)"]
        Store["Zustand Global Store (Profile & Date Filters)"]
        Query["TanStack Query Cache"]
        API_Client["Centralized Fetch API Client (Clerk Bearer Token + Timeout + Error Mapping)"]
        UI --> ClerkUI
        UI --> Store
        UI --> Query
        Query --> API_Client
    end

    subgraph Server["Backend Workspace (backend/)"]
        Express["Express REST API (/api, /api/v1)"]
        Health["Health & Readiness (/api/health, /api/health/ready)"]
        AuthMW["Clerk Auth (@clerk/express) + DB Readiness Guard + Rate Limit + Input Sanitizer + Zod"]
        Controllers["Domain Controllers"]
        subgraph Services["Deterministic & AI Services"]
            TxSvc["Transaction & CSV Service"]
            AnalyticsSvc["Analytics & Channel Service"]
            LeakageSvc["Revenue Leakage Engine"]
            SimSvc["What-If Simulation Engine"]
            RecSvc["Recommendation & Action Engine"]
            ImpactSvc["Impact Measurement Engine"]
            AISvc["Modular LLM Adapter (Sarvam 105B / Gemini / Deterministic Fallback)"]
        end
        Express --> Health
        Express --> AuthMW --> Controllers
        Controllers --> TxSvc
        Controllers --> AnalyticsSvc
        Controllers --> LeakageSvc
        Controllers --> SimSvc
        Controllers --> RecSvc
        Controllers --> ImpactSvc
        RecSvc --> AISvc
        AISvc --> AnalyticsSvc
        AISvc --> LeakageSvc
    end

    subgraph Data["Persistence & External AI"]
        Mongo[("MongoDB Atlas / Local MongoDB")]
        ExtLLM["External LLM API (Optional: Sarvam AI / Gemini)"]
    end

    API_Client -->|HTTPS / JSON + Clerk JWT| Express
    AuthMW -->|Verified Clerk User ID -> Find/Create Merchant| Mongo
    TxSvc --> Mongo
    AnalyticsSvc --> Mongo
    RecSvc --> Mongo
    ImpactSvc --> Mongo
    AISvc -.->|Server-Side Grounded Prompt + JSON Schema| ExtLLM
```

---

## 2. Transaction Ingestion & Analysis Flow

```mermaid
flowchart LR
    CSV["Merchant CSV Upload / Demo Seed"] --> Parse["Multer + CSV Parser"]
    Parse --> Map["Column Field Mapping"]
    Map --> Validate["Zod Schema & Type Validation"]
    Validate -->|Invalid Rows| ErrReport["Structured Row Error Report"]
    Validate -->|Valid Rows| Dedup["Duplicate transactionId Check"]
    Dedup -->|New Records| Enrich["Attach Configurable MDR & Compute Net Amount"]
    Enrich --> StoreTx[("MongoDB transactions Collection")]
    StoreTx --> Agg["MongoDB Aggregation Pipelines"]
    Agg --> Dash["Dashboard KPIs & Channel Metrics"]
    Agg --> Leak["Rule-Based Leakage & Anomaly Engine"]
```

---

## 3. AI Recommendation & Grounding Workflow

The AI system enforces a strict **data-first boundary**: LLMs never compute or fabricate INR figures.

```mermaid
sequenceDiagram
    participant M as Merchant (Frontend)
    participant API as AI Controller
    participant Det as Analytics & Leakage Engines
    participant LLM as LLM Adapter (Gemini/Sarvam)
    participant FB as Deterministic Fallback
    participant DB as MongoDB

    M->>API: POST /ai/ask (question, dateRange)
    API->>Det: Compute exact KPIs, channel metrics, leakage alerts
    Det-->>API: Verified Fact Packet (exact INR, %, counts)
    API->>LLM: Send question + Fact Packet + JSON output schema
    alt LLM configured & valid JSON returned
        LLM-->>API: Structured explanation & action proposals
    else LLM unavailable / key absent / invalid JSON
        API->>FB: Generate rule-grounded structured reasoning
        FB-->>API: Verified structured recommendations
    end
    API->>DB: Save AIConversation & Recommendation records
    API-->>M: Grounded Answer + Evidence Cards + Uncertainty Notes
```

---

## 4. Merchant Approval & Simulated Action Execution Flow

```mermaid
stateDiagram-v2
    [*] --> RecommendationOpen: AI / Rule Engine generates finding
    RecommendationOpen --> PendingReview: Merchant creates Growth Action
    PendingReview --> Approved: Merchant clicks Approve
    PendingReview --> Scheduled: Merchant schedules future date
    PendingReview --> Rejected: Merchant rejects with reason
    Scheduled --> ExecutedSimulated: Trigger simulated rollout
    Approved --> ExecutedSimulated: Run simulated workflow
    ExecutedSimulated --> ImpactRecorded: Compute before/after delta in Impact Tracker
    ImpactRecorded --> [*]
```

---

## 5. Database Entity Relationships

```mermaid
erDiagram
    USER ||--o{ AI_CONVERSATION : initiates
    MERCHANT ||--o{ USER : has
    MERCHANT ||--o{ PAYMENT_CHANNEL_CONFIG : configures
    MERCHANT ||--o{ TRANSACTION : processes
    MERCHANT ||--o{ RECOMMENDATION : receives
    MERCHANT ||--o{ GROWTH_ACTION : owns
    MERCHANT ||--o{ CAMPAIGN : runs
    MERCHANT ||--o{ IMPACT_RECORD : tracks
    RECOMMENDATION ||--o| GROWTH_ACTION : converts_to
    GROWTH_ACTION ||--o| CAMPAIGN : launches_simulated
    GROWTH_ACTION ||--o| IMPACT_RECORD : produces

    MERCHANT {
        ObjectId _id
        string businessName
        string category
        string city
        string currency
        object mdrRates
    }
    TRANSACTION {
        ObjectId _id
        ObjectId merchantId
        string transactionId
        date timestamp
        string channel
        number amount
        string status
        string failureReason
        number estimatedMdrAmount
        number netAmount
    }
    RECOMMENDATION {
        ObjectId _id
        ObjectId merchantId
        string title
        string priority
        string confidenceLevel
        object estimatedImpact
        string status
    }
    GROWTH_ACTION {
        ObjectId _id
        ObjectId merchantId
        ObjectId recommendationId
        string actionType
        string status
        boolean isSimulated
    }
    IMPACT_RECORD {
        ObjectId _id
        ObjectId merchantId
        ObjectId growthActionId
        object baselineMetrics
        object currentMetrics
        object deltas
    }
```

---

## 6. Component Responsibilities & Folder Structure

### Root Directory
```text
VyaparIQ/
├── prd.md
├── trd.md
├── architecture.md
├── design.md
├── README.md
├── .gitignore
├── backend/
└── frontend/
```

### `backend/` Structure
```text
backend/
├── src/
│   ├── config/          # env validation, db connection, constants
│   ├── controllers/     # HTTP request/response handlers
│   ├── middleware/      # auth JWT guard, error handler, rate limiter, logger
│   ├── models/          # Mongoose schemas & compound indexes
│   ├── routes/          # Express v1 routers
│   ├── services/
│   │   ├── ai/          # LLM adapter (Gemini, Sarvam, deterministic fallback)
│   │   ├── analytics/   # Dashboard KPIs, channel performance, leakage rules, segmentation
│   │   ├── recommendations/ # Recommendation synthesis & Growth Action lifecycle
│   │   ├── simulation/  # What-If payment-mix & MDR calculation engine
│   │   └── transactions/ # Querying, CSV mapping/validation, export
│   ├── validators/      # Zod request & CSV row schemas
│   ├── utils/           # AppError, asyncHandler, date ranges, formatters
│   ├── seed/            # Synthetic multi-merchant & Aarav Electronics dataset generator
│   ├── app.ts           # Express app assembly
│   └── server.ts        # HTTP server & DB bootstrap
├── tests/               # Automated unit & API integration tests
├── .env.example
├── package.json
└── tsconfig.json
```

### `frontend/` Structure
```text
frontend/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── ui/          # Reusable Button, Card, Badge, Input, Modal, Table, Drawer, Tabs
│   │   ├── charts/      # Recharts Trend, Channel Bar/Donut, Before-After comparison charts
│   │   └── shared/      # DateRangeFilter, DemoBanner, KpiCard, EmptyState, ErrorState
│   ├── layouts/         # PublicLayout, AuthLayout, DashboardShell (Sidebar + Topbar)
│   ├── pages/           # All 14 route pages
│   ├── features/        # Feature-scoped components & hooks (dashboard, payments, ai-advisor, etc.)
│   ├── hooks/           # Shared React hooks
│   ├── services/        # Typed API client modules
│   ├── store/           # Zustand auth & filter stores
│   ├── types/           # Shared TypeScript interfaces
│   ├── utils/           # INR currency formatting, date helpers, CSV helpers
│   ├── App.tsx
│   └── main.tsx
├── .env.example
├── index.html
├── package.json
└── vite.config.ts
```

---

## 7. Security & Deployment Architecture

- **Authentication:** Clerk (`@clerk/react` on frontend, `@clerk/express` on backend) verifies every session JWT on the server via `clerkMiddleware()` and `getAuth(req)`. The backend never trusts frontend-supplied user or merchant IDs and idempotently maps verified Clerk users to MongoDB `User` + `Merchant` profiles (`GET /api/users/me`, `POST /api/users/sync`). No passwords or Clerk secret keys are stored or exposed to the browser.
- **Database Resilience & Health:** `backend/src/config/db.ts` manages Mongoose Atlas connectivity with bounded exponential-backoff retries, connection state listeners, and `503 DATABASE_UNAVAILABLE` gating on `/api/health/ready` and database-dependent routes when disconnected.
- **Data Isolation:** Every authenticated endpoint scopes MongoDB queries strictly by `req.user.merchantId` (except `/merchants/segments` which returns anonymized/demo cohort benchmarks alongside the active merchant).
- **Production Readiness:** Frontend builds to static assets (`vite build`); backend compiles TypeScript to `dist/` (`tsc`) and serves APIs behind HTTPS/reverse proxy with `helmet`, `express-rate-limit`, input operator sanitization, CSV MIME/extension checks, and explicit `CLIENT_ORIGIN` `CORS`.
