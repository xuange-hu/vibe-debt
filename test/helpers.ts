import type { Language, ProjectContext, RuleContext } from '../src/core/types'

export function emptyProject(over: Partial<ProjectContext> = {}): ProjectContext {
  return { root: '/virtual', npmDeps: new Set(), dirDeps: [], pythonDeps: new Set(), files: new Set(), ...over }
}

export function makeCtx(
  source: string,
  language: Language = 'typescript',
  relPath = 'src/app.ts',
  project: ProjectContext = emptyProject(),
): RuleContext {
  return {
    file: '/virtual/' + relPath,
    relPath,
    source,
    lines: source.split('\n'),
    language,
    project,
  }
}
