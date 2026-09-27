import { isCommentLine } from '../core/utils'
import { defineRule, mk, isTestFile } from './define'
import type { Finding, RuleContext } from '../core/types'

const WINDOW = 6

function normLine(l: string): string {
  return l.trim().replace(/\s+/g, ' ')
}

function isSubstantive(t: string): boolean {
  if (t.length < 10) return false
  if (
    /^[}\])];,{}]+$/.test(t) ||
    /^\s*(import|require|export|#include|use\s)\b/.test(t) ||
    /^['"]/.test(t) ||
    /^(else|try|finally)\s*\{?$/.test(t) ||
    /^case\b/.test(t) ||
    /^default\b/.test(t)
  )
    return false
  return /[=(<>!&|]|\breturn\b|\bthrow\b|\braise\b|\bif\b|\bfor\b|:\s*$/.test(t)
}

interface Window {
  fp: string
  end: number
}

/** Fingerprint of WINDOW substantive lines starting at/after `start`, or null when trivial. */
function fingerprint(lines: string[], start: number): Window | null {
  const picked: string[] = []
  let end = start
  for (let i = start; i < Math.min(lines.length, start + WINDOW * 3); i++) {
    const raw = lines[i]!
    if (!raw.trim() || isCommentLine(raw, 'javascript')) continue
    const t = normLine(raw)
    if (!isSubstantive(t)) continue
    picked.push(t)
    end = i
    if (picked.length === WINDOW) break
  }
  if (picked.length < WINDOW) return null
  if (new Set(picked.map((l) => l.toLowerCase())).size < WINDOW) return null
  const entropy = picked.join('').replace(/[^A-Za-z]/g, '').length
  if (entropy < 110) return null
  return { fp: picked.join('\n').toLowerCase(), end }
}

/**
 * Project-level rule: identical 6-line blocks repeated across files/regions.
 * Models regurgitate the same helper bodies; humans usually import one.
 */
export const copyPaste = defineRule(
  'copy-paste',
  'Regurgicated blocks',
  'Identical multi-line blocks repeated across the codebase — the same helper re-pasted per file instead of extracted once.',
  'medium',
  0.8,
  () => [],
)

export function detectCopyPaste(ctxs: RuleContext[]): Finding[] {
  const firstSeen = new Map<string, { file: string; line: number }>()
  const reportedEnd = new Map<string, number>()
  const out: Finding[] = []
  let dupLines = 0
  for (const ctx of ctxs) {
    if (isTestFile(ctx.relPath) || /(^|\/)(fixtures?|mocks?|stubs?)\//i.test(ctx.relPath)) continue
    for (let i = 0; i < ctx.lines.length; i++) {
      if (i <= (reportedEnd.get(ctx.relPath) ?? -1)) continue
      const win = fingerprint(ctx.lines, i)
      if (win === null) continue
      const first = firstSeen.get(win.fp)
      if (!first) {
        firstSeen.set(win.fp, { file: ctx.relPath, line: i })
        continue
      }
      const shiftedSelf = first.file === ctx.relPath && Math.abs(i - first.line) <= WINDOW * 3
      if (shiftedSelf) continue
      dupLines += win.end - i + 1
      out.push(
        mk(copyPaste, ctx, i, `Identical ${WINDOW}-line block also at ${first.file}:${first.line + 1}`, 0.9),
      )
      reportedEnd.set(ctx.relPath, win.end + WINDOW)
    }
  }
  // Below ~3% duplicated lines, identical blocks are interface boilerplate (trait impls,
  // handler registration), not paste-flooded code. Real pasting saturates much higher.
  const totalLoc = ctxs.reduce((a, c) => a + c.lines.length, 0)
  if (totalLoc > 0 && dupLines / totalLoc < 0.03) return []
  return out
}
