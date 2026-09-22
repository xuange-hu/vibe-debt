import pc from 'picocolors'
import { GRADE_CAPTIONS } from '../core/project'
import { rules } from '../rules'
import type { ProjectReport } from '../core/types'

function scoreColor(score: number): (s: string) => string {
  if (score < 15) return pc.green
  if (score < 35) return pc.yellow
  if (score < 55) return pc.yellow
  if (score < 75) return pc.red
  return pc.red
}

function gauge(score: number): string {
  const filled = Math.round(score / 10)
  return '█'.repeat(filled) + '░'.repeat(10 - filled)
}

export function renderTerminal(report: ProjectReport, opts: { top: number; verbose: boolean }): string {
  const lines: string[] = []
  const paint = scoreColor(report.score)

  lines.push('')
  lines.push(`  ${pc.bold('vibe-debt')} ${pc.dim('·')} ${pc.dim(report.root)}`)
  lines.push(
    `  ${pc.dim(`${report.scannedFiles} files scanned · ${report.effectiveKloc.toFixed(1)} kloc of real code`)}`,
  )
  lines.push('')

  const gradeTag = `${report.grade} — ${GRADE_CAPTIONS[report.grade]}`
  lines.push(`  ${paint(`◉ ${report.score}`)} ${paint('/100')}  ${gauge(report.score)}  ${paint(gradeTag)}`)
  lines.push('')

  lines.push(`  ${pc.bold('Rule breakdown')}`)
  const sorted = rules
    .map((r) => ({ rule: r, count: report.totalsByRule[r.id] ?? 0 }))
    .filter((e) => e.count > 0)
    .sort((a, b) => b.count - a.count)
  const maxCount = Math.max(1, ...sorted.map((s) => s.count))
  const nameWidth = Math.max(...rules.map((r) => r.id.length)) + 2
  for (const { rule, count } of sorted) {
    const barLen = Math.max(1, Math.round((count / maxCount) * 24))
    const sev = rule.severity === 'high' ? pc.red('●') : rule.severity === 'medium' ? pc.yellow('●') : pc.dim('●')
    lines.push(
      `  ${sev} ${rule.id.padEnd(nameWidth)} ${String(count).padStart(5)}  ${pc.dim('▮'.repeat(barLen))}`,
    )
  }
  if (sorted.length === 0) lines.push(`  ${pc.green('✓')} no AI tells found${pc.dim(' (or nothing was scannable)')}`)

  const dirty = [...report.files]
    .filter((f) => f.findings.length > 0)
    .sort((a, b) => b.findings.length - a.findings.length)
    .slice(0, opts.top)
  if (dirty.length > 0) {
    lines.push('')
    lines.push(`  ${pc.bold('Top offenders')}`)
    for (const f of dirty) {
      lines.push(`    ${pc.dim(`${f.findings.length} ×`).padEnd(10)} ${f.relPath}`)
    }
  }

  if (opts.verbose) {
    lines.push('')
    lines.push(`  ${pc.bold('All findings')}`)
    const byRule = new Map<string, ProjectReport['findings']>()
    for (const fd of report.findings) {
      const list = byRule.get(fd.ruleId) ?? []
      list.push(fd)
      byRule.set(fd.ruleId, list)
    }
    for (const [ruleId, fds] of byRule) {
      lines.push(`  ${pc.bold(ruleId)}`)
      for (const fd of fds.slice(0, 50)) {
        lines.push(`    ${pc.dim(`${fd.file}:${fd.line}`)} ${fd.message}`)
      }
    }
  }

  lines.push('')
  lines.push(
    `  ${pc.dim('explain a rule:')} ${pc.cyan('vibe-debt explain <rule>')}   ${pc.dim('badge:')} ${pc.cyan('vibe-debt --badge')}`,
  )
  lines.push('')
  return lines.join('\n')
}

export function renderExplain(ruleId?: string): string {
  const list = ruleId ? rules.filter((r) => r.id === ruleId) : rules
  if (list.length === 0)
    return `  ${pc.red(`unknown rule: ${ruleId}`)}\n  available: ${rules.map((r) => r.id).join(', ')}`
  const lines: string[] = []
  for (const r of list) {
    lines.push('')
    lines.push(`  ${pc.cyan(pc.bold(r.id))} ${pc.dim(`(${r.severity})`)}`)
    lines.push(`  ${pc.bold(r.title)}`)
    lines.push(`  ${r.blurb}`)
  }
  lines.push('')
  return lines.join('\n')
}
