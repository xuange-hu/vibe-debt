import { defineRule, mk } from './define'
import type { Finding, RuleContext } from '../core/types'

const DECL = /^(?:export\s+)?(?:declare\s+)?(interface|type|enum)\s+([A-Za-z_$][\w$]*)/

const ABSTRACTION_SUFFIXES = /(?:Manager|Helper|Util|Utils|Service|Handler|Processor|Adapter|Wrapper|Factory|Orchestrator|Strategy|Provider|Controller|Facade|Dispatcher)$/

export const phantomAbstractions = defineRule(
  'phantom-abstractions',
  'Phantom abstractions',
  'Interfaces/types declared and never used, and one-purpose Manager/Handler/Wrapper scaffolding — architecture astronautics models produce when asked for "clean code".',
  'medium',
  0.9,
  (ctx) => {
    const out: Finding[] = []
    if (!['typescript', 'javascript'].includes(ctx.language)) return out
    const { lines, source } = ctx

    for (let i = 0; i < lines.length; i++) {
      const mm = lines[i]!.match(DECL)
      if (!mm) continue
      const [, kind, name] = mm as unknown as [string, string, string]
      if (lines[i]!.includes('export')) continue // may be consumed elsewhere
      const re = new RegExp(`\\b${name}\\b`, 'g')
      const uses = (source.match(re) ?? []).length
      if (uses <= 1) {
        out.push(mk(phantomAbstractions, ctx, i, `${kind} '${name}' is referenced nowhere in this file`, 0.85))
      }
    }

    // single-declaration-only classes with an abstraction-suffix name
    const classRe = /^(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/
    for (let i = 0; i < lines.length; i++) {
      const mm = lines[i]!.match(classRe)
      if (!mm) continue
      const name = mm[1]!
      if (lines[i]!.includes('export')) continue
      if (!ABSTRACTION_SUFFIXES.test(name)) continue
      const re = new RegExp(`\\b${name}\\b|\\bnew\\s+${name}\\b`, 'g')
      const uses = (source.match(re) ?? []).length
      if (uses <= 1) {
        out.push(mk(phantomAbstractions, ctx, i, `class '${name}' is instantiated/referenced nowhere`, 0.8))
      }
    }
    return out
  },
)
