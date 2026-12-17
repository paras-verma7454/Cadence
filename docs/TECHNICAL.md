# Cadence — Technical Notes

**What it is.** Crystal Group's monthly check-ins. A manager scores each employee 1–5 on Output Quality, Attendance and Teamwork with a written comment; the employee reads their history as a timeline. One row per employee-month. Team Pulse reads all recorded history, or a snapshot as of any reviewed month.

**Stack.** Next.js 16 (App Router) · TypeScript (strict) · Tailwind v4 · shadcn/ui · Recharts · Neon Postgres via Drizzle · Vercel. The brief lists Supabase; Neon is the same managed Postgres, the schema is plain SQL, and no Supabase-specific APIs are used, so it ports unchanged.

**Architecture**

```mermaid
flowchart TB
  B[Browser] --> N
  subgraph N[Next.js on Vercel]
    SC[Server Components<br/>read Postgres]
    SA[Server action<br/>validated review upsert]
    AI[/api/ai/*<br/>Gemini → Groq → computed]
    SE[/api/session<br/>signed httpOnly cookie]
  end
  SC --> DB[(Neon Postgres)]
  AI --> LLM[Gemini / Groq]
```

![Team Pulse: the AI briefing, every claim carrying evidence chips](screenshots/team-pulse.jpeg)

**Data model.** `users (id, name, role, title)` · `reviews (employee_id, period 'YYYY-MM', output_quality, attendance, teamwork, comment, created_by, created_at, updated_at)`, `unique(employee_id, period)`, 1–5 checks · `insights (kind, cache_key unique, payload jsonb, provider, model)`.

**Trust boundary.** No auth system, by design. The session cookie is HMAC-signed and `httpOnly`, and the role is re-read from the database on every request, so editing the cookie does not make anyone a manager. Keys live only in server code; RLS is enabled with no policies, so a leaked key without `BYPASSRLS` reads nothing.

**AI design.** Grounded, not decorative:

1. **Facts first.** A deterministic layer computes every score, delta and rule flag (`declining`, `sudden_drop`, `top_performer`, …) plus comment excerpts, each with a stable ID.
2. **Constrained generation.** Gemini (`responseSchema`) writes the digest from those facts only.
3. **Validation.** Zod re-checks the shape and every cited evidence ID and employee ID is resolved against the catalog. Structural slips are repaired; invented content is rejected.
4. **Degradation ladder.** Gemini → Groq → computed summary, one attempt each, failing over only on technical failure. The provider is stored and labelled.
5. **Content-hash cache.** `sha256(kind + prompt version + facts JSON)`: any new or edited review invalidates the digest automatically.
6. **Guardrails.** Comments are sanitized and PII-redacted before prompting and treated as data, never instructions; prose numbers must trace to cited evidence (strict for attention, logged elsewhere); `AI_ENABLED=false` kills providers; regenerate is cooled down; calls are audit-logged.

**Why AI this way.** A manager's real problem isn't writing one comment — it's holding 150 reviews in their head — so the main feature synthesises across people: attention, recurring themes, 1:1 questions. That is work nobody can do by hand at this scale. Because the numbers come from code rather than the model, the AI can be wrong in wording but never in arithmetic. And it fails honestly: a computed briefing in the same shape, never an error box. It deliberately produces no AI overall score or sentiment number, which would sit beside three human scores with false authority.

**What I'd improve with more time.** Stream the digest so the first sentence appears immediately; add a hand-labelled eval set; let the draft learn each manager's voice from their past comments; track whether last month's attention items actually improved.

**Testing.** Vitest covers the facts rules, seed invariants, schema, grounding, prompt hygiene, provider order, ladder failover, cache, the insight engine, snapshots and sessions. `npm run eval:ai` compares live providers.
