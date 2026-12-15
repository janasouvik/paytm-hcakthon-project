# VyaparIQ — AI Payment Growth Partner for Indian Merchants

**Tagline:** *Your Business. Your Numbers. Your Next Move.*  
**Hackathon Track:** Paytm Build for India AI Hackathon — *Payments: Win Acceptance and Engagement (Win the Merchant's Payment Mix)*

VyaparIQ is a closed-loop AI payment intelligence platform built on the MERN + TypeScript stack. It pairs deterministic backend payment analytics, revenue leakage detection, and a mathematical What-If Simulator with a modular LLM reasoning adapter (Gemini / Sarvam AI + deterministic fallback), human-in-the-loop action approvals, and before-and-after impact tracking.

## Project Structure

```text
VyaparIQ/
├── prd.md              # Product Requirements Document
├── trd.md              # Technical Requirements Document
├── architecture.md     # System Architecture & Mermaid Diagrams
├── design.md           # UI/UX Design System & Tokens
├── README.md
├── backend/            # Node.js, Express, TypeScript, MongoDB, AI & Analytics Services
└── frontend/           # React, TypeScript, Vite, Tailwind CSS, Recharts
```

## Prerequisites

- Node.js 20+ and npm 10+
- MongoDB (Local `mongod` on port 27017 or MongoDB Atlas connection URI)

## Quick Start

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
npm install
npm run seed       # Populates Aarav Electronics + 5 merchant profiles & ~500+ synthetic transactions
npm run dev        # Starts API server on http://localhost:5001
```

### 2. Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev        # Starts Vite dev server on http://localhost:5173
```

### 3. Instant Demo Access
Open `http://localhost:5173`, click **Explore Live Demo** (or **Demo Login: Aarav Electronics** on `/login`). No external LLM API key is required—VyaparIQ automatically runs its deterministic reasoning engine when `LLM_PROVIDER=deterministic` or when external LLM keys are omitted.

## Running Tests

```bash
cd backend
npm test
```

## Key Disclaimers
- All transaction records, merchant profiles, and action executions are **synthetic demo data** and **simulated prototype workflows**.
- MDR rates shown in Payment Intelligence, What-If Simulator, and Settings are **configurable prototype assumptions**, not official Paytm commercial rates.
