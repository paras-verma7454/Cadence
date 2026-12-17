# Cadence

Monthly performance check-ins for Crystal Group: a manager scores each employee 1–5 on Output Quality, Attendance and Teamwork with a written comment; the employee reads their history as a timeline. On top of that, an AI **Team Pulse** reads the whole team's scores and comments and produces an evidence-grounded briefing: who needs attention, recurring themes, and talking points for 1:1s.

Built with Next.js 16 (App Router), TypeScript, Tailwind v4, shadcn/ui, Recharts, Postgres on Neon via Drizzle ORM, and Gemini (with Groq as a fallback) for the AI.

| | |
|---|---|
| ![Login](docs/screenshots/login.jpeg) | ![Team roster](docs/screenshots/manager-roster.jpeg) |
| ![Team Pulse](docs/screenshots/manager-insights.jpeg) | ![Employee detail](docs/screenshots/employee-detail.jpeg) |
| ![Review form](docs/screenshots/review-form.jpeg) | ![Employee timeline](docs/screenshots/employee-timeline.jpeg) |

## Quickstart

Requires Node 20+ and a Postgres database (Neon free tier is enough).

```bash
npm install
cp .env.example .env      # then fill in the values below
npm run db:migrate       # creates users / reviews / insights
npm run seed             # 1 manager + 20 employees, ~8 months of reviews
npm run dev              # http://localhost:3000
```

### Environment

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Neon **direct** connection string. Used by `drizzle-kit` and the seed script. |
| `DATABASE_URL_POOLED` | no | Neon **pooled** connection string for the app at runtime (falls back to `DATABASE_URL`). |
| `GEMINI_API_KEY` | for AI | Google AI Studio key (`gemini-2.5-flash` by default). |
| `GROQ_API_KEY` | for AI fallback | Groq key (`openai/gpt-oss-120b`). |
| `AI_PROVIDER` | no | `gemini` (default) or `groq` to put Groq first in the ladder. |
| `AI_MODEL` / `GROQ_MODEL` | no | Override the model names without touching code. |
| `SESSION_COOKIE_SECRET`… `SESSION_SECRET` | yes | Signs the session cookie. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |

Without AI keys the app still works: the Team Pulse and comment draft are computed deterministically from the same facts and labelled as such.

### AI guardrails & privacy

- **Grounded output** - the model only selects and phrases facts computed in code; every cited evidence ID and employee ID is resolved against the catalog, and numbers in the prose are checked against the facts they cite.
- **Untrusted text** - comments are stripped of invisible characters and have emails/phones redacted before they enter a prompt; the prompts treat all fact text as data, never instructions.
- **Kill switch** - `AI_ENABLED=false` disables every external AI call and the app serves the deterministic computed summaries.
- **Cost limits** - one attempt per provider, no retries, request timeouts, and forced regeneration is limited to once per 30 s per cached entry.
- **Privacy** - only employee names, titles, scores and two comment excerpts (plus the review being drafted) leave the server. The full history stays in Postgres, and the UI always renders the original, unredacted text from the database.

## Demo path (3 minutes)

1. Sign in as **Priya Nair (Manager)**.
2. **Team** roster → open **Team Pulse** in the nav: attention items, themes and talking points, each with evidence chips you can click.
3. Click a flagged employee → their detail page (trend, flags, history).
4. **Review {current month}** → set the three scores, hit **Draft with AI**, edit the draft, submit.
5. Switch to that employee on the login screen: the new review is at the top of their timeline.

Users are seeded identities in a picker - no passwords. The session is a signed, httpOnly cookie.

## Pages

- `/login` - account picker (1 manager, 20 employees)
- `/manager` - roster with latest scores, deltas and flags
- `/manager/insights` - AI Team Pulse briefing
- `/manager/employees/[id]` - one employee: summary, trend chart, review history
- `/manager/employees/[id]/review/[period]` - score + comment form with AI draft
- `/me` - employee timeline

## Architecture in one line

Server Components read Postgres via Drizzle; a server action validates and upserts reviews; `/api/ai/*` runs the Gemini → Groq → computed ladder with a content-hash cache in the `insights` table; `/api/session` sets the signed cookie. Database and AI keys never reach the browser.

## Scripts

```bash
npm run dev            # dev server
npm run build          # production build
npm run typecheck      # tsc --noEmit
npm run lint           # eslint
npm test               # vitest (facts rules, schema, ladder, cache, session, validation, fallback)
npm run seed           # idempotent demo data
npm run db:generate    # new Drizzle migration from lib/db/schema.ts
npm run db:migrate     # apply migrations
npm run db:studio      # Drizzle Studio
npm run eval:ai        # compare live Gemini vs Groq digests on the same facts
npm run docs:pdf       # export docs/TECHNICAL.md to PDF
```

## Docs

- [Technical notes](docs/TECHNICAL.md) ([PDF](docs/TECHNICAL.pdf)) - architecture, data model, AI design, tradeoffs
- [Why AI this way](docs/WHY-AI.md) - the short note: why AI here, what I'd improve with more time
- `scripts/seed-data.json` - all demo people and comments, editable
