import { defineRule, mk, isTestFile } from './define'
import { scrubLine, isCommentLine } from '../core/utils'
import type { Finding, RuleContext } from '../core/types'

// `any` used as a real type, not as a substring of an identifier ("many", "company").
const ANY_TYPE =
  /(?:\bas\s+any\b|:\s*any\b|<\s*any\s*>|any\s*\[\]|,\s*any\b|\(\s*any\b|any\s*=>|\bany\b\s*&)/

// Exported / default-exported function with at least one named, untyped parameter.
const UNTYPED_EXPORT = /export\s+(?:default\s+)?(?:async\s+)?function\s+\w+\s*\(([^)]*)\)/g

export const looseAny = defineRule(
  'loose-any',
  'Untyped `any` surface',
  '`any` punches a hole in the type system; exported functions that take or return `any` force every caller to guess.',
  'medium',
  0.8,
  (ctx) => {
    const out: Finding[] = []
    const { lines, language, source } = ctx
    if (!['typescript', 'javascript', 'tsx', 'jsx'].includes(language)) return out
    if (isTestFile(ctx.relPath)) return out

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i] ?? ''
      // A comment merely mentioning "any" is not a type annotation.
      if (isCommentLine(raw, language)) continue
      if (ANY_TYPE.test(scrubLine(raw))) {
        out.push(mk(looseAny, ctx, i, '`any` undermines static typing', 0.9))
      }
    }

    // Untyped public API: an exported function whose params carry no annotations.
    UNTYPED_EXPORT.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = UNTYPED_EXPORT.exec(source))) {
      const params = m[1] ?? ''
      if (params.trim() === '') continue
      if (/:\s*\w/.test(params)) continue // at least one typed param -> not the "untyped surface" smell
      const named = params.split(',').map((p) => p.trim()).filter(Boolean)
      if (named.length === 0) continue
      if (named.every((p) => p.startsWith('...'))) continue
      const lineIdx = source.slice(0, m.index).split('\n').length - 1
      out.push(mk(looseAny, ctx, lineIdx, 'Exported function with untyped parameters', 0.7))
    }
    return out
  },
)
