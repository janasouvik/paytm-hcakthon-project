# Product Requirements Document (PRD) — VyaparIQ

**Product Name:** VyaparIQ  
**Tagline:** *Your Business. Your Numbers. Your Next Move.*  
**Version:** 1.0.0  
**Target Event:** Paytm Build for India AI Hackathon  
**Problem Track:** Payments: Win Acceptance and Engagement — *Win the Merchant's Payment Mix*

---

## 1. Product Overview

**VyaparIQ** is an AI-powered payment intelligence and merchant growth platform designed for Indian MSMEs and retail merchants. Rather than functioning as a passive reporting dashboard, VyaparIQ operates as a **closed-loop AI merchant growth partner**:

1. **Understands** multi-channel merchant transaction data (UPI, QR, Debit Card, Credit Card, Wallets, POS).
2. **Identifies** acceptance drops, MDR cost drag, channel over-dependency, and revenue leakage using deterministic statistics.
3. **Explains** *why* performance is shifting with evidence backed by actual transaction records.
4. **Recommends** concrete, prioritized next moves with explicit confidence levels and uncertainty disclosures.
5. **Executes** merchant-approved growth actions through transparent, human-in-the-loop simulated workflows.
6. **Measures** before-and-after business outcomes in an Impact Tracker.

---

## 2. Problem Statement & Analysis

### 2.1 Core Challenge: Win the Merchant's Payment Mix
With Merchant Discount Rate (MDR) frameworks making payment acceptance an active revenue-generating business once again, payment aggregators and ecosystem platforms must compete not merely on QR sticker placement, but on **payment mix retention, acceptance reliability, and merchant net proceeds**.

Merchants today face four structural blind spots:
- **Fragmented Channel Visibility:** UPI, static/dynamic QR, Debit/Credit cards, Wallets, and POS terminals produce disconnected settlement views. Merchants see gross sales, not channel-level failure drag or net proceeds after MDR and refunds.
- **Silent Acceptance Leakage:** A 4–8% drop in Credit Card or POS success rates during weekend peak hours often goes unnoticed until monthly cashflow tightens.
- **Unoptimized Channel Dependency:** Over-reliance on a single channel (e.g., >80% UPI or >50% high-MDR Credit Card) creates either margin erosion or single-point operational risk.
- **No Action-to-Impact Loop:** Even when merchants see a chart showing failures, they lack quantified "what-if" tooling and an executable workflow to fix routing, launch targeted promotions, or re-engage affected customers.

### 2.2 Broader Ecosystem Context (Future Extensibility)
- **Next 100 Million Indians Online:** Tier 3 and Tier 4 first-time digital merchants are vernacular-first and trust-sensitive; explanations must be plain, transparent, and never fabricate numbers.
- **Weekly Habit & Ecosystem Engagement:** Giving merchants a concrete weekly operational check-in (leakage alerts, action approvals, impact tracking) lays the foundation for deeper engagement across payments, working capital credit, insurance, and merchant investments.

---

## 3. Target Users & Merchant Personas

| Persona | Profile | Primary Needs | Pain Points |
|---|---|---|---|
| **Primary: Aarav Mehta (Aarav Electronics, Bengaluru)** | Mid-sized electronics retailer; INR 35L–60L monthly GTV across UPI, QR, Cards, Wallets, and POS. | Maximize card/UPI acceptance on high-ticket orders; control MDR costs on laptops/appliances. | High-value Credit Card & POS timeouts on weekends; no clarity on net proceeds vs gross volume. |
| **Growth SMB: Priya Nair (Saffron Spice Bistro, Mumbai)** | Multi-channel F&B outlet; high frequency, medium ticket size (INR 450–1,800). | Fast checkout, low failure rates during dinner rush, wallet/UPI promos. | Customer drop-offs during peak hours; unsure if wallet cashback drives net margin. |
| **UPI-Heavy Retailer: Ramesh Verma (Kirana Fresh Mart, Jaipur)** | High-volume neighborhood grocery; >82% UPI/QR volume, low ATV (INR 240). | Zero-friction QR acceptance, minimal outage risk, visibility into digital credit eligibility. | Single-channel dependency risk during bank/NPCI latency spikes. |
| **Platform Growth Manager (Internal Paytm View)** | Ecosystem analyst overseeing merchant cohorts. | Identify high-potential, low-success-rate, and churning merchants for targeted intervention. | Generic outreach instead of payment-mix-specific retention playbooks. |

