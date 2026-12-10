# app-suite/docs

Documents that **must be true of the code at this commit** live here, so a spec and the
implementation it governs version atomically and land in the same commit. This is the
workspace rule from `../../CLAUDE.md`, and the reason the Chip Away build spec sits at
`games/chip-away/docs/build-spec.md` rather than in `artifacts/`.

**Goes here:** implementation specs, data-model and schema references, API contracts,
analyzer rule definitions with their thresholds, phase signoffs — anything that goes stale
the moment the code changes.

**Stays an artifact** under `../../artifacts/`, on the dashboard: plans, roadmaps, designs,
charters, reports, revenue models. These inform the code but do not change with it.

A doc that lives here can still be a registered dashboard artifact. Register it with the
`create-artifact` skill, passing `--type` explicitly — the script infers type from the
parent folder, and `docs` is not one of `plans|reports|designs`:

```bash
node ../../scripts/new-artifact.mjs app-suite/docs/some-spec.md --type plans --project "Ledgerline" --desc "…"
```

Then verify with `node ../../scripts/check-artifacts.mjs`.

## Current contents

- **`edgeline-spec.md`** — the Edgeline build specification: the Elasticsearch index catalog,
  the odds-math, staking and detection algorithms with their golden-test numbers, module
  contracts, the HTTP API and Discord/UI specs, the phase checklists, and the §16 prohibitions —
  first among them that the system recommends bets and never places them. Registered on the
  dashboard; its companion plan artifact is
  `../../artifacts/plans/sports-betting-intel-system-plan.md`. Moved here from `artifacts/plans/`
  on 2026-09-03, once `new-artifact.mjs --moved-from` could retire the old registration.
- **`ledgerline-spec.md`** — the Ledgerline build specification: Nx layout and
  module-boundary tags, HTTP API, LLM provider seam, parse-to-analyze pipeline, SQLite schema,
  merchant normalization chain, the nine analyzer rules with their thresholds, and the
  page-level UI contract. Registered on the dashboard; its companion plan artifact is
  `../../artifacts/plans/ledgerline-design.md`.
- **`fit-for-the-realm-spec.md`** — the Fit for the Realm build specification: the shared SQLite
  port extraction, the SQLite schema, bodyweight ladders, the offer, rotation and scaling
  rules, the power and conditioning formulas, the hourly idle simulation, drops and tempering,
  weeks and unlocks, the screens, phase checklists, §14 prohibitions and golden tests.
  Registered on the dashboard; its companion concept artifact is
  `../../artifacts/plans/fit-for-the-realm-concept.md`. Written 2026-12-09; Phase 0 landed
  2026-12-10.
- **`meal-planner-spec.md`** — the Meal Planner build specification: the SQLite schema,
  nutrition and unit rules, the planner algorithm with its golden-test numbers, the
  ingredient parser and product matcher, the four screens, the phase checklists and the
  §13 prohibitions (first among them: no LLM calls). Registered on the dashboard; its
  companion plan artifact is `../../artifacts/plans/pantry-meal-planner-design.md`. Moved
  here from `artifacts/plans/` on 2026-09-27, as implementation began.
- **`portfolio-check.md`** — Portfolio Check's method: the fee-schedule conventions, the
  projection and break-even math, the look-back, the localStorage-only storage decision, and
  the hard limits (no timing signals, no brokerage logins, no advice). Registered on the
  dashboard under "Portfolio Check".
- **`statement-parsing.md`** — implementation notes for the CSV ingest path: the
  format-profile schema, the `parse-statement` CLI, how to add a bank, the five places the
  code deliberately departs from the spec, and what has and has not been validated against a
  real statement. Not yet registered on the dashboard.

## Why the Ledgerline design was split

An earlier note here provisionally kept that design whole as a plan artifact, on the grounds
that no code exists in this repo yet for a spec to version against, and proposed splitting
§3–§7 out once v0.1 scaffolds Nx. **That call was overturned on 2026-08-03** during an
adversarial audit of the design, and the split happened then. The reasoning, in full, is in §3
of the plan artifact; in short:

- The rule sorts documents **by kind, not by whether the code exists yet**. A schema, an
  ESLint `depConstraints` block and nine numeric analyzer thresholds are true-or-false of an
  implementation the moment one exists — and this README's own "goes here" list names exactly
  those things.
- This repo has **zero commits**, so moving now lands the spec in the initial commit — the
  cleanest atomic landing available. Deferring would leave the commits that scaffold Nx,
  define the tags and write the first migrations governed by a document in a different
  repository, which is the window the rule exists to close.
- The cost of a cross-repo move only grows. The document is quiet and the target repo is empty
  today; neither will be true again.
