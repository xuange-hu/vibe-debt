# Contributing

vibe-debt is a CLI that scores AI-generated code on maintainability risk. A change is judged by
whether it makes the score *more explainable*, not just *more strict*.

## Setup

```bash
git clone https://github.com/xuange-hu/vibe-debt && cd vibe-debt
npm install
npm test          # vitest
npm run lint      # eslint / tsc --noEmit
npm run build     # tsup
```

## Where things live

- `src/rules/` — each rule is one module returning a structured finding.
- `test/` — one test file per rule, with a fixture.
- `src/core/` — scoring/threshold logic (also tested separately).

## Rules

- **Every rule needs a fixture and a passing test.** A rule without a test will not be merged.
- New rules report a structured object (location, reason, weight), not a string. The dogfood
  gate (`npm run dogfood -- --fail-on 30`) runs the scorer against this repo itself in CI.
- Run `npm run lint` and `npm run build` before opening a PR; both are CI gates.

## Pull requests

Describe the rule, the metric it captures, and the test that exercises it. A PR that makes the
self-scan score move should say which finding changed.
