import { defineRule, mk, isTestFile } from './define'
import { dequote } from '../core/utils'
import type { Finding, RuleContext } from '../core/types'

/** Extract the body of the brace block whose `{` appears on line `lineIdx` at/after `from`. */
function braceBlock(ctx: RuleContext, lineIdx: number, from: number): string | null {
  const first = dequote(ctx.lines[lineIdx] ?? '')
  const braceAt = first.indexOf('{', from)
  if (braceAt === -1) return null
  let depth = 0
  let body = ''
  for (let i = lineIdx; i < ctx.lines.length && i <= lineIdx + 30; i++) {
    const l = i === lineIdx ? first.slice(braceAt) : dequote(ctx.lines[i] ?? '')
    for (const ch of l) {
      if (ch === '{') {
        depth++
        if (depth > 1) body += ch
      } else if (ch === '}') {
        depth--
        if (depth === 0) return body
      } else {
        body += ch
      }
    }
    body += '\n'
  }
  return null
}

/** Strip comments so only real statements remain. */
function stripComments(body: string): string {
  return body
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))
    .join('\n')
}

function residual(body: string, pattern: RegExp): string {
  return body.replace(pattern, '').replace(/[;{}\s]/g, '')
}

export const silentCatch = defineRule(
  'silent-catch',
  'Swallowed errors',
  'catch/except blocks that swallow failures or merely log them. A classic LLM pattern: wrap everything, report nothing.',
  'high',
  1.0,
  (ctx) => {
    const out: Finding[] = []
    const { lines, language } = ctx
    // Test bodies swallow exceptions deliberately (assertion idioms); not an AI smell.
    if (isTestFile(ctx.relPath)) return out

    if (language === 'python') {
      for (let i = 0; i < lines.length; i++) {
        const raw = lines[i]!
        if (!/^\s*except\b/.test(raw)) continue
        const tail = raw.replace(/^.*except\b/, '')
        const inlinePass = /:\s*pass\s*$/.test(tail)
        let nextIsPass = false
        let documented = /#/.test(tail)
        if (!inlinePass && /:\s*(#.*)?$/.test(tail)) {
          for (let j = i + 1; j < lines.length; j++) {
            const n = lines[j]!
            if (!n.trim()) continue
            if (n.trim().startsWith('#')) {
              documented = true
              continue
            }
            nextIsPass = /^\s*pass\s*$/.test(n)
            break
          }
        }
        const bare = /^\s*:/.test(tail)
        if (documented) continue
        if (inlinePass || nextIsPass) {
          if (bare) {
            out.push(mk(silentCatch, ctx, i, 'Bare `except:` swallows every error, including KeyboardInterrupt', 0.95))
          } else if (/\b(Exception|BaseException)\b/.test(raw)) {
            out.push(mk(silentCatch, ctx, i, 'Broad exception caught and discarded with `pass`', 0.9))
          }
        }
      }
      return out
    }

    if (!['typescript', 'javascript', 'java', 'csharp', 'php', 'go'].includes(language)) return out

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i]!
      if (/\.catch\s*\(\s*(?:\(\s*_?\w*\s*\)|\w+)\s*=>\s*\{\s*\}\s*\)/.test(dequote(raw))) {
        out.push(mk(silentCatch, ctx, i, 'Promise rejection swallowed by an empty .catch(() => {})', 0.95))
        continue
      }
      const catchIdx = dequote(raw).search(/\bcatch\b/)
      if (catchIdx === -1) continue
      // `catch (Exception ignored)` / `expected` is the explicit "yes, on purpose" idiom.
      if (/\bcatch\s*(\(\s*(?:final\s+)?[\w.<>\[\]]*\s+)?(?:ignored?|expected|discard|_+\s*\))/.test(raw)) continue
      const body = braceBlock(ctx, i, catchIdx)
      if (body === null) continue
      const code = stripComments(body)
      if (code.replace(/\s/g, '') === '' && /\/\/|\/\*/.test(body)) continue
      if (residual(code, /console\.\w+\s*\((?:[^()]|\([^()]*\))*\)/g) === '') {
        if (/console\./.test(code)) {
          out.push(mk(silentCatch, ctx, i, 'Catch block only logs and moves on — failure is invisible to callers', 0.8))
        } else {
          out.push(mk(silentCatch, ctx, i, 'Empty catch block — the error vanishes without a trace', 0.95))
        }
      }
    }
    return out
  },
)
