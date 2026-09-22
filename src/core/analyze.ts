import { BLOCK_COMMENT_LANGS } from './languages'
import { isCommentLine } from './utils'
import type { Finding, FileReport, ProjectContext, Rule, RuleContext, Language } from './types'
import type { ScannedFile } from './walk'

export function makeRuleContext(f: ScannedFile, project: ProjectContext): RuleContext {
  return {
    file: f.absPath,
    relPath: f.relPath,
    source: f.source,
    lines: f.lines,
    language: f.language,
    project,
  }
}

const IGNORE_RE = /vibe-debt-ignore(-next-line)?(?:\s+([\w[,-]+\w[\w,-]*))?/

/** Map of 0-based line index -> set of suppressed rule ids, or 'all'. */
export function suppressionMap(lines: string[]): Map<number, Set<string> | 'all'> {
  const map = new Map<number, Set<string> | 'all'>()
  for (let i = 0; i < lines.length; i++) {
    const mm = lines[i]!.match(IGNORE_RE)
    if (!mm) continue
    const target = mm[1] ? i + 1 : i
    const ids = mm[2]
      ? new Set(mm[2].split(',').map((s) => s.trim()).filter(Boolean))
      : ('all' as const)
    const existing = map.get(target)
    if (existing === 'all' || ids === 'all') map.set(target, 'all')
    else if (existing) for (const id of ids) existing.add(id)
    else map.set(target, ids)
  }
  return map
}

/** Iterate "effective code" lines, skipping blanks, comment-only lines and block comments. */
export function forEachCodeLine(
  ctx: RuleContext,
  fn: (line: string, i: number) => void,
): void {
  const { lines, language } = ctx
  let inBlock = false
  const blockAware = BLOCK_COMMENT_LANGS.has(language)
  const docQuote = language === 'python' ? /"""|'''/ : null
  let inDoc = false
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? ''
    if (blockAware && inBlock) {
      if (raw.includes('*/')) inBlock = false
      continue
    }
    if (docQuote && inDoc) {
      if (docQuote.test(raw)) inDoc = false
      continue
    }
    if (isCommentLine(raw, language)) continue
    if (blockAware && /^\s*\/\*/.test(raw)) {
      if (!raw.includes('*/')) inBlock = true
      continue
    }
    if (!raw.trim()) continue
    fn(raw, i)
    if (docQuote && (raw.match(/"""|'''/g)?.length ?? 0) % 2 === 1) inDoc = true
  }
}

/** Count non-blank, non-comment lines. */
export function effectiveLoc(ctx: RuleContext): number {
  let n = 0
  forEachCodeLine(ctx, () => n++)
  return n
}

export function analyzeFile(
  f: ScannedFile,
  project: ProjectContext,
  rules: Rule[],
): FileReport {
  const ctx = makeRuleContext(f, project)
  const suppressed = suppressionMap(f.lines)
  const raw: Finding[] = []
  for (const rule of rules) {
    try {
      raw.push(...rule.detect(ctx))
    } catch (err) {
      process.stderr.write(
        `warning: rule ${rule.id} failed on ${f.relPath}: ${(err as Error).message}\n`,
      )
    }
  }
  const findings = raw.filter((fd) => {
    const s = suppressed.get(fd.line - 1)
    if (!s) return true
    return s !== 'all' && !s.has(fd.ruleId)
  })
  findings.sort((a, b) => a.line - b.line || a.ruleId.localeCompare(b.ruleId))
  return {
    relPath: f.relPath,
    language: f.language as Language,
    loc: effectiveLoc(ctx),
    findings,
  }
}
