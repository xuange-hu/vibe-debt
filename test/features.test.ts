import { describe, it, expect } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import type { Finding, Rule, RuleContext } from '../src/core/types'
import { rules } from '../src/rules'
import { looseAny } from '../src/rules/loose-any'
import { leftoverTodos } from '../src/rules/leftover-todos'
import { magicNumbers } from '../src/rules/magic-numbers'
import { deepNesting } from '../src/rules/deep-nesting'
import { resolveRules, parseConfig } from '../src/config'
import { analyzeProject } from '../src/core/project'
import { scanProject } from '../src/core/walk'
import { buildJsonReport } from '../src/report/json'
import { makeCtx } from './helpers'

const HERE = fileURLToPath(new URL('.', import.meta.url))

function run(rule: Rule, ctx: RuleContext): Finding[] {
  return rule.detect(ctx)
}

describe('loose-any', () => {
  it('flags `any` types and untyped exported functions', () => {
    const src = `\
const a: any = JSON.parse(raw)
const b = res as any
function helper(x): any { return x }
export function publicApi(user, post) { return user }
`
    const f = run(looseAny, makeCtx(src))
    expect(f.length).toBeGreaterThanOrEqual(3)
    expect(f.some((x) => x.message.includes('Exported function'))).toBe(true)
  })
  it('keeps well-typed code clean (no substring false positives)', () => {
    const src = `\
export interface User { id: number; name: string }
export function add(a: number, b: number): number { return a + b }
const ok: string = 'fine'
const u: User = { id: 1, name: 'x' }
const many = 3
const company = 'acme'
`
    expect(run(looseAny, makeCtx(src)).length).toBe(0)
  })
  it('ignores `any` mentioned inside comments and strings', () => {
    const src = `\
// use any type you like here
const msg = "the any keyword is fine in prose"
export function add(a: number, b: number): number { return a + b }
`
    expect(run(looseAny, makeCtx(src)).length).toBe(0)
  })
  it('skips test files', () => {
    const src = `const a: any = 1`
    expect(run(looseAny, makeCtx(src, 'typescript', 'test/foo.test.ts')).length).toBe(0)
  })
})

describe('leftover-todos', () => {
  it('flags a swarm of TODO/FIXME/HACK markers', () => {
    const src = `\
// TODO: handle errors
// FIXME: breaks on weekends
// HACK: temporary until API stabilizes
export const x = 1
`
    const f = run(leftoverTodos, makeCtx(src))
    expect(f.length).toBeGreaterThanOrEqual(3)
    expect(f.every((x) => /marker/i.test(x.message))).toBe(true)
  })
  it('passes a file with only one or two markers', () => {
    const src = `\
// TODO: add tests later
export const x = 1
`
    expect(run(leftoverTodos, makeCtx(src)).length).toBe(0)
  })
  it('ignores markers inside string literals', () => {
    const src = `console.log("TODO: write docs")`
    expect(run(leftoverTodos, makeCtx(src)).length).toBe(0)
  })
})

describe('magic-numbers', () => {
  it('flags hardcoded delays, bounds, dimensions and thresholds', () => {
    const src = `\
function setup() {
  setTimeout(poll, 2000)
  const name = raw.slice(0, 64)
  if (count > 1000) return
}
`
    const f = run(magicNumbers, makeCtx(src))
    expect(f.length).toBeGreaterThanOrEqual(2)
  })
  it('passes code that names its constants', () => {
    const src = `\
const POLL_MS = 2000
const PREFIX = 64
const LIMIT = 1000
function setup() {
  setTimeout(poll, POLL_MS)
  const name = raw.slice(0, PREFIX)
  if (count > LIMIT) return
}
`
    expect(run(magicNumbers, makeCtx(src)).length).toBe(0)
  })
})

