export type Language =
  | 'typescript'
  | 'javascript'
  | 'python'
  | 'go'
  | 'rust'
  | 'java'
  | 'ruby'
  | 'php'
  | 'csharp'

export type Severity = 'low' | 'medium' | 'high'

export interface Finding {
  ruleId: string
  file: string
  line: number
  endLine?: number
  severity: Severity
  /** 0..1, how sure the detector is */
  confidence: number
  message: string
  snippet?: string
}

export interface ProjectContext {
  root: string
  /** package names declared in root package.json (deps + devDeps) */
  npmDeps: Set<string>
  /** nested manifests, deepest match wins (dir relative to root, '' = root) */
  dirDeps: { dir: string; deps: Set<string> }[]
  /** module names importable per requirements*.txt / pyproject.toml */
  pythonDeps: Set<string>
  /** every scanned file path relative to root, for local-module checks */
  files: Set<string>
}

export function npmDepsFor(ctx: ProjectContext, relPath: string): Set<string> {
  let best: Set<string> | null = null
  let bestLen = -1
  for (const { dir, deps } of ctx.dirDeps) {
    if ((dir === '' || relPath.startsWith(dir + '/')) && dir.length > bestLen) {
      best = deps
      bestLen = dir.length
    }
  }
  return best ?? ctx.npmDeps
}

export interface RuleContext {
  file: string
  relPath: string
  source: string
  /** source split into lines, no line-number offset (line[0] === first line) */
  lines: string[]
  language: Language
  project: ProjectContext
}

export interface Rule {
  id: string
  title: string
  blurb: string
  severity: Severity
  /** score weight per high-confidence finding at 1 KLOC density */
  weight: number
  detect(ctx: RuleContext): Finding[]
}

export interface FileReport {
  relPath: string
  language: Language
  loc: number
  findings: Finding[]
}

export interface ProjectReport {
  root: string
  scannedFiles: number
  effectiveKloc: number
  score: number
  grade: Grade
  totalsByRule: Record<string, number>
  files: FileReport[]
  findings: Finding[]
}

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F'
