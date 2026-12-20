# VyaparIQ — AI Payment Growth Partner for Indian Merchants

**Tagline:** *Your Business. Your Numbers. Your Next Move.*  
**Hackathon Track:** Paytm Build for India AI Hackathon — *Payments: Win Acceptance and Engagement (Win the Merchant's Payment Mix)*

VyaparIQ is a closed-loop AI payment intelligence platform built on the MERN + TypeScript stack with **Clerk** authentication, **MongoDB Atlas** persistence, and **Sarvam AI** (`sarvam-105b`) / Gemini + deterministic fallback reasoning.

## Project Structure

```text
VyaparIQ/
├── prd.md              # Product Requirements Document
├── trd.md              # Technical Requirements Document
├── architecture.md     # System Architecture & Mermaid Diagrams
├── design.md           # UI/UX Design System & Tokens
├── README.md
├── .gitignore
├── backend/            # Node.js, Express, TypeScript, Clerk Express, Mongoose, AI & Analytics Services
└── frontend/           # React, TypeScript, Vite, Clerk React, Tailwind CSS, Recharts
```

## Architecture Summary

- **Authentication Flow:** `Clerk (React SDK) → Express Authentication Middleware (@clerk/express) → Verified Clerk User ID → Idempotent Merchant Profile Sync → MongoDB Atlas`
- **API & AI Flow:** `Frontend → Centralized API Client (timeout + bearer token + typed error handling) → Express REST APIs → Domain Services → MongoDB Atlas / Sarvam AI`

## Prerequisites

- Node.js 20.9+ and npm 10+
- MongoDB Atlas cluster (ensure your current IP is allowlisted under **Atlas → Network Access**) or local `mongod` on port 27017
- Clerk application keys (`CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`)

## Quick Start

### 1. Backend Setup
```bash
cd backend
cp .env.example .env   # Fill MONGODB_URI, CLERK_PUBLISHABLE_KEY, CLERK_SECRET_KEY, optional SARVAM_API_KEY
npm install
npm run dev            # Starts API server on http://localhost:5001
```

### 2. Frontend Setup
```bash
cd frontend
cp .env.example .env   # Fill VITE_CLERK_PUBLISHABLE_KEY and VITE_API_URL (or use Vite /api proxy)
npm install
npm run dev            # Starts Vite dev server on http://localhost:5173
```

### 3. Sign In & Sample Dataset
Open `http://localhost:5173`, sign up or sign in with Clerk, and load the synthetic **Aarav Electronics** dataset (520+ transactions across 90 days) directly from the landing page or dashboard empty state—or upload your own CSV file. No external LLM API key is required; VyaparIQ automatically falls back to its deterministic reasoning engine whenever `LLM_PROVIDER=deterministic` or an external AI key is absent/unavailable.

## Health & Diagnostics

- `GET /api/health` (and `/api/v1/health`): Reports backend status, environment, live MongoDB connection state, and timestamp.
- `GET /api/health/ready` (and `/api/v1/health/ready`): Returns `200` only when MongoDB is connected, or `503` when disconnected.

## Running Tests

```bash
cd backend
npx vitest run tests/resilience.test.ts   # Runs offline unit/API resilience tests without MongoDB
npm test                                  # Runs full backend suite (requires MongoDB / TEST_MONGODB_URI)
```

## Key Disclaimers
- All transaction records, merchant profiles, and action executions are **synthetic demo data** and **simulated prototype workflows**.
- MDR rates shown in Payment Intelligence, What-If Simulator, and Settings are **configurable prototype assumptions**, not official Paytm commercial rates.
