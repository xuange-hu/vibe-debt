import { dequote, indentOf, isCommentLine, isStatementLine } from '../core/utils'
import { forEachCodeLine } from '../core/analyze'
import { defineRule, mk, isTestFile } from './define'
import type { Finding, RuleContext } from '../core/types'

const TERMINATOR = /^\s*(return|throw|break|continue)\b/
const BLOCK_CONTINUATION = /^\s*(else|elif|case\b|default\b|\}|\)|fn |func |def |export\b|import\b|from\b|const|let|var|\/\*|\*|[-+*/.?&|])/

/** line index of the next real (non-blank, non-comment) line, or -1 */
function nextRealLine(ctx: RuleContext, i: number): number {
  for (let j = i + 1; j < ctx.lines.length; j++) {
    const l = ctx.lines[j]!
    if (!l.trim() || isCommentLine(l, ctx.language)) continue
    return j
  }
  return -1
}

function continuesStatement(line: string): boolean {
  const t = line.trim()
  if (/[,+*/%?:&|^=(<>]$/.test(t) || /=>\s*$/.test(t) || /\b(and|or|not)$/.test(t)) return true
  let depth = 0
  for (const ch of t) {
    if (ch === '{' || ch === '(' || ch === '[') depth++
    else if (ch === '}' || ch === ')' || ch === ']') depth--
  }
  return depth > 0
}

export const deadCode = defineRule(
  'dead-code',
  'Unreachable code',
  'Statements after return/throw/break/continue. LLMs frequently leave these when refactoring inside a function.',
  'medium',
  1.2,
  (ctx) => {
    const out: Finding[] = []
    if (isTestFile(ctx.relPath)) return out
    const candidates: number[] = []
    forEachCodeLine(ctx, (_line, i) => {
      if (TERMINATOR.test(ctx.lines[i]!)) candidates.push(i)
    })
    const strictSemi = ['java', 'csharp', 'php'].includes(ctx.language)
    for (const i of candidates) {
      const termLine = ctx.lines[i]!
      const trimmed = termLine.trim()
      if (!/^(return|throw|break|continue)\b/.test(trimmed)) continue
      if (continuesStatement(termLine)) continue
      // In Java/C#/PHP a statement must end with `;` (or open a block); anything else is a
      // multi-line expression continuation, e.g. `return (Foo) bar` / implicit concat.
      if (strictSemi && !/[;{]\s*$/.test(dequote(trimmed))) continue
      const code = dequote(trimmed)
      if (/^(return|throw|break|continue)\b.*\b(if|unless|while|until)\b/.test(code) && !/\belse\b/.test(code)) continue
      const j = nextRealLine(ctx, i)
      if (j === -1) continue
      const next = ctx.lines[j]!
      if (BLOCK_CONTINUATION.test(next)) continue
      if (!isStatementLine(next)) continue
      if (indentOf(next) >= indentOf(termLine)) {
        out.push(mk(deadCode, ctx, j, `Unreachable: always after \`${termLine.trim().slice(0, 40)}\``, 0.85))
      }
    }
    return out
  },
)
