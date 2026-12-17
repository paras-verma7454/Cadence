# Why AI the way it is

**The job.** With 20 people and months of scores, a manager's real problem isn't writing one comment — it's seeing the whole team at once. Nobody can hold 150 reviews in their head. So the main AI feature is a Team Pulse digest: it reads the computed facts across everyone and surfaces who needs attention, recurring themes in the comments, and talking points for 1:1s. The secondary feature drafts the comment field from the scores and the employee's recent history.

**Why it adds value instead of decoration.**
- Cross-employee synthesis is work a person literally can't do by hand at this scale. A "generate my comment" button alone would be a template with extra steps.
- The AI never invents numbers. Code computes every score, delta and flag first; the model only selects, connects and phrases, and must cite the fact IDs it used. Every claim in the UI shows its evidence chips, and a claim whose evidence doesn't resolve is rejected before it reaches the page.
- It fails honestly. Gemini → Groq → a computed summary in the same shape, with the provider labelled. The tool never shows an error box in place of a briefing.
- It deliberately does *not* produce an overall AI score or a sentiment number. That would sit next to three human scores with false authority and change nothing a manager does.

**What I'd improve with more time.**
1. Stream the digest so the first sentence appears immediately instead of after 2–4 s.
2. Add a number-diff guard on the prose (every number in the text must appear in a cited fact) and a small hand-labelled eval set, extended into `eval:ai` with prompt variants.
3. Let the draft learn each manager's voice from their past comments.
4. Cross-month follow-up tracking: did last month's attention items improve?

The short version: I used AI where it can see something a human can't, grounded it in facts the app already trusts, and made its failure mode a degraded summary rather than a broken page.
