import { isCommentLine, dequote } from '../core/utils'
import { defineRule, mk } from './define'
import type { Finding, RuleContext } from '../core/types'

const PATTERNS: [RegExp, string, number][] = [
  [/\s[=!]==?\s(?:true|false)\b(?!\s*[),;&|]*\s*\/\s*\/)/, 'Comparison against a boolean literal', 0.6],
  [/JSON\.parse\s*\(\s*JSON\.stringify\s*\(/, 'Deep clone via JSON round-trip (breaks on Date/Map/undefined)', 0.85],
  [/\btypeof\s+[\w$.]+\s*!==?\s*['"]undefined['"]\s*&&/, 'typeof guard chained with a second nullish check', 0.7],
  [/\b[\w$.]+\s*!==?\s*null\s*&&\s*[\w$.]+\s*!==?\s*undefined\b/, 'Both !== null and !== undefined written out', 0.7],
  [/\bnew\s+Promise\s*\(\s*(\w+)\s*=>\s*\1\s*\(/, 'Wrapping an already-thenable in `new Promise`', 0.8],
  [/\?\?\s*undefined\b/, 'Coalescing to undefined changes nothing', 0.75],
]

export const defensiveBloat = defineRule(
  'defensive-bloat',
  'Cargo-cult guards',
  'Redundant defensive noise models emit by reflex: !== null && !== undefined, JSON deep clones, `=== true`.',
  'low',
  0.5,
  (ctx) => {
    const out: Finding[] = []
    if (!['typescript', 'javascript'].includes(ctx.language)) return out
    for (let i = 0; i < ctx.lines.length; i++) {
      const raw = ctx.lines[i]!
      if (isCommentLine(raw, ctx.language)) continue
      const probe = dequote(raw)
      for (const [re, why, conf] of PATTERNS) {
        if (re.test(probe)) {
          out.push(mk(defensiveBloat, ctx, i, why, conf))
          break
        }
      }
    }
    return out
  },
)
