import { lineCommentRe } from './languages'
import type { Language } from './types'

export function indentOf(line: string): number {
  const mm = line.match(/^[\t ]*/)
  if (!mm) return 0
  return mm[0].replace(/\t/g, '    ').length
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'to', 'of', 'and', 'or', 'in', 'on', 'for', 'is', 'are', 'this',
  'that', 'it', 'we', 'you', 'returns', 'return', 'value', 'with', 'if', 'will',
  'be', 'from', 'by', 'as', 'at', 'do', 'so', 'then', 'into', 'used', 'use',
])

export function normalizePhrase(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
}

/** split code into comparable word fragments (camelCase / snake_case aware) */
export function codeWords(code: string): Set<string> {
  const words = new Set<string>()
  for (const mm of code.matchAll(/[A-Za-z_$][A-Za-z0-9_$]*/g)) {
    const ident = mm[0]!
    words.add(ident.toLowerCase())
    for (const part of splitIdentifier(ident)) words.add(part)
  }
  return words
}

export function splitIdentifier(name: string): string[] {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[\s_]+/)
    .map((s) => s.toLowerCase())
    .filter((s) => s.length > 1)
}

export function isCommentLine(line: string, lang: Language): boolean {
  return lineCommentRe(lang).test(line)
}

export function commentBody(line: string, lang: Language): string {
  if (lang === 'python' || lang === 'ruby' || lang === 'php') {
    return line.replace(/^\s*#+\s?/, '').trim()
  }
  return line
    .replace(/^\s*\/\/+\s?/, '')
    .replace(/^\s*\/\*+?\s?/, '')
    .replace(/\s*\*+?\/\s*$/, '')
    .replace(/^\s*\*+\s?/, '')
    .trim()
}

/** crude but effective: does this line look like real code (not closing braces etc.) */
export function isStatementLine(line: string): boolean {
  const t = line.trim()
  if (!t) return false
  if (/^[}\]);,{}]+$/.test(t)) return false
  return true
}

export function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + '…'
}

/** Blank out quoted strings (length-preserving) so message text cannot match detection patterns. */
export function dequote(line: string): string {
  return line.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, (m) => ' '.repeat(m.length))
}

/**
 * Blank out string AND regex literals (length-preserving). Regex literals are
 * common in this codebase and contain text like `(\d{2,})` or `any` that would
 * otherwise be re-detected by the very rules that define them.
 */
export function scrubLine(line: string): string {
  return dequote(line).replace(/\/(?:[^\/\s\\]|\\.)*\/[gimsuy]*/g, (m) => ' '.repeat(m.length))
}