---

## 4. User Pain Points

1. "My total sales dropped this week, and I don't know if demand fell or payments failed."
2. "Which payment channel actually leaves me with the most net money after MDR?"
3. "Customers complain their card or wallet failed at checkout, but I can't pinpoint when or why."
4. "If I shift 15% of Credit Card volume to UPI/QR or improve POS success by 3%, what happens to my bottom line?"
5. "Analytics tools give me 20 charts, not one clear next step I can approve and track."

---

## 5. Product Vision & Objectives

- **Vision:** Become the default financial intelligence layer for Indian merchants—turning raw transaction logs into explainable decisions and measurable growth.
- **Objectives:**
  1. Deliver complete visibility into gross value, success/failure rates, refunds, configurable MDR costs, and net proceeds across 6 payment channels.
  2. Detect payment anomalies and revenue leakage deterministically without exaggerating failed attempts as guaranteed lost revenue.
  3. Pair deterministic backend math with modular LLM reasoning (Gemini / Sarvam AI adapter + deterministic fallback) so zero financial numbers are hallucinated.
  4. Enable merchant-controlled What-If simulations and human-approved action workflows with tracked before/after impact.

---

## 6. Proposed Solution & Core Value Proposition

VyaparIQ unifies six capabilities in a single enterprise-grade workspace:
- **Unified Payment Intelligence:** Cross-channel breakdown across UPI, QR, Debit Card, Credit Card, Wallets, and POS with configurable prototype MDR assumptions.
- **Deterministic Leakage Radar:** Explains *observed facts* vs *suspected causes* for failures, retry loops, channel degradation, and ATV shifts.
- **AI Growth Advisor:** Natural-language Q&A backed strictly by backend SQL/Mongo aggregations, structured JSON recommendations, confidence scores, and limitation notes.
- **What-If Mix Simulator:** Real-time mathematical modeling of channel mix shifts, MDR changes, and acceptance improvements.
- **Human-in-the-Loop Growth Action Center:** Approve, reject, schedule, or run simulated actions (never falsely claiming real financial execution).
- **Impact Tracker & Merchant Segmentation:** Quantified before/after attribution and portfolio-level merchant segmentation for ecosystem prioritization.

---

## 7. Functional Requirements

### FR-1: Authentication & Demo Access
- Managed authentication via **Clerk** (`<SignIn />`, `<SignUp />`, `<UserButton />`, and protected React routes).
- Server-side Clerk JWT verification (`@clerk/express`) with idempotent `Merchant` provisioning (`GET /api/users/me`, `POST /api/users/sync`).
- One-click **Sample Demo Dataset** loading (`Aarav Electronics`, 520+ synthetic transactions) for signed-in workspaces, plus Demo Data Reset.

### FR-2: Main Merchant Dashboard
- KPIs computed dynamically from MongoDB transactions: Total Transaction Value (GTV), Total Transactions, Successful Transactions, Failed Transactions, Payment Success Rate (%), Estimated Payment Costs (MDR), Average Transaction Value (ATV), Net Proceeds.
- Date range filters: Today, Last 7 Days, Last 30 Days, Last 90 Days, Custom Date Range.
- Revenue & success rate trend chart, payment-channel distribution chart, business health indicators, and recent transactions table.

### FR-3: Payment Intelligence
- Breakdown across 6 channels: `UPI`, `QR`, `DEBIT_CARD`, `CREDIT_CARD`, `WALLET`, `POS`.
- Per-channel metrics: Volume, Success count, Failure rate, Gross value, Estimated MDR, Refunds, Net merchant proceeds, Channel dependency share (%).
- Side-by-side channel comparison and daily channel trends.
- Configurable MDR rates per channel with explicit disclosure that rates are prototype assumptions.

