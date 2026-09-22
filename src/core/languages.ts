import type { Language } from './types'

const EXT_MAP: Record<string, Language> = {
  '.ts': 'typescript',
  '.mts': 'typescript',
  '.cts': 'typescript',
  '.tsx': 'typescript',
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.jsx': 'javascript',
  '.py': 'python',
  '.pyi': 'python',
  '.go': 'go',
  '.rs': 'rust',
  '.java': 'java',
  '.rb': 'ruby',
  '.php': 'php',
  '.cs': 'csharp',
}

export function languageOf(path: string): Language | null {
  const dot = path.lastIndexOf('.')
  if (dot === -1) return null
  return EXT_MAP[path.slice(dot).toLowerCase()] ?? null
}

/** Regex matching a line-initial comment for the given language. */
export function lineCommentRe(lang: Language): RegExp {
  switch (lang) {
    case 'python':
    case 'ruby':
    case 'php':
      return /^\s*#/
    default:
      return /^\s*\/\//
  }
}

export function stripLineComment(line: string, lang: Language): string | null {
  const re = lineCommentRe(lang)
  if (!re.test(line)) return null
  return line.replace(re, '').trim()
}

export const BLOCK_COMMENT_LANGS: Set<Language> = new Set([
  'typescript',
  'javascript',
  'go',
  'rust',
  'java',
  'csharp',
])

export const IDENT_CHARS = /[A-Za-z_$][A-Za-z0-9_$]*/g
