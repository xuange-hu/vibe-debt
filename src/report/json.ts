import type { ProjectReport } from '../core/types'
import { GRADE_CAPTIONS } from '../core/project'

/**
 * Build the stable `--json` report shape.
 *
 * This is the single source of truth for the JSON schema so the CLI and
 * downstream badge/CI consumers all see the same contract. Numbers are rounded
 * and `findings` is passed through verbatim (each finding keeps its own schema).
 */
export function buildJsonReport(report: ProjectReport) {
  return {
    schemaVersion: 1,
    root: report.root,
    scannedFiles: report.scannedFiles,
    effectiveKloc: Number(report.effectiveKloc.toFixed(2)),
    score: report.score,
    grade: report.grade,
    caption: GRADE_CAPTIONS[report.grade],
    totalsByRule: report.totalsByRule,
    findings: report.findings,
  }
}

export type JsonReport = ReturnType<typeof buildJsonReport>
