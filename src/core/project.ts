import { analyzeFile, makeRuleContext } from './analyze'
import { scanProject } from './walk'
import { rules, detectCopyPaste, rulesById } from '../rules'
import { resolveRules, loadConfig } from '../config'
import type { VibeDebtConfig } from '../config'
import type { FileReport, Grade, ProjectReport } from './types'

export function gradeOf(score: number): Grade {
  if (score < 15) return 'A'
  if (score < 35) return 'B'
  if (score < 55) return 'C'
  if (score < 75) return 'D'
  return 'F'
}

export const GRADE_CAPTIONS: Record<Grade, string> = {
  A: 'human-grade',
  B: 'mostly clean',
  C: 'ai-flavored',
  D: 'vibe-coded',
  F: 'the agent wrote this alone',
}

const SEVERITY_MULT = { low: 1, medium: 1.6, high: 2.4 } as const

export function computeScore(
  files: FileReport[],
  weightOf: (id: string) => number = (id) => rulesById.get(id)?.weight ?? 0,
): { score: number; kloc: number } {
  let penalty = 0
  let loc = 0
  for (const f of files) {
    loc += f.loc
    for (const finding of f.findings) {
      const rule = rulesById.get(finding.ruleId)
      if (!rule) continue
      penalty += weightOf(finding.ruleId) * SEVERITY_MULT[rule.severity] * finding.confidence
    }
  }
  const kloc = Math.max(loc / 1000, 0.001)
  const density = penalty / Math.sqrt(kloc)
  const score = Math.round(100 * (1 - Math.exp(-density / 12)))
  return { score, kloc: loc / 1000 }
}

export interface AnalyzeOptions {
  only?: string[]
  exclude?: (relPath: string) => boolean
  config?: VibeDebtConfig
  maxFileBytes?: number
}

export function analyzeProject(root: string, opts: AnalyzeOptions = {}): ProjectReport {
  const cfg = opts.config ?? loadConfig(root)
  const maxBytes = cfg.maxFileBytes ?? opts.maxFileBytes
  const { files, project } = scanProject(root, maxBytes)
  const { rules: activeRules, weightOf } = resolveRules(rules, cfg, opts.only)
  const contexts = []
  const reports: FileReport[] = []
  for (const f of files) {
    if (opts.exclude?.(f.relPath)) continue
    const report = analyzeFile(f, project, activeRules)
    reports.push(report)
    contexts.push(makeRuleContext(f, project))
  }
  const projectFindings = (activeRules.some((r) => r.id === 'copy-paste') ? detectCopyPaste(contexts) : []).filter(
    (fd) => !opts.exclude?.(fd.file),
  )
  for (const finding of projectFindings) {
    const target = reports.find((r) => r.relPath === finding.file)
    if (target) target.findings.push(finding)
  }
  // One file hammering a rule 100x is one problem, not a hundred: keep the 3 earliest hits per rule per file.
  for (const r of reports) {
    const seen = new Map<string, number>()
    const kept: typeof r.findings = []
    for (const f of r.findings) {
      const n = seen.get(f.ruleId) ?? 0
      if (n < 3) {
        kept.push(f)
        seen.set(f.ruleId, n + 1)
      }
    }
    kept.sort((a, b) => a.line - b.line)
    r.findings = kept
  }

  const findings = reports.flatMap((r) => r.findings)
  const totalsByRule: Record<string, number> = {}
  for (const f of findings) totalsByRule[f.ruleId] = (totalsByRule[f.ruleId] ?? 0) + 1

  const { score, kloc } = computeScore(reports, weightOf)
  return {
    root,
    scannedFiles: reports.length,
    effectiveKloc: kloc,
    score,
    grade: gradeOf(score),
    totalsByRule,
    files: reports,
    findings,
  }
}