### FR-4: AI Growth Advisor
- Interactive Q&A chat accepting merchant questions (e.g., *"Why did my payment success rate decrease?"*, *"Where am I losing potential revenue?"*).
- Backend retrieves filtered analytics context, invokes LLM adapter (or deterministic fallback), and enforces backend-calculated metrics.
- Structured recommendation cards containing: Problem Identified, Supporting Evidence, Root-Cause Hypothesis, Recommended Action, Estimated Impact, Confidence Level, Priority, Approval Requirement, Uncertainty & Limitations.

### FR-5: Revenue Leakage Detection
- Rule-based and statistical detectors for: High channel failure rate, Repeated failed transactions (same customer/reference within short window), Channel performance deterioration (recent vs baseline period), Potential at-risk transaction value, Single-channel over-dependency (>65% share), Sudden ATV drop/spike.
- Explicit separation between **Observed Facts** and **Suspected Causes**.
- Distinguishes retryable/abandoned attempts from confirmed lost revenue.

### FR-6: What-If Simulator
- Interactive controls for channel distribution (auto-normalized or validated to 100%), estimated MDR per channel, target success rates, monthly volume, and ATV.
- Side-by-side comparison: Current Scenario vs Proposed Scenario (projected successful transactions, gross value, processing costs, net proceeds, net delta).
- Explicitly labeled as a mathematical simulation, not guaranteed earnings.

### FR-7: Growth Action Center
- Action queue generated by AI recommendations or merchant actions (e.g., Enable Smart UPI Fallback on Card Failures, Launch QR Cashback Incentive, Audit POS Terminal Firmware/Gateway, Re-engage Failed-Checkout Customers).
- State transitions: `PENDING_REVIEW` -> `APPROVED` / `REJECTED` / `SCHEDULED` -> `EXECUTED_SIMULATED`.
- Full audit log and explicit disclosure that executions are simulated.

### FR-8: Merchant Segmentation
- Multi-merchant analytics across 6 seeded merchant profiles.
- Automated rule-based segmentation: `High-Volume Merchants`, `Growing Small Businesses`, `Low-Success-Rate Merchants`, `UPI-Dependent Merchants`, `Underperforming Merchants`.
- Priority matrix showing retention and acquisition focus for Paytm ecosystem teams.

### FR-9: Impact Tracker
- Before-and-after metrics for approved/simulated actions: baseline window vs post-action window, success rate delta (bps/%), transaction value delta (INR), estimated MDR savings, campaign conversion metrics.
- Explicit attribution disclaimer requiring supporting transaction data.

### FR-10: Transaction History, CSV Upload & Settings
- Paginated, searchable, filterable Transaction History with detail drawer.
- CSV Upload with column field mapping, Zod row validation, duplicate `transactionId` detection, error reporting, and atomic/batch ingestion.
- Data export (CSV/JSON), merchant profile editing, MDR assumption configuration, AI mode preferences, notification preferences, and Demo Reset.

---

## 8. Non-Functional Requirements

- **Performance:** Dashboard & analytics aggregations return in < 400 ms on 5,000+ transactions via MongoDB compound indexes.
- **Security:** Clerk-verified session JWTs (`@clerk/express`), zero password storage in MongoDB, Helmet security headers, `express-rate-limit`, input sanitization, CSV type/size limits, Zod request validation, and zero backend API keys leaked to frontend.
- **Reliability:** Application operates 100% end-to-end without external LLM keys via deterministic analytics and reasoning fallback.
- **Usability & Accessibility:** Desktop-first responsive layout (375px mobile to 1440px+ desktop), WCAG AA contrast, keyboard navigation, clear loading/empty/error states.
- **Honesty & Compliance:** Zero fabricated Paytm commercial MDRs, zero false claims of live bank settlements or regulatory certifications.

---

## 9. Detailed User Journeys (Hackathon Demo Flow)

