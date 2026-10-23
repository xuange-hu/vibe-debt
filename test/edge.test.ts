import { describe, it, expect } from 'vitest'
import type { Language, ProjectContext, RuleContext } from '../src/core/types'
import { deepNesting } from '../src/rules/deep-nesting'
import { leftoverTodos } from '../src/rules/leftover-todos'
import { looseAny } from '../src/rules/loose-any'
import { magicNumbers } from '../src/rules/magic-numbers'
import { isTestFile } from '../src/rules/define'

function emptyProject(): ProjectContext {
  return {
    root: '/virtual',
    npmDeps: new Set<string>(),
    dirDeps: [],
    pythonDeps: new Set<string>(),
    files: new Set<string>(),
  }
}

function makeCtx(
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

function run(rule: { detect: (c: RuleContext) => any[] }, ctx: RuleContext) {
  return rule.detect(ctx)
}

describe('deep-nesting', () => {
  const deep = [
    'export function f() {',
    '    if (a) {',
    '        if (b) {',
    '            if (c) {',
    '                if (d) {',
    '                    if (e) {',
    '                        if (g) {',
    '                            doThing()',
    '                        }',
    '                    }',
    '                }',
    '            }',
    '        }',
    '    }',
    '}',
  ].join('\n')

  const shallow = [
    'export function f() {',
    '    if (a) {',
    '        doThing()',
    '    }',
    '}',
  ].join('\n')

  it('flags six or more levels of nested control flow', () => {
    expect(run(deepNesting, makeCtx(deep)).length).toBeGreaterThanOrEqual(1)
  })
  it('does not flag shallow nesting', () => {
    expect(run(deepNesting, makeCtx(shallow)).length).toBe(0)
  })
  it('ignores test files', () => {
    expect(run(deepNesting, makeCtx(deep, 'typescript', 'test/deep.ts')).length).toBe(0)
  })
})

describe('leftover-todos', () => {
  const swarm = [
    '// TODO fix the parser',
    '// FIXME handle null',
    '// HACK around the bug',
    'export function f() { return 1 }',
  ].join('\n')

  const single = [
    '// TODO finish later',
    'export function f() { return 1 }',
  ].join('\n')

  it('flags a swarm of TODO/FIXME/HACK markers (>=3)', () => {
    expect(run(leftoverTodos, makeCtx(swarm)).length).toBe(3)
  })
  it('ignores a single planned TODO', () => {
    expect(run(leftoverTodos, makeCtx(single)).length).toBe(0)
  })
})

describe('loose-any', () => {
  const withAny = 'const x: any = compute()\nexport function foo(a, b) { return a }'
  const typed = 'const x: number = 1\nexport function foo(a: number) { return a }'

  it('flags explicit `any` and untyped exported params', () => {
    expect(run(looseAny, makeCtx(withAny)).length).toBeGreaterThanOrEqual(1)
  })
  it('does not flag fully-typed code', () => {
    expect(run(looseAny, makeCtx(typed)).length).toBe(0)
  })
  it('skips non-JS languages', () => {
    expect(run(looseAny, makeCtx(withAny, 'python')).length).toBe(0)
  })
})

describe('magic-numbers', () => {
  const many = [
    'setTimeout(doWork, 500)',
    'if (count > 1000) return',
  ].join('\n')
  const one = 'setTimeout(fn, 50)'

  it('flags repeated magic literals (delay + threshold)', () => {
    expect(run(magicNumbers, makeCtx(many)).length).toBeGreaterThanOrEqual(1)
  })
  it('ignores a single stray literal', () => {
    expect(run(magicNumbers, makeCtx(one)).length).toBe(0)
  })
})

describe('isTestFile', () => {
  it('treats source files as non-test', () => {
    expect(isTestFile('src/app.ts')).toBe(false)
    expect(isTestFile('lib/core/utils.ts')).toBe(false)
  })
  it('recognizes test directories and suffixes', () => {
    expect(isTestFile('test/app.ts')).toBe(true)
    expect(isTestFile('src/app.test.ts')).toBe(true)
    expect(isTestFile('__tests__/x.ts')).toBe(true)
  })
})
