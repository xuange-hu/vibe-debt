import { defineRule, mk, isTestFile } from './define'
import { dequote, isCommentLine } from '../core/utils'
import type { Finding, RuleContext } from '../core/types'

const MARKER_RE =
  /\b(?:TODO|FIXME|HACK|XXX|KLUDGE|WORKAROUND|TEMP|NB)\b/

// A line counts as a marker only inside prose (comment/doc), never inside a string literal.
function isCommentish(raw: string, language: RuleContext['language']): boolean {
  return (
    isCommentLine(raw, language) ||
    /^\s*\*+/.test(raw) ||
    /^\s*\/\*/.test(raw) ||
    /^\s*#/.test(raw) && language === 'python'
  )
}

export const leftoverTodos = defineRule(
  'leftover-todos',
  'Leftover TODO/FIXME markers',
  'A pile of TODO/FIXME/HACK notes is a tell-tale sign of generated code shipped before it was finished.',
  'low',
  0.5,
  (ctx) => {
    const out: Finding[] = []
    if (isTestFile(ctx.relPath)) return out
    const hits: { line: number; tag: string }[] = []
    for (let i = 0; i < ctx.lines.length; i++) {
      const raw = ctx.lines[i] ?? ''
      if (!isCommentish(raw, ctx.language)) continue
      const cleaned = dequote(raw)
      const mm = cleaned.match(MARKER_RE)
      if (mm) hits.push({ line: i, tag: mm[0]! })
    }
    // Density gate: a single planned TODO is fine; a swarm is the smell.
    if (hits.length >= 3) {
      for (const h of hits.slice(0, 3)) {
        out.push(mk(leftoverTodos, ctx, h.line, `${h.tag} marker left in shipping code`, 0.7))
      }
    }
    return out
  },
)
