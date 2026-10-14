# vibe-debt

[![CI](https://github.com/xuange-hu/vibe-debt/actions/workflows/ci.yml/badge.svg)](https://github.com/xuange-hu/vibe-debt/actions/workflows/ci.yml)
[![badge](https://github.com/xuange-hu/vibe-debt/actions/workflows/badge.yml/badge.svg)](https://github.com/xuange-hu/vibe-debt/actions/workflows/badge.yml)
[![npm version](https://img.shields.io/npm/v/vibe-debt?color=blue)](https://www.npmjs.com/package/vibe-debt)
[![npm downloads](https://img.shields.io/npm/dm/vibe-debt?color=informational)](https://www.npmjs.com/package/vibe-debt)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![vibe-debt](.github/vibe-debt.svg)

> **How much of your codebase was typed by a machine?**

`vibe-debt` measures the *AI flavor* of any repository — the particular brand of code debt that LLM-generated code leaves behind: swallowed errors, phantom imports, `result2`, comments that restate the code, and helpers pasted six times. It runs with zero config, scores you **0–100 with an A–F grade**, and hands you a README badge to brag (or weep) with.

```
npx vibe-debt
```

No install. No account. It finishes a 15,000-line repo in about 0.2 seconds. Zero config gets you a great score, but if you want to tune it, a single `.vibe-debt.json` turns the knobs.

---

## Sample output

```
  vibe-debt · ~/projects/afternoon-of-vibe-coding
  3 files scanned · 0.1 kloc of real code

  ◉ 100 /100  ██████████  F — the agent wrote this alone

  Rule breakdown
  ● llm-slop                   5  ▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮
  ● silent-catch               4  ▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮▮
  ● hallucinated-deps          3  ▮▮▮▮▮▮▮▮▮▮
  ● phantom-abstractions       2  ▮▮▮▮▮▮▮▮▮
  ● comment-restating          2  ▮▮▮▮▮▮▮▮▮
  ● defensive-bloat            2  ▮▮▮▮▮▮▮▮▮
  ● dead-code                  1  ▮▮▮
  ● debug-logs                 1  ▮▮▮
  ● generic-names              1  ▮▮▮

  Top offenders
    16 × src/userRouter.ts
     3 × src/pipeline.py
     2 × src/orderRouter.ts
```

## The grades

| Grade | Score | Verdict |
|:---:|:---:|---|
| **A** | 0–14 | human-grade |
| **B** | 15–34 | mostly clean |
| **C** | 35–54 | ai-flavored |
| **D** | 55–74 | vibe-coded |
| **F** | 75–100 | the agent wrote this alone |

### Is the score honest? Calibrate it against real code.

vibe-debt was tuned against mature, human-written open-source projects — not against vibes ( pun intended ):

| Repository | Language | Score | Grade |
|---|---|:---:|:---:|
| expressjs/express | JS | 5 | A |
| pallets/flask | Python | 0 | A |
| gin-gonic/gin | Go | 15 | B |
| BurntSushi/ripgrep | Rust | 15 | B |
| google/gson | Java | 4 | A |
| jekyll/jekyll | Ruby | 2 | A |
| PHPMailer/PHPMailer | PHP | 1 | A |
| mono/cecil | C# | 14 | A |
| *vibe-debt, scanning itself* | TS | 0 | A |
| an AI-generated slop project | TS+Py | 100 | F |

It also declines to flag things humans do on purpose: Go doc-comment and rustdoc conventions, deliberate exception handling in tests, `try/except ImportError` shims, `catch (Exception ignored)`, cargo `build.rs` protocol prints, benchmark and vendored-asset directories. False positives on good code are how a tool like this dies, so every rule has a negative-test suite.

## What it detects — 16 rules

Run `npx vibe-debt explain <rule>` for details on any of them, or read the full [rule catalog & tuning guide](docs/rules.md).

| Rule | Severity | What it catches |
|---|:---:|---|
| `silent-catch` | high | `catch {}` that swallows failures — wrap everything, report nothing |
| `hallucinated-deps` | high | imports of packages that exist in no `package.json` / `requirements.txt` — the model invented them |
| `dead-code` | medium | statements after `return`/`throw` — leftovers from in-function refactors |
| `giant-function` | medium | functions over 150 lines; the 400-line `doEverything` handler |
| `copy-paste` | medium | identical 6-line blocks repeated across files — regurgitation, not reuse |
| `phantom-abstractions` | medium | unused interfaces and single-purpose `Manager`/`Handler`/`Wrapper` scaffolding |
| `comment-restating` | low | `// increment counter` above `counter++` |
| `llm-slop` | low | "in a real app…", "certainly!", emoji logs — fingerprints of model output |
| `debug-logs` | low | console.log/print density of a debug session that shipped |
| `generic-names` | low | `result`, `result2`, `handleData2` — the digit-append naming strategy |
| `defensive-bloat` | low | `!== null && !== undefined`, JSON round-trip deep clones, `=== true` |
| `comment-flood` | low | files where comments outnumber code — JSDoc on every one-line getter |
| `loose-any` | medium | `any` types and untyped exported function signatures — holes in the type system |
| `leftover-todos` | low | swarms of `TODO`/`FIXME`/`HACK` markers — generated code shipped before it was finished |
| `magic-numbers` | low | hardcoded delays, bounds, dimensions and thresholds left inline instead of named |
| `deep-nesting` | medium | six or more levels of nested blocks — the "pile on the `if`" anti-pattern |

**Languages:** TypeScript, JavaScript, Python, Go, Rust, Java, PHP, C#, Ruby. Monorepos work: nested `package.json` manifests are resolved per-directory, and `.gitignore` is respected (binary and oversized files are skipped automatically).

## Configuration

Zero-config by default. Drop a `.vibe-debt.json` in your repo root (or a `"vibe-debt"` field in `package.json`) to tune it:

```jsonc
{
  "rules": {
    "silent-catch": { "enabled": false },          // turn a rule off entirely
    "llm-slop": { "weight": 2.0 },                 // reweight a rule (0 .. n)
    "magic-numbers": { "enabled": true, "weight": 0.8 }
  },
  "maxFileBytes": 256000,                          // skip files larger than this (default 512 KiB)
  "failOn": "C",                                   // default CI threshold (overridden by --fail-on)
  "only": ["silent-catch", "dead-code"]             // restrict the scan to a subset
}
```

- Resolution order: the `"vibe-debt"` field in `package.json`, then `.vibe-debt.json` (wins).
- Use `--config path/to/file.json` to load an explicit file instead.
- Rules still respect `--only`, `vibe-debt-ignore`, and the per-rule `--exclude` globs.

See [docs/rules.md](docs/rules.md) for the full catalog and a tuning guide, and [docs/comparison.md](docs/comparison.md) for how this differs from ESLint/StarCoder/etc.

## Usage

```bash
npx vibe-debt                    # score the current directory
npx vibe-debt path/to/repo       # score somewhere else
npx vibe-debt -v                 # every finding, grouped by rule
npx vibe-debt --json             # machine-readable report (stable schema, see docs/rules.md)
npx vibe-debt --config .vibe-debt.json   # load an explicit config file
npx vibe-debt --badge badge.svg  # write a shields-style SVG
npx vibe-debt --fail-on C        # exit 1 if grade is C or worse (or --fail-on 40)
npx vibe-debt explain            # list all rules
npx vibe-debt grade ./repo       # just the letter grade
```

### CI gate

```yaml
- name: Don't ship pure vibes
  uses: xuange-hu/vibe-debt@v1
  with:
    fail-on: 'C'          # fail the build at grade C or worse
    badge: .github/vibe-debt.svg
```

Or with a plain script step: `npx vibe-debt . --fail-on 40`.

### Badge

```
npx vibe-debt --badge .github/vibe-debt.svg
```

```markdown
![vibe-debt](.github/vibe-debt.svg)
```

The color scales from green (grade A) to red (F), because a badge you're ashamed of is a badge people notice.

### Silence a line

The tool is a heuristic, and heuristics make mistakes. When it's wrong:

```ts
do { x() } while (!x)  // vibe-debt-ignore defensive-bloat
```

- `// vibe-debt-ignore [rule,rule]` — suppress on this line
- `// vibe-debt-ignore-next-line rule` — suppress on the next line
- Works in every supported language (any comment style), including `#` for Python

## How scoring works

Each finding contributes `weight × severity × confidence`. The total penalty is normalized by `√kloc` (so a 200-line script isn't executed for having one bad function) and pushed through a saturating curve:

```
score = 100 × (1 − e^(−penalty / √kloc / 12))
```

Density, not volume: a small file that is *pure* slop scores higher than a big repo with a few problems. Grade bands are tuned so that mature human-written OSS lands in A–B and agent-only codebases land in F.

vibe-debt is not a linter. It will not tell you your code is *wrong* — ESLint and your type checker have that job. It tells you what fraction of it reads like it was never actually read by a human.

## Development

```bash
npm ci
npm run build      # tsup → dist/index.js
npm test           # vitest: rule, config, robustness & JSON-schema tests
npm run typecheck
```

Adding a rule is one file in `src/rules/` plus a registry entry — see `src/rules/define.ts`. The project dogfoods itself in CI (the `dogfood` job must stay grade A/B).

## Star history rationale, in one paragraph

Half of the code written in 2026 was typed by something that has never run it. We have tools for bugs, and tools for style, but no mirror for *this*. If `vibe-debt` makes one maintainer paste a grade onto their README and one junior notice their router scored an F — it did its job.

## License

MIT
