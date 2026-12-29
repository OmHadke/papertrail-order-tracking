# PaperTrail Order Tracking

An internal operations dashboard and customer status portal for PaperTrail, built with **Next.js (App Router)**, **TypeScript**, **Prisma**, **SQLite**, **Tailwind CSS**, and **Vitest**.

- **Live Demo:** https://papertrail-order-tracking.onrender.com/ *(Hosted on Render's free tier: the service sleeps after inactivity so the first load may take ~30–60s, and the SQLite database resets to the seeded sample data on restart.)*

---

## How to Run (3 Commands)

```bash
npm install
npm run setup   # pushes Prisma schema to SQLite and seeds orders.json
npm run dev     # starts the app at http://localhost:3000
```

Run automated tests:

```bash
npm test
```

> **Simulated Today:** `2027-01-11` (Monday). You can change this in one place in `src/lib/config.ts` (`DEFAULT_TODAY`) or by setting `APP_TODAY=YYYY-MM-DD`.

---

## Choices Made on Unclear Rules & Untidy Data

1. **Weekend `receivedOn` (`PT-1006` on Saturday `2027-01-02`):** The rule states "Day 1 is the first working day after the order is received." Stepping day-by-day and counting only Mon–Fri naturally makes Monday `2027-01-04` Day 1, so `POLICE_CERT` (10 working days) is due `2027-01-15`.
2. **Mixed-case & whitespace email (`PT-1003` `"Mei.Tanaka@Example.com "`):** Emails are normalized (`trim().toLowerCase()`) during seeding and on customer status lookup, and order references are trimmed and uppercased.
3. **Duplicate customer orders (`PT-1007` and `PT-1008`):** Both belong to Priya Nair for Fingerprinting on `2027-01-08` with different references. Kept both as distinct orders since `reference` is the unique identifier.
4. **Legacy `ON_HOLD` without `holdReason` (`PT-1009`):** `PT-1009` starts `ON_HOLD` with `holdReason: null`. The seed script allows this legacy state and the UI displays `(No reason recorded)`, while the API strictly requires a non-empty `holdReason` for any new hold.
5. **Customer Status Page privacy:** Customers see their stage, a plain-English status message, 5-step progress, and expected date (hidden when `ON_HOLD` or late so we don't show a misleading past date). Internal `holdReason` notes, operator names, and audit history are **not** exposed to customers.
6. **History timestamps:** `OrderEvent.createdAt` records the real wall-clock timestamp of when the operator made the change, while `stageSince` uses the simulated `today` date (`2027-01-11`).

---

## Part 2: "9 AM Top 10 Queue" (Open Problem)

**How it picks & why:**  
The **9 AM Top 10 Queue** (`pickTopOrders` in `src/lib/domain.ts`) filters out `DELIVERED` orders and ranks open orders by:
1. **Actionability:** Active orders come before `ON_HOLD` orders, because on-hold orders are blocked waiting on external/customer input.
2. **Effective deadline:** `min(slaDueDate, neededBy)` when `neededBy` is set, otherwise `slaDueDate`. This ensures orders like `PT-1011` (customer needs it Jan 14, SLA is Jan 22) aren't missed.
3. **Tie-breaker:** Longest time waiting in the current stage (`stageSince`).

**One case where it would pick badly:**  
An `ON_HOLD` order that has been stuck for weeks (e.g., `PT-1009`, on hold since `2026-12-29`) is pushed below all active orders—it appears 10th in the sample data, and drops off the list once 10 or more active orders exist, so the team might never follow up to unblock it.

**What I'd ask the operations lead before building more:**  
"Do you want `ON_HOLD` orders older than N days to resurface in your morning queue for follow-up, and do all stages take roughly the same effort or should quick wins (like `ISSUED` → `DELIVERED`) be weighted differently?"

---

## New Tool Learned: Prisma

- **How I learned it:** Read the Prisma + SQLite quickstart and schema reference, then modeled `Order` and `OrderEvent` with a one-to-many relation in `prisma/schema.prisma`.
- **One thing that confused me:** Understanding that `prisma db push` updates the SQLite schema directly without creating migration files, whereas `prisma migrate dev` tracks migration history—and that `prisma/seed.ts` needed relative imports (`../src/lib/domain`) rather than Next.js `@/` path aliases when run via `tsx`.

---

## How I Used AI

- **What it did:** Scaffolded the Next.js app, Prisma schema, domain logic, API routes, Vitest tests, and Tailwind UI.
- **What I checked:** Verified working-day math against calendar dates for Jan 2027, tested API validation rules (empty hold reason, advancing `ON_HOLD`/`DELIVERED`), and checked customer status privacy.
- **One thing it got wrong / I changed:** Initially `prisma/seed.ts` used `../lib/domain` instead of `../src/lib/domain`, which failed when executed with `tsx`; fixed the import path and verified seeding.

---

## Unfinished & Next Steps (~5 hours spent)

- **Next steps:** Add pagination/search for 40+ orders, surface stale `ON_HOLD` orders in the Top 10 queue, and add API integration tests alongside the unit tests.
