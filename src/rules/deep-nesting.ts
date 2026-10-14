import { defineRule, mk, isTestFile } from './define'
import { indentOf, isStatementLine, isCommentLine } from '../core/utils'
import type { Finding, RuleContext } from '../core/types'

const TAB_WIDTH = 4
// Indentation at or beyond this many levels is almost always a logic-nesting smell,
// not aligned data (which rarely reaches six columns deep of control flow).
const DEEP_LEVEL = 6

export const deepNesting = defineRule(
  'deep-nesting',
  'Deeply nested control flow',
  'Six or more levels of nested blocks. Generated code loves to pile if/for/while/try blocks instead of early-returning.',
  'medium',
  0.7,
  (ctx) => {
    const out: Finding[] = []
    if (isTestFile(ctx.relPath)) return out
    for (let i = 0; i < ctx.lines.length; i++) {
      const raw = ctx.lines[i] ?? ''
      if (isCommentLine(raw, ctx.language)) continue
      if (!isStatementLine(raw)) continue
      const level = Math.floor(indentOf(raw) / TAB_WIDTH)
      if (level >= DEEP_LEVEL) {
        out.push(
          mk(deepNesting, ctx, i, `Control flow nested ${level} levels deep`, 0.85),
        )
      }
    }
    return out
  },
)
