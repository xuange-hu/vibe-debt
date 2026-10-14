import { defineRule, mk, isTestFile } from './define'
import { scrubLine, isCommentLine } from '../core/utils'
import type { Finding, RuleContext } from '../core/types'

// Hardcoded literals in positions where a named constant belongs.
// Each pattern captures nothing meaningful; we just test and report the line.
const PATTERNS: { re: RegExp; why: string }[] = [
  // delays handed to timers, written as raw numbers instead of named constants
  { re: /\b(?:setTimeout|setInterval)\s*\([^,)]*,\s*(\d{2,})\s*\)/, why: 'Hardcoded timeout/interval delay' },
  // bounds passed to slice-family string/array calls
  { re: /\.(?:slice|substring|splice)\s*\([^,)]*,\s*(\d{1,})\s*\)/, why: 'Hardcoded slice/substring bound' },
  // geometry / spacing literals assigned inline (CSS-ish object/style props)
  {
    re: /\b(?:width|height|margin|padding|top|left|right|bottom|maxWidth|maxHeight|fontSize|lineHeight|borderRadius|radius|gap|zIndex)\s*:\s*(\d{2,})\b/,
    why: 'Hardcoded layout/dimension literal',
  },
  // bare threshold comparisons against a big literal
  { re: /(?:[<>]=?)\s*(\d{3,})\b/, why: 'Hardcoded threshold literal' },
]

export const magicNumbers = defineRule(
  'magic-numbers',
  'Hardcoded magic literals',
  'Raw numbers for delays, bounds, dimensions and thresholds — the kind of constant an AI drops inline instead of naming it.',
  'low',
  0.5,
  (ctx) => {
    const out: Finding[] = []
    if (isTestFile(ctx.relPath)) return out
    const hits: { line: number; why: string }[] = []
    for (let i = 0; i < ctx.lines.length; i++) {
      const raw = ctx.lines[i] ?? ''
      if (isCommentLine(raw, ctx.language)) continue
      const code = scrubLine(raw)
      for (const { re, why } of PATTERNS) {
        if (re.test(code)) {
          hits.push({ line: i, why })
          break
        }
      }
    }
    // Density gate: one stray literal is noise; several is a pattern.
    if (hits.length >= 2) {
      for (const h of hits.slice(0, 3)) {
        out.push(mk(magicNumbers, ctx, h.line, h.why, 0.6))
      }
    }
    return out
  },
)