describe('deep-nesting', () => {
  it('flags six levels of nested blocks', () => {
    const src = [
      'export function handle() {',
      '    if (a) {',
      '        for (const x of list) {',
      '            if (b) {',
      '                while (c) {',
      '                    if (d) {',
      '                        doThing()',
      '                    }',
      '                }',
      '            }',
      '        }',
      '    }',
      '}',
    ].join('\n')
    const f = run(deepNesting, makeCtx(src))
    expect(f.length).toBeGreaterThanOrEqual(1)
    expect(f[0]!.line).toBe(7)
  })
  it('passes four levels of nesting', () => {
    const src = [
      'export function handle() {',
      '    if (a) {',
      '        for (const x of list) {',
      '            if (b) {',
      '                doThing()',
      '            }',
      '        }',
      '    }',
      '}',
    ].join('\n')
    expect(run(deepNesting, makeCtx(src)).length).toBe(0)
  })
})

describe('config: parseConfig', () => {
  it('normalizes valid config and drops junk', () => {
    const cfg = parseConfig({
      rules: { 'silent-catch': { enabled: false, weight: 5 }, 'bad-rule': { enabled: true } },
      maxFileBytes: 1024,
      failOn: 'C',
      only: ['silent-catch'],
      bogus: true,
    })
    expect(cfg.rules?.['silent-catch']).toEqual({ enabled: false, weight: 5 })
    expect(cfg.maxFileBytes).toBe(1024)
    expect(cfg.failOn).toBe('C')
    expect(cfg.only).toEqual(['silent-catch'])
    // non-finite / negative weights are rejected
    const bad = parseConfig({ rules: { x: { weight: -1 } }, maxFileBytes: 'oops' })
    expect(bad.rules?.x?.weight).toBeUndefined()
    expect(bad.maxFileBytes).toBeUndefined()
  })
  it('returns empty config for non-objects', () => {
    expect(parseConfig(null)).toEqual({})
    expect(parseConfig('nope')).toEqual({})
  })
})

describe('config: resolveRules', () => {
  it('disables rules and applies weight overrides', () => {
    const cfg = { rules: { 'silent-catch': { enabled: false }, 'llm-slop': { weight: 4 } } }
    const { rules: active, weightOf } = resolveRules(rules, cfg)
    expect(active.find((r) => r.id === 'silent-catch')).toBeUndefined()
    expect(active.find((r) => r.id === 'llm-slop')).toBeDefined()
    expect(weightOf('llm-slop')).toBe(4)
    // untouched rule keeps its default weight
    expect(weightOf('debug-logs')).toBe(0.5)
  })
  it('applies --only on top of config (a disabled rule stays off)', () => {
    const cfg = { rules: { 'silent-catch': { enabled: false } } }
    const { rules: active } = resolveRules(rules, cfg, ['silent-catch', 'dead-code'])
    expect(active.map((r) => r.id).sort()).toEqual(['dead-code'])
  })
})

describe('config: integration', () => {
  function makeProject(): string {
    const dir = mkdtempSync(join(tmpdir(), 'vibe-config-'))
    writeFileSync(
      join(dir, 'app.ts'),
      '// Certainly, this works\nconst a = 1\nconst b: number = 2\n',
    )
    return dir
  }
  it('disables a rule via inline config', () => {
    const dir = makeProject()
    const withRule = analyzeProject(dir)
    const without = analyzeProject(dir, { config: { rules: { 'llm-slop': { enabled: false } } } })
    expect(withRule.totalsByRule['llm-slop'] ?? 0).toBeGreaterThanOrEqual(1)
    expect(without.totalsByRule['llm-slop']).toBeUndefined()
  })
  it('auto-loads .vibe-debt.json from the project root', () => {
    const dir = makeProject()
    writeFileSync(join(dir, '.vibe-debt.json'), JSON.stringify({ rules: { 'llm-slop': { enabled: false } } }))
    const rep = analyzeProject(dir)
    expect(rep.totalsByRule['llm-slop']).toBeUndefined()
  })
  it('reads the `vibe-debt` field from package.json', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vibe-pkg-'))
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', 'vibe-debt': { rules: { 'llm-slop': { enabled: false } } } }))
    writeFileSync(join(dir, 'app.ts'), '// Certainly, this works\nconst a = 1\n')
    const rep = analyzeProject(dir)
    expect(rep.totalsByRule['llm-slop']).toBeUndefined()
  })
  it('a zero weight removes a rule`s scoring contribution', () => {
    const dir = makeProject()
    const normal = analyzeProject(dir)
    const nerfed = analyzeProject(dir, { config: { rules: { 'llm-slop': { weight: 0 } } } })
    expect(nerfed.totalsByRule['llm-slop']).toBeGreaterThanOrEqual(1)
    expect(nerfed.score).toBeLessThan(normal.score)
  })
})

