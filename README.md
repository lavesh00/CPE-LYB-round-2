# CPE · Circular Plastics Exchange

LYB Mumbai Hackathon 2026, Round 2, Problem Statement 1 (Ending Plastic Waste). Team DataDevs, MPSTME.

A web platform that connects plastic waste **generators**, **collectors** and **recyclers** for the fictional Plant X.
Core idea: **Claim → Verify → Credit**. The AI type and the generator's weight are claims; the collector's weigh-in and the recycler's intake verify them; impact and reward points count only recycler-verified kilograms.

> Plant X is fictional. All organisations, people and records are fictional sample data created by the team.

## What works

| LYB expectation | Where |
|---|---|
| Separate logins (generator, collector, recycler, plus admin) | Register/login, role-guarded API and routes |
| Photo → plastic type with confidence | Generator → New listing: upload or take a photo; Gemini Vision with review gate below 80% and manual fallback |
| Match by type, quantity, location | Explainable 0–100 score with exclusion reasons; recycler minimum lot and pooling |
| Schedule pickups, track to recycled | Accept → schedule → weigh → QR batch → dispatch → intake → recycled, with audit trail |
| Impact dashboard with CO₂ estimate | Admin → Impact (by type, area, month; filters; CO₂ table with sources) |
| Bonus: rewards, QR custody | Points on verified kg only; public `/trace/<token>` page |

## Run it (one machine, no Docker)

Requires Node 20+.

```bash
cd server && npm install && cp .env.example .env
```
Set `JWT_SECRET` in `server/.env` (any random 32+ characters) and, optionally, `GEMINI_API_KEY` (`GEMINI_API_KEYS=key1,key2` adds quota).

```bash
cd web && npm install && npm run build
```
```bash
cd server && npm run build && npm start
```
Open http://localhost:3000 (a landing page, then one-click demo sign-ins). The fictional dataset loads automatically on first start. Reset any time with **Admin → Operations → Reset demo data** or `npm run seed` in `server/`.

Development mode: `npm run start:dev` in `server/` and `npm run dev` in `web/` (http://localhost:5173, API proxied).

### Demo accounts (fictional, password `Demo@1234`)

| Role | Email |
|---|---|
| Generator | meadows@cpe.test |
| Collector | ecoloop@cpe.test |
| Recycler | plantx@cpe.test |
| Admin | admin@cpe.test |

## Architecture

```mermaid
flowchart LR
  W[React web app<br/>4 role workspaces] -->|HTTPS + JWT| A[NestJS API]
  A --> AU[Auth + RBAC]
  A --> CL[Classification] -->|image only| G[Gemini Vision]
  A --> M[Matching: pure scoring]
  A --> L[Lifecycle state machine + audit]
  A --> B[Batches + QR custody]
  A --> I[Impact + CO2]
  A --> DB[(SQLite / PostgreSQL)]
  A --> FS[(Private photo store)]
```

- `server/src/exchange/lifecycle.ts`: the only place status transitions are defined.
- `server/src/exchange/matching.ts`: deterministic matching (hard filters + 50/20/20/10 score).
- `server/src/impact/impact.calc.ts`: every dashboard number, derived from records.
- `server/src/classification/`: Gemini adapter, output validation, review rule.

## CO₂ methodology

CO₂e avoided = Σ (recycler-verified kg × factor for the verified type). Factors are avoided emissions of recycling vs landfilling from US EPA WARM v15 (May 2019), Exhibit 5-3: PET 1.29 and HDPE 0.96 kg CO₂e/kg. WARM gives no recycling factor for PP, LDPE, PS or PVC, so those kilograms are excluded from the estimate rather than guessed. Factors are editable by the admin, and every change is audited.

## Tests

```bash
cd server && npm test && npm run test:e2e && npm run lint
```
36 unit tests (matching, lifecycle, AI validation and model fallback, impact maths) and 21 end-to-end API tests (full journey, role enforcement, AI failure paths, exceptions).

`npm run ai:check` confirms the configured Gemini model exists for your key. `npm run ai:eval` runs the model on the labelled photos in `samples/photos/` and writes `docs/ai-evaluation.md`. Both use the live API.

## AI quota and reliability

Gemini free-tier quota is counted per model and per key, and preview models are sometimes overloaded (HTTP 503). The server therefore does not depend on a single model:

- `GEMINI_MODELS` is an ordered fallback chain (fast `gemini-3.5-flash-lite` first). `GEMINI_API_KEYS` accepts several keys, which adds quota.
- A model that reports quota is skipped for 45 seconds; a temporary 503 or timeout is retried with a short backoff. At most two photos are sent at once.
- Answers are cached by image hash. `server/demo-cache/` ships real answers for the sample photos in `samples/photos/`, so the demo photo is instant and never needs quota. Cached answers are always labelled "cached" in the UI.
- If every model fails, the app says "AI unavailable" and the person chooses the type (with a "Try AI again" button). It never shows an invented result.

`npm run ai:check` shows which models your key can use. `npm run ai:eval` re-measures accuracy and refreshes the demo cache.

## Deploy

The repository includes a `Dockerfile` (API and web app in one container) and a Render blueprint.

**Render (free tier)**
1. Push this repository to GitHub.
2. In Render: **New → Blueprint**, choose the repository. `render.yaml` creates the service and generates `JWT_SECRET` for you.
3. When prompted, set `GEMINI_API_KEY` (or add it later under **Environment**).
4. Open the service URL. The fictional dataset loads on first start.

Notes: Render's free tier sleeps after about 15 minutes idle (the first request then takes up to a minute), and its disk is ephemeral, so data resets on restart and the demo data is simply reloaded. Open the site once before presenting. Use **Admin → Operations → Reset demo data** between runs.

**Any Docker host**
```bash
docker build -t cpe .
docker run -p 3000:3000 -e JWT_SECRET=<32+ random chars> -e GEMINI_API_KEY=<key> cpe
```
Behind a reverse proxy set `TRUST_PROXY=1` so rate limits use the real client address. The camera needs HTTPS (or `localhost`); hosted platforms provide it.

## Generative AI declaration

Use of generative AI: Claude was used to pressure-test our reasoning and help in building the prototype. Our team made every technical assumption and owns the decision. All plant figures are fictional, as set in the challenge brief.

In the product, Google Gemini Vision suggests the plastic type from a photo. Matching, status changes, weights, rewards and CO₂ are deterministic rules, not AI.

## Known limitations

- Schema auto-sync instead of migrations; SQLite is single-writer (PostgreSQL by setting `DB_TYPE=postgres`).
- Map tiles need internet; markers and matching work without them.
- CO₂ factors are US averages; India-specific factors would replace them in a pilot.
- AI accuracy figures shown for seed records are fictional. Live accuracy builds up as recyclers verify real classifications.

Third-party licences are listed in `LICENSE`.
