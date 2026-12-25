# How vibe-debt compares

`vibe-debt` is not a replacement for a linter, a type checker, or a security
scanner. It answers a different question: **how much of this repository looks
like it was generated quickly and never reviewed?** This page explains where it
fits and when to reach for another tool instead.

## At a glance

| Tool type | Main question | Output | Runs offline | Typical use |
|---|---|---|---|---|
| **vibe-debt** | "How AI-flavored / unreviewed is this codebase?" | 0–100 score, A–F grade, per-rule findings, README badge | Yes, no model or network | Quick repo-level triage, PR trend checks, a visible badge |
| Linters / formatters (ESLint, Ruff, gofmt, …) | "Does this violate a style or correctness rule?" | Line-level diagnostics | Yes | Day-to-day code quality gates |
| Type checkers (tsc, mypy, …) | "Do the types line up?" | Type errors | Yes | Catching API/type mistakes |
| Security scanners (SAST, secret scanners, SCA) | "Is this exploitable or leaking secrets?" | Findings with severity/CWE | Usually | Security review and compliance |
| LLM-as-judge reviews | "Would a reviewer object to this?" | Free-form comments | No (usually) | Deeper design feedback |

## What vibe-debt measures that linters usually don't

The 16 rules target habits common in unreviewed generated code, not syntax
mistakes:

- **`silent-catch`** — swallowed exceptions (`catch {}`, bare `except: pass`).
- **`hallucinated-deps`** — imports of packages that appear in no manifest.
- **`phantom-abstractions`** — unused interfaces/types and scaffolding.
- **`copy-paste`** — repeated blocks pasted across files.
- **`llm-slop`** / **`comment-restating`** — chatbot phrasing, restating comments.
- **`generic-names`** — `result`, `result2`, `handleData2`.
- **`defensive-bloat`** — redundant null checks, JSON round-trip clones, `=== true`.
- **`deep-nesting`**, **`giant-function`**, **`leftover-todos`**, **`magic-numbers`**.

A linter can be configured to catch some of these individually, but vibe-debt
ships them as one zero-config, language-agnostic score across TypeScript,
JavaScript, Python, Go, Rust, Java, PHP, C#, and Ruby.

## Where vibe-debt is deliberately different

- **Heuristic, not proof.** A finding is a signal to look at the code, not a
  correctness verdict. Every rule is tuned to avoid flagging deliberate human
  idioms (Go doc comments, test exception handling, `try/except ImportError`
  shims, `catch (Exception ignored)`, `build.rs` prints, vendored assets).
- **Repo-level score + badge.** It turns findings into a 0–100 score, an A–F
  grade, and a shield you can embed in a README, so drift is visible over time.
- **Zero config by default.** You can tune weights, enable/disable rules, and
  set `failOn` in `.vibe-debt.json` or `package.json`, but no config file is
  required for a first run.
- **Zero model / zero network.** It never sends code anywhere and does not call
  an LLM; the same input produces the same score.

## What it does *not* replace

- Use **ESLint / Ruff / type checkers** to catch real bugs, unused imports,
  type errors, and style violations.
- Use **tests and review** to decide whether a hit is actually a problem.
- Use **SAST / secret scanners / dependency auditors** for security and supply-chain
  risk. `vibe-debt` is a hygiene and review-triage signal, not a security gate.

## Practical workflow

1. Run `npx vibe-debt` locally or in CI to get a baseline score.
2. Triage the top offenders with `npx vibe-debt -v`.
3. Fix high-signal rules first (`silent-catch`, `hallucinated-deps`), then tune
   noisy rules via `.vibe-debt.json`.
4. Gate PRs with `--fail-on` (for example `--fail-on C`) once the baseline is clean.
