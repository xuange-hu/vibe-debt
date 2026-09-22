import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Command } from 'commander'
import pc from 'picocolors'
import pkg from '../package.json' with { type: 'json' }
import { analyzeProject, gradeOf, GRADE_CAPTIONS } from './core/project'
import { rules } from './rules'
import { renderExplain, renderTerminal } from './report/terminal'
import { badgeSvg } from './report/badge'

const program = new Command()

program
  .name('vibe-debt')
  .description('Measure the AI-flavor of a codebase. Score 0–100, grade A–F.')
  .version(pkg.version, '-V, --version', 'print the vibe-debt version')
  .argument('[path]', 'project root to scan', '.')
  .option('--json', 'emit machine-readable JSON report')
  .option('--badge [file]', 'write an SVG badge (default: vibe-debt-badge.svg)')
  .option('--fail-on <threshold>', 'exit 1 when score or grade crosses it (e.g. "C" or "60")')
  .option('--only <rules>', 'comma-separated rule ids to run')
  .option('--exclude <globs>', 'comma-separated path substrings to skip')
  .option('--top <n>', 'how many top-offender files to show', '8')
  .option('-v, --verbose', 'list every finding')
  .action(
    (path: string, opts: Record<string, string | boolean | undefined>) => {
      const root = resolve(String(path))
      const only = opts.only ? String(opts.only).split(',').map((s) => s.trim()) : undefined
      if (only) {
        const unknown = only.filter((id) => !rules.some((r) => r.id === id))
        if (unknown.length > 0) {
          console.error(pc.red(`unknown rule(s): ${unknown.join(', ')}`))
          console.error(`available: ${rules.map((r) => r.id).join(', ')}`)
          process.exit(2)
        }
      }
      const excludes = opts.exclude
        ? String(opts.exclude).split(',').map((s) => s.trim()).filter(Boolean)
        : []

      let report
      try {
        report = analyzeProject(root, {
          only,
          exclude: (rel) => excludes.some((needle) => rel.includes(needle)),
        })
      } catch (err) {
        console.error(pc.red(`cannot scan ${root}: ${(err as Error).message}`))
        process.exit(2)
      }

      if (report.scannedFiles === 0) {
        console.error(
          pc.yellow('no supported source files found (ts/js/py/go/rs/java/rb/php/cs)'),
        )
        process.exit(0)
      }

      if (opts.json) {
        console.log(
          JSON.stringify(
            {
              root: report.root,
              scannedFiles: report.scannedFiles,
              effectiveKloc: Number(report.effectiveKloc.toFixed(2)),
              score: report.score,
              grade: report.grade,
              caption: GRADE_CAPTIONS[report.grade],
              totalsByRule: report.totalsByRule,
              findings: report.findings,
            },
            null,
            2,
          ),
        )
      } else {
        console.log(renderTerminal(report, { top: Number(opts.top ?? 8), verbose: Boolean(opts.verbose) }))
      }

      if (opts.badge !== undefined) {
        const out =
          typeof opts.badge === 'string' && opts.badge.length > 0
            ? resolve(opts.badge)
            : resolve(root, 'vibe-debt-badge.svg')
        writeFileSync(out, badgeSvg(report.score, report.grade))
        console.log(pc.dim(`badge written: ${out}`))
      }

      if (opts.failOn) {
        const t = String(opts.failOn).trim()
        const numeric = Number(t)
        let failed: boolean
        if (t !== '' && !Number.isNaN(numeric)) {
          failed = report.score > numeric
        } else {
          const order = ['A', 'B', 'C', 'D', 'F']
          const ti = order.indexOf(t.toUpperCase())
          if (ti === -1) {
            console.error(pc.red(`invalid --fail-on value: ${t} (use a score like 40 or a grade like C)`))
            process.exit(2)
          }
          failed = order.indexOf(report.grade) >= ti
        }
        if (failed) {
          console.log(pc.red(`vibe-debt: score ${report.score} (${report.grade}) breaches threshold ${t}`))
          process.exit(1)
        }
      }
    },
  )

program
  .command('explain')
  .description('describe every detection rule')
  .argument('[rule]', 'a single rule id')
  .action((rule?: string) => {
    console.log(renderExplain(rule))
  })

program
  .command('grade')
  .description('print the score/grade of a path (quiet, for scripts)')
  .argument('[path]', 'project root to scan', '.')
  .action((path: string) => {
    const report = analyzeProject(resolve(path))
    console.log(`${report.score} ${report.grade}`)
  })

program.parse()