1. **Entry:** Judge opens `/` landing page -> clicks **"Explore Live Demo"** (or logs in via `/login` one-click demo button as Aarav Electronics).
2. **Observe Problem:** On `/dashboard`, judge sees overall success rate dipped over the last 14 days and estimated MDR costs rose.
3. **Diagnose Channel:** Judge opens `/payments` -> identifies `CREDIT_CARD` and `POS` showing elevated failure rates (~14–18%) and high MDR drag (~1.95%), while `UPI` and `QR` have >96% success and lower cost.
4. **Ask AI Advisor:** Judge opens `/advisor` -> asks *"Why did my payment success rate decrease and where am I losing revenue?"* -> AI cites exact backend numbers from Aarav Electronics' 90-day ledger, isolates evening Credit Card/POS gateway timeouts, and generates a structured recommendation.
5. **Inspect Leakage:** Judge checks `/leakage` -> verifies repeated failed high-ticket transactions and single-window failure spikes, seeing Observed Facts separated from Suspected Causes.
6. **Simulate Fix:** Judge opens `/simulator` -> models shifting 15% of Credit Card mix to Dynamic QR/UPI and boosting POS acceptance by +5% -> sees projected net proceeds lift and MDR savings.
7. **Approve Action:** Judge visits `/actions` -> reviews the AI-proposed action, clicks **Approve & Run Simulation**.
8. **Measure Outcome:** Judge opens `/impact` -> views the before-and-after comparison table and trend chart confirming simulated acceptance recovery and net proceeds gain.

---

## 10. Feature Prioritization

| Priority | Scope | Features |
|---|---|---|
| **P0 (MVP Core)** | Must-have for Hackathon | Auth + Demo Mode, Dashboard + Date Filters, 6-Channel Payment Intelligence, Deterministic Leakage Detection, AI Growth Advisor (LLM + Fallback), What-If Simulator, Growth Action Approval, Impact Tracker, Seed Data + Demo Reset. |
| **P1 (Enhanced)** | Full Operational Depth | CSV Upload with Field Mapping & Duplicate Detection, Transaction History Drawer & Filters, Multi-Merchant Segmentation Matrix, Configurable MDR Settings, Data Export. |
| **P2 (Future)** | Post-Hackathon Roadmap | Live Paytm PG webhook ingestion, Vernacular voice/chat assistant (Hindi, Tamil, Kannada, Marathi), Automated WhatsApp merchant digests, Working Capital Credit pre-qualification scoring. |

---

## 11. Business Model & Success Metrics

- **Business Model (Ecosystem Value):**
  - Core Payment Intelligence included for Paytm Business merchants to increase stickiness and reduce churn.
  - Premium Growth Tier (SaaS subscription or MDR-linked tier) unlocking multi-outlet analytics, automated routing optimization, and targeted customer re-engagement campaigns.
  - Ecosystem Pull-Through: Higher payment acceptance drives GMV retention, enabling profitable MDR revenue and cross-sell of Paytm Postpaid/Merchant Loans.
- **Success KPIs:**
  - Merchant Payment Success Rate Lift (+2% to +5% on targeted channels).
  - Net Merchant Proceeds Improvement (bps reduction in effective blended MDR).
  - Weekly Active Merchant Engagement (WAM) & Action Approval Rate (% of AI recommendations approved).
  - Retention of high-GTV multi-channel merchants.

---

## 12. Competitive Differentiation

| Capability | Standard PG Dashboards | Generic BI Tools | **VyaparIQ** |
|---|---|---|---|
| Multi-channel MDR & Net Proceeds | Partial | Manual setup | Built-in, configurable, Indian channel native |
| Failure Root-Cause Explanation | Raw error codes | None | Grounded AI + Deterministic Fact/Cause split |
| Interactive Mix Simulation | None | Complex spreadsheets | Real-time What-If Simulator |
| Action-to-Impact Loop | None | None | Approval queue + Before/After Impact Tracker |

---

## 13. Assumptions & Limitations

- All transaction logs, merchant profiles, and action executions in this prototype are **synthetic demo data** and **simulated workflows**.
- MDR percentages displayed in the UI are **configurable prototype assumptions** and do not represent official Paytm commercial pricing.
- LLM reasoning enhances narrative clarity and synthesis; all mathematical figures originate exclusively from deterministic backend services.
