# GroundTruth AI — scoring methodology

**Date:** 24 November 2026 (competency directive, Phases B–G).
**Framework version:** `v1.0.0`. **Spec:** `docs/COMPETENCY_SPEC.md`.
**Framework:** `docs/COMPETENCY_FRAMEWORK.md`. **Interview:**
`docs/AI_INTERVIEW.md`.

> **Status of these numbers:** every weight, threshold and band below
> is an **initial configurable hypothesis**, chosen as a transparent
> starting point. None of it is a scientifically validated cut score.
> See `docs/RESEARCH_REFERENCES.md` for the design guidance the
> numbers lean on and the validation plan (recruiter assessments +
> job-performance outcomes) that would be needed to call them
> validated.

## 1. Interview question scoring (per question, 0–100)

Each answered question is scored on five dimensions, weighted:

| Dimension | Weight | What it measures |
|---|---|---|
| Technical correctness | 30 | Is the answer factually right? |
| Depth of understanding | 25 | Does it explain why, not just what? |
| Relevance | 15 | Does it answer the question asked? |
| Project / code evidence | 15 | Does it ground the claim in the candidate's own code or project? |
| Communication & clarity | 15 | Is it structured and readable? |

Per-question score = weighted sum of the five dimension scores
(0–100). Classification per question:

| Score | Label |
|---|---|
| 60–100 | Strong |
| 40–59 | Partial |
| 0–39 | Missed |

A **Partial** (40–59) answer is the only trigger for a follow-up
(at most one per interview — see `docs/AI_INTERVIEW.md`).

## 2. Coding evaluation scoring (per evaluation, 0–100)

The Lab evaluation weights five criteria:

| Criterion | Weight |
|---|---|
| Functional correctness | 30 |
| Code quality | 20 |
| Problem solving | 20 |
| Understanding | 15 |
| Testing | 15 |

Overall evaluation score = weighted sum (0–100). This is the `C`
source in the blend below.

## 3. Competency blend (per competency, 0–100)

```
S = C×0.50 + I×0.30 + E×0.20
```

- `C` — coding evaluation score for that competency (0–100).
- `I` — interview score for that competency (0–100), averaged over
  the questions targeting it.
- `E` — profile-evidence score for that competency (0–100), from
  verified skills, projects and coding-platform profiles.
- If a source is missing for a competency, it contributes nothing and
  the profile status records the gap (see §5) — a missing source is
  never silently replaced with 0 in a "Complete" profile.

Overall score = weight-averaged competency score, using the role's
competency weights (each role's weights sum to 100):

```
Overall = Σ (S_competency × weight) / Σ weight
```

## 4. Bands (L1–L4)

Applied to the overall score and to each per-competency score:

| Band | Range | Label |
|---|---|---|
| L1 | 0–39 | Needs Development |
| L2 | 40–59 | Developing |
| L3 | 60–79 | Job Ready |
| L4 | 80–100 | Strong |

## 5. Safeguards

- **Practical minimum (coding):** if the coding evaluation is below
  **40**, the profile is capped at **L2** and the status reads
  **"Practical Threshold Not Met"**, whatever the interview or
  evidence scores say. A candidate who cannot demonstrate working
  code is not labelled "Job Ready".
- **Missing sources → explicit status, never silent zeros:**
  - `Complete` — coding + interview + evidence all present.
  - `Incomplete` — interview or coding missing.
  - `Insufficient Evidence` — evidence missing or too little signal
    (e.g. the Phase G E2E profile: overall 69.38 / L3, status
    Insufficient Evidence, because the E2E candidate has no verified
    evidence rows).
  - `Not Assessed` — no sources at all.
- **No double-counting:** the same evidence row is used once per
  competency; the recompute is deterministic (same inputs → same
  result, verified by test).
- **Deterministic fallback:** when no live AI is configured, scoring
  runs on the deterministic mock provider and the result is labelled
  mock (`generationProvider: "mock"`, `evaluationProvider: "mock"`)
  in the report and the UI. A mock score is never presented as a live
  AI judgement.
- **Live-AI failure:** if the live LLM call fails mid-interview, the
  answer is kept with evaluation **pending** and **no score is
  substituted** (fail-loud, not fail-silent).
- **Draft vs final:** a draft profile (interview not finished) can be
  refreshed; a final profile is immutable (BEFORE UPDATE trigger).
- **Answer locking:** answers are insert-once; duplicate submit → 409.
  Scores cannot be edited after submission.

## 6. Audit fields (stored with every profile)

Stored in `competency_results`:

| Field | Purpose |
|---|---|
| `result` (JSONB) | Full profile: per-competency scores + weights, C/I/E breakdown, strengths, improvement areas, status, overall score, band. |
| `framework_version` | Framework the profile was computed against (v1.0.0). |
| `assessment_id` / `interview_id` / `evaluation_id` | The three source records. |
| `inputs_hash` | SHA-256 of the source snapshot — re-derive and compare at audit time. |
| `UNIQUE (assessment_id, framework_version)` | One profile per assessment per framework version. |

Interview reports (`interview_reports`) store per-question dimension
scores, the follow-up and its nesting, timers, and provider labels;
they are immutable (BEFORE UPDATE trigger) and read-only via
`GET /api/assessments/:id/interview/report` (404 until finished).

## 7. Worked example (Phase G E2E, 24 Nov 2026)

E2E candidate, Backend Engineer, mock scoring:

- Coding evaluation overall **76.7** (functional 100).
- Interview: Q1 Missed 33.85, Q2 Partial 48.65 → follow-up Missed
  36.75, Q4–Q8 Missed 36.75 each → interview score **36.34**.
- Competency blend → overall **69.38 / L3 (Job Ready)**,
  status **Insufficient Evidence** (no verified evidence rows).
- Recruiter chip renders "L3 Job Ready · Insufficient Evidence".

The example shows the blend working as designed: a strong coding
score lifts the profile even with a weak interview, but the missing
evidence is stated on the chip rather than hidden.