describe('robustness on large repos', () => {
  const fixture = join(HERE, 'fixtures/robustness')
  it('respects .gitignore, skips node_modules and non-source files', () => {
    const { files } = scanProject(fixture)
    const rels = files.map((f) => f.relPath)
    expect(rels).toContain('src/main.ts')
    expect(rels).not.toContain('ignored/skipped.ts')
    expect(rels).not.toContain('node_modules/dep/x.ts')
    expect(rels).not.toContain('assets/blob.png')
  })
  it('skips binary files and honors the size cap', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vibe-robust-'))
    // a genuine binary (.ts that contains a NUL byte)
    writeFileSync(join(dir, 'binary.ts'), 'export const x = 1\u0000const y = 2\n')
    // a huge source file beyond the configured cap
    const big = 'export const v = ' + Array.from({ length: 5000 }, (_, i) => i).join(' + ') + '\n'
    writeFileSync(join(dir, 'huge.ts'), big)
    writeFileSync(join(dir, 'small.ts'), 'export const ok = 1\n')
    const { files } = scanProject(dir, 2000)
    const rels = files.map((f) => f.relPath)
    expect(rels).toContain('small.ts')
    expect(rels).not.toContain('huge.ts') // capped by size
    expect(rels).not.toContain('binary.ts') // skipped as binary
  })
})

describe('json report schema', () => {
  const cfg = { rules: { 'llm-slop': { enabled: false } } }
  const small = mkdtempSync(join(tmpdir(), 'vibe-json-'))
  writeFileSync(join(small, 'app.ts'), 'const a = 1\nconst b: number = 2\n')
  const report = analyzeProject(small)
  const json = buildJsonReport(report)
  it('exposes a stable, fully-typed shape', () => {
    expect(json.schemaVersion).toBe(1)
    expect(typeof json.root).toBe('string')
    expect(typeof json.scannedFiles).toBe('number')
    expect(typeof json.effectiveKloc).toBe('number')
    expect(typeof json.score).toBe('number')
    expect(['A', 'B', 'C', 'D', 'F']).toContain(json.grade)
    expect(typeof json.caption).toBe('string')
    expect(json.totalsByRule).toBeTypeOf('object')
    expect(Array.isArray(json.findings)).toBe(true)
    expect(Object.keys(json).sort()).toEqual(
      ['caption', 'effectiveKloc', 'findings', 'grade', 'root', 'scannedFiles', 'schemaVersion', 'score', 'totalsByRule'].sort(),
    )
  })
  it('findings carry the same contract as the report', () => {
    expect(json.findings).toEqual(report.findings)
  })
  it('effectiveKloc is rounded to two decimals', () => {
    expect(json.effectiveKloc).toBe(Number(json.effectiveKloc.toFixed(2)))
  })
})

describe('dogfood', () => {
  const rep = analyzeProject(process.cwd(), { exclude: (rel) => rel.includes('test/fixtures') })
  it('the project scores itself under the CI fail-on threshold', () => {
    expect(rep.score).toBeLessThan(30)
    expect(['A', 'B']).toContain(rep.grade)
  })
})
