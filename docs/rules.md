# Rule catalog & tuning guide

`vibe-debt` ships **16 rules**. Each one targets a specific habit LLM-generated code
falls into. This page documents what every rule catches, why it is an "AI tell",
which false positives to expect, and how to tune or disable it.

Run `npx vibe-debt explain <rule>` for the same text at any time.

## At a glance

| Rule | Severity | One-liner |
|---|:--:|---|
| `silent-catch` | high | `catch {}` that swallows failures |
| `hallucinated-deps` | high | imports of packages in no manifest |
| `dead-code` | medium | statements after `return`/`throw`/`break`/`continue` |
| `giant-function` | medium | functions over 150 lines |
| `copy-paste` | medium | identical blocks repeated across files |
| `phantom-abstractions` | medium | interfaces/types declared and never used |
| `loose-any` | medium | `any` on exported function signatures |
| `deep-nesting` | medium | six or more levels of nested blocks |
| `comment-restating` | low | comment paraphrasing the next line |
| `llm-slop` | low | chatbot vocabulary, disclaimers, emoji |
| `debug-logs` | low | dense leftover `console.log`/`print` |
| `generic-names` | low | `result` + `result2` + `handleData2` |
| `defensive-bloat` | low | `!== null && !== undefined`, JSON deep clones, `=== true` |
| `comment-flood` | low | comments outnumber code lines in a file |
| `leftover-todos` | low | piles of TODO/FIXME/HACK markers |
| `magic-numbers` | low | raw numeric literals for delays/bounds/thresholds |

---

## high severity

### `silent-catch` — Swallowed errors
`catch`/`except` blocks that swallow failures or merely log them. A classic LLM
pattern: wrap everything, report nothing.

**False positives:** re-throwing catches, `catch (Exception ignored)` idioms, and
catches documented with a comment are deliberately skipped. Test files are skipped
too (assertion code uses `try/except` on purpose).

### `hallucinated-deps` — Phantom imports
Imports of packages that exist in no manifest of this project. Models invent
plausible library names; the build breaks on day one.

**False positives:** node builtins (`node:fs`), relative paths (`./local`), and
packages present in any manifest are skipped. When no manifest is found at all the
rule stays silent rather than guessing.

---

## medium severity

### `dead-code` — Unreachable code
Statements after `return`/`throw`/`break`/`continue`. LLMs frequently leave these
behind when refactoring inside a function.

**False positives:** multi-line returns, Java expressions continued across lines,
Ruby modifier conditionals (`return if x.nil?`) are all recognised.

### `giant-function` — Mega-functions
Functions over 150 lines. Models happily generate 400-line `doEverything` handlers
that no human can review.

### `copy-paste` — Regurgicated blocks
Identical multi-line blocks repeated across the codebase — the same helper
re-pasted per file instead of extracted once. Stays silent when duplicated lines
are under 3% of the project, so tiny repos are not punished for boilerplate.

### `phantom-abstractions` — Phantom abstractions
Interfaces/types declared and never used, plus one-purpose
`Manager`/`Handler`/`Wrapper` scaffolding — architecture astronautics models
produce when asked for "clean code".

### `loose-any` — Untyped `any` surface
`any` punches a hole in the type system; exported functions that take or return
`any` force every caller to guess.

### `deep-nesting` — Deeply nested control flow
Six or more levels of nested blocks. Generated code loves to pile
`if`/`for`/`while`/`try` instead of early-returning.

---

## low severity

### `comment-restating` — Restating comments
A comment that merely paraphrases the code on the next line (`// increment counter`
over `counter++`). LLMs love these; they add noise and rot instantly.

**False positives:** Go doc comments (which must open with the declared name) and
Rust `///` docs above item declarations are honoured.

### `llm-slop` — LLM tells
Chatbot vocabulary ("Certainly!", "in a real app…"), disclaimers, and emoji
decorations — fingerprints of copy-pasted model output.

### `debug-logs` — Leftover debug output
High density of `console.log`/`print` statements — the debug session was never
cleaned up before shipping. Benchmarks, `examples/`, Rust `build.rs` and vendored
assets are skipped.

### `generic-names` — Numbered clones
Identifiers like `result` + `result2`: when the model needed a second variable it
just appended a digit. Symmetric numbered pairs (`set1`/`set2`) and doc-comment
examples are not flagged.

### `defensive-bloat` — Cargo-cult guards
Redundant defensive noise models emit by reflex: `!== null && !== undefined`,
`JSON.parse(JSON.stringify(x))` deep clones, `=== true`. Text inside string
literals is ignored.

### `comment-flood` — Wall of comments
Files where comment lines outnumber code lines. Volume of prose is not
documentation.

### `leftover-todos` — TODO/FIXME markers
A pile of TODO/FIXME/HACK notes is a tell-tale sign of generated code shipped
before it was finished.

### `magic-numbers` — Hardcoded magic literals
Raw numbers for delays, bounds, dimensions and thresholds — the kind of constant
an AI drops inline instead of naming it.

---

## Tuning

### Per-rule switch

Create `.vibe-debt.json` at the project root (or a `vibe-debt` field in
`package.json`):

```json
{
  "rules": {
    "silent-catch": { "enabled": false }
  },
  "only": ["silent-catch", "dead-code"],
  "exclude": ["generated/", "vendor/"]
}
```

- `rules.<id>.enabled` — turn a rule off entirely.
- `only` — restrict the scan to a subset of rules.
- `exclude` — path substrings to skip.

Rules still respect `--only`, `vibe-debt-ignore` comments, and the per-rule
`--exclude` globs.

### Silence a single line

```ts
try { risky() } catch (e) {} // vibe-debt-ignore silent-catch
```

```ts
// vibe-debt-ignore-next-line llm-slop
const label = "Certainly! Processing your request"
```

A bare `// vibe-debt-ignore` suppresses every rule on that line.

### Choosing a CI gate

Start loose and ratchet down. A good progression is `--fail-on 60` → `45` → `30`.

```yaml
- run: npx vibe-debt . --exclude test/fixtures --fail-on 30 --top 5
```

`--fail-on` accepts a score (`30`) or a grade (`C`). Remember the tool scans your
tests too — exclude fixture directories so synthetic slop does not count against you.

## Calibration

Scores are not absolute truths. `vibe-debt` is a signal generator, not a judge:
grade the *trend* of a repository over time rather than comparing two unrelated
codebases. See the "Is the score honest?" section in the README for how it was
calibrated against real code.
