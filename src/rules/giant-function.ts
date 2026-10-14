import { indentOf, isCommentLine } from '../core/utils'
import { defineRule, mk } from './define'
import type { Finding, RuleContext } from '../core/types'

const JS_FN_START =
  /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\b|=>\s*\{[^}]*$|^\s*(?:export\s+)?(?:abstract\s+)?class\b|^\s*(?:public|private|protected|static)\s+[\w<>[\],\s]*\w+\s*\(|^\s*(?:async\s+)?[\w$]+\s*\((?:[^()]|\([^()]*\))*\)\s*(?::\s*[^{]+)?\{\s*$|^\s*(?:const|let|var)\s+[\w$]+\s*=\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/
const PY_FN_START = /^\s*(?:async\s+)?def\s+\w+\s*\(/
const GO_FN_START = /^\s*func\b/
const RUST_FN_START = /^\s*(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?fn\s+\w+/

function braceEnd(lines: string[], start: number): number {
  let depth = 0
  let seenOpen = false
  for (let i = start; i < Math.min(lines.length, start + 4000); i++) {
    const l = lines[i]!
    if (isCommentLine(l, 'javascript')) continue
    for (const ch of l) {
      if (ch === '{') {
        depth++
        seenOpen = true
      } else if (ch === '}') {
        depth--
        if (seenOpen && depth <= 0) return i
      }
    }
  }
  return start
}

function pyEnd(lines: string[], start: number): number {
  const ind = indentOf(lines[start]!)
  let i = start + 1
  for (; i < lines.length; i++) {
    const l = lines[i]!
    if (!l.trim()) continue
    if (isCommentLine(l, 'python')) continue
    if (indentOf(l) <= ind) break
  }
  return i - 1
}

export const giantFunction = defineRule(
  'giant-function',
  'Mega-functions',
  'Functions over 150 lines. Models happily generate 400-line "doEverything" handlers; humans cannot review them.',
  'medium',
  1.1,
  (ctx) => {
    const out: Finding[] = []
    const { lines, language } = ctx
    const GIANT_FN_LINES = 150
    const NAME_PREVIEW = 60
    let i = 0
    while (i < lines.length) {
      const raw = lines[i]!
      let end = -1
      let isFn = false
      if (['typescript', 'javascript'].includes(language) && JS_FN_START.test(raw)) {
        isFn = true
        end = braceEnd(lines, i)
      } else if (language === 'python' && PY_FN_START.test(raw)) {
        isFn = true
        end = pyEnd(lines, i)
      } else if (language === 'go' && GO_FN_START.test(raw)) {
        isFn = true
        end = braceEnd(lines, i)
      } else if (language === 'rust' && RUST_FN_START.test(raw)) {
        isFn = true
        end = braceEnd(lines, i)
      }
      if (isFn && end - i > GIANT_FN_LINES) {
        const name = raw.trim().slice(0, NAME_PREVIEW)
        out.push(mk(giantFunction, ctx, i, `${end - i + 1}-line function: \`${name}\``, 0.9))
        i = end + 1
        continue
      }
      i++
    }
    return out
  },
)
