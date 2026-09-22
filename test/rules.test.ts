import { describe, it, expect } from 'vitest'
import type { Finding, Language, ProjectContext, RuleContext } from '../src/core/types'
import { rules } from '../src/rules'
import { commentRestating } from '../src/rules/comment-restating'
import { silentCatch } from '../src/rules/silent-catch'
import { deadCode } from '../src/rules/dead-code'
import { llmSlop } from '../src/rules/llm-slop'
import { hallucinatedDeps } from '../src/rules/hallucinated-deps'
import { giantFunction } from '../src/rules/giant-function'
import { phantomAbstractions } from '../src/rules/phantom-abstractions'
import { genericNames } from '../src/rules/generic-names'
import { debugLogs } from '../src/rules/debug-logs'
import { defensiveBloat } from '../src/rules/defensive-bloat'
import { commentFlood } from '../src/rules/comment-flood'
import { detectCopyPaste, copyPaste } from '../src/rules/copy-paste'
import { analyzeProject, computeScore, gradeOf } from '../src/core/project'
import { analyzeFile, makeRuleContext, suppressionMap } from '../src/core/analyze'
import { badgeSvg } from '../src/report/badge'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))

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

export function run(rule: (typeof rules)[number], ctx: RuleContext): Finding[] {
  return rule.detect(ctx)
}

const CLEAN = `\
export function parsePort(value: string, fallback: number): number {
  const parsed = Number.parseInt(value, 10)
  if (Number.isNaN(parsed)) return fallback
  return parsed
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return \`\${m}m \${s}s\`
}
`

describe('comment-restating', () => {
  it('flags comments that paraphrase the next line', () => {
    const src = 'function f() {\n  // Increment counter\n  counter += 1\n  // Return the user\n  return user\n}\n'
    expect(run(commentRestating, makeCtx(src)).length).toBeGreaterThanOrEqual(2)
  })
  it('keeps informative comments', () => {
    const src =
      'function f() {\n  // Retry because the upstream API flakes out ~2% of the time\n  const a = retry(fn)\n  // TODO: increment once rate limits are lifted\n  b()\n}\n'
    expect(run(commentRestating, makeCtx(src)).length).toBe(0)
  })
  it('works on python', () => {
    const src = 'def f():\n    # Return the user\n    return user\n'
    expect(run(commentRestating, makeCtx(src, 'python')).length).toBe(1)
  })
  it('honors Go doc-comment convention (comment opens with the declared name)', () => {
    const src =
      '// POST is a shortcut for router.Handle("POST", path, handlers).\nfunc (group *RouterGroup) POST(relativePath string, handlers HandlerFunc) IRouter {\n  return group.Handle("POST", relativePath, handlers)\n}\n'
    expect(run(commentRestating, makeCtx(src, 'go', 'routergroup.go')).length).toBe(0)
  })
})

describe('silent-catch', () => {
  it('flags empty catch and log-only catch', () => {
    const src =
      'try { a() } catch (e) {}\ntry { b() } catch (e) { console.log(e) }\n'.split('\n')
    // operate on multi-line variant too
    const multi = 'try {\n  x()\n} catch (err) {\n  // ignore\n}\npromise.catch(() => {})\n'
    const f1 = run(silentCatch, makeCtx(src.join('\n')))
    const f2 = run(silentCatch, makeCtx(multi))
    expect(f1.length).toBe(2)
    expect(f2.length).toBe(2)
  })
  it('flags python pass-swallowing', () => {
    const src = 'try:\n    x()\nexcept:\n    pass\ntry:\n    y()\nexcept Exception:\n    pass\ntry:\n    z()\nexcept ValueError:\n    pass\n'
    const f = run(silentCatch, makeCtx(src, 'python'))
    expect(f.length).toBe(2)
  })
  it('passes rethrowing catches and quoted text', () => {
    const src = 'try { x() } catch (e) { throw new AppError("db down", { cause: e }) }\nlogger.warn("caught .catch(() => {}) in string")\n'
    expect(run(silentCatch, makeCtx(src)).length).toBe(0)
  })
  it('skips test files (assertion idioms are deliberate)', () => {
    const src = 'try:\n    raise Exception("dummy")\nexcept Exception:\n    pass\n'
    expect(run(silentCatch, makeCtx(src, 'python', 'tests/test_ctx.py')).length).toBe(0)
  })
  it('skips python except-pass documented by a comment', () => {
    const src = 'try:\n    x()\nexcept Exception:\n    # Keep the value as a string if loading failed.\n    pass\n'
    expect(run(silentCatch, makeCtx(src, 'python')).length).toBe(0)
  })
})

describe('inline suppression', () => {
  it('maps same-line and next-line directives', () => {
    const lines = [
      'a() // vibe-debt-ignore silent-catch,dead-code',
      '// vibe-debt-ignore-next-line llm-slop',
      'b()',
      'c() // vibe-debt-ignore',
    ]
    const m = suppressionMap(lines)
    expect(m.get(0)).toEqual(new Set(['silent-catch', 'dead-code']))
    expect(m.get(2)).toEqual(new Set(['llm-slop']))
    expect(m.get(3)).toBe('all')
  })
  it('analyzeFile drops suppressed findings and keeps others', () => {
    const source =
      'try { x() } catch (e) {} // vibe-debt-ignore silent-catch\ntry { y() } catch (e) {}\n'
    const f = {
      absPath: '/virtual/src/app.ts',
      relPath: 'src/app.ts',
      language: 'typescript' as const,
      source,
      lines: source.split('\n'),
    }
    const report = analyzeFile(f, emptyProject(), [silentCatch])
    expect(report.findings.map((fd) => fd.line)).toEqual([2])
  })
})

describe('dead-code', () => {
  it('flags unreachable statements', () => {
    const src = 'function f() {\n  return 1\n  console.log("never")\n}\n'
    expect(run(deadCode, makeCtx(src)).length).toBe(1)
  })
  it('does not flag multi-line returns', () => {
    const src = 'function f() {\n  return {\n    a: 1,\n    b: 2,\n  }\n}\n'
    expect(run(deadCode, makeCtx(src)).length).toBe(0)
  })
  it('flags unreachable python code but not sibling defs', () => {
    const bad = 'def f():\n    return 1\n    x = compute()\n\ndef g():\n    pass\n'
    const f = run(deadCode, makeCtx(bad, 'python'))
    expect(f.length).toBe(1)
    expect(f[0]!.line).toBe(3)
  })
})

describe('llm-slop', () => {
  it('flags chatbot vocabulary and disclaimers', () => {
    const src =
      '// Certainly, this works\nconst a = 1\n// For simplicity we skip auth here\nconst b = 2\n// In a real application you would use a database\nconst c = 3\n'
    expect(run(llmSlop, makeCtx(src)).length).toBe(3)
  })
  it('flags emoji-padded logs', () => {
    const src = 'console.log("🚀 Server ready")\n'
    expect(run(llmSlop, makeCtx(src)).length).toBe(1)
  })
  it('passes human comments', () => {
    const src = '// use exponential backoff; see BUG-123\nconst a = 1\n'
    expect(run(llmSlop, makeCtx(src)).length).toBe(0)
  })
})

describe('hallucinated-deps', () => {
  it('flags packages missing from package.json', () => {
    const project = emptyProject({
      npmDeps: new Set(['express']),
      dirDeps: [{ dir: '', deps: new Set(['express']) }],
    })
    const src = "import express from 'express'\nimport { magic } from 'react-rainbow-confetti'\n"
    const f = run(hallucinatedDeps, makeCtx(src, 'typescript', 'src/a.ts', project))
    expect(f.length).toBe(1)
    expect(f[0]!.message).toContain('react-rainbow-confetti')
  })
  it('skips when no manifest exists', () => {
    const src = "import { z } from 'zod'\n"
    expect(run(hallucinatedDeps, makeCtx(src, 'typescript', 'src/a.ts', emptyProject())).length).toBe(0)
  })
  it('skips builtins and relative paths', () => {
    const project = emptyProject({ dirDeps: [{ dir: '', deps: new Set() }] })
    const src = "import fs from 'node:fs'\nimport { x } from './local'\nimport { y } from '@scope/pkg'\n"
    const p2 = emptyProject({ dirDeps: [{ dir: '', deps: new Set(['@scope/pkg']) }] })
    expect(run(hallucinatedDeps, makeCtx(src, 'typescript', 'src/a.ts', project)).length).toBe(1)
    expect(run(hallucinatedDeps, makeCtx(src, 'typescript', 'src/a.ts', p2)).length).toBe(0)
  })
  it('flags python imports outside requirements', () => {
    const project = emptyProject({
      pythonDeps: new Set(['requests']),
      files: new Set(['requirements.txt', 'app/main.py', 'utils/helpers.py']),
    })
    const src = 'import os\nimport requests\nfrom pandas import DataFrame\nfrom . import helpers\n'
    const f = run(hallucinatedDeps, makeCtx(src, 'python', 'app/main.py', project))
    expect(f.length).toBe(1)
    expect(f[0]!.message).toContain('pandas')
  })
})

describe('giant-function', () => {
  const body = Array.from({ length: 180 }, (_, n) => `  const v${n} = ${n}`).join('\n')
  it('flags 150+ line functions', () => {
    const src = `function huge() {\n${body}\n  return v1\n}\n`
    expect(run(giantFunction, makeCtx(src)).length).toBe(1)
  })
  it('passes normal functions', () => {
    expect(run(giantFunction, makeCtx(CLEAN)).length).toBe(0)
  })
})

describe('phantom-abstractions', () => {
  it('flags unused interfaces and dangling managers', () => {
    const src = 'interface UnusedThing {\n  a: string\n}\n\nclass DataOrchestrator {\n  run() {}\n}\n\nconst used: number = 1\n'
    expect(run(phantomAbstractions, makeCtx(src)).length).toBe(2)
  })
  it('passes used or exported declarations', () => {
    const src = 'export interface Thing {\n  a: string\n}\n\ninterface Inner {\n  b: number\n}\n\nconst x: Inner = { b: 1 }\n'
    expect(run(phantomAbstractions, makeCtx(src)).length).toBe(0)
  })
})

describe('generic-names', () => {
  it('flags result/result2 sibling declarations', () => {
    const src = 'const result = compute()\nconst result2 = computeMore()\n'
    expect(run(genericNames, makeCtx(src)).length).toBe(1)
  })
  it('passes legitimate identifiers', () => {
    const src = 'const sha256 = hash(x)\nconst utf8 = encode(y)\n'
    expect(run(genericNames, makeCtx(src)).length).toBe(0)
  })
})

describe('debug-logs', () => {
  it('flags dense leftover console.logs', () => {
    const lines = ['function f(x: number) {']
    for (let i = 0; i < 8; i++) lines.push(`  console.log("step ${i}", x)`, `  x += ${i}`)
    lines.push('  return x', '}')
    expect(run(debugLogs, makeCtx(lines.join('\n'))).length).toBeGreaterThanOrEqual(5)
  })
  it('passes occasional structured logging via console.error', () => {
    const src = 'try { f() } catch (e) { console.error(e) }\ntry { g() } catch (e) { console.error(e) }\n'
    expect(run(debugLogs, makeCtx(src)).length).toBe(0)
  })
})

describe('defensive-bloat', () => {
  it('flags === true and JSON round-trip clones', () => {
    const src = 'if (ok === true) go()\nconst copy = JSON.parse(JSON.stringify(orig))\n'
    expect(run(defensiveBloat, makeCtx(src)).length).toBe(2)
  })
  it('passes the words inside string literals', () => {
    const src = 'const msg = "compare x === true here"\n'
    expect(run(defensiveBloat, makeCtx(src)).length).toBe(0)
  })
})

describe('comment-flood', () => {
  it('flags comment-heavy files', () => {
    let src = ''
    for (let i = 0; i < 60; i++) src += `// explaining helper ${i} in exhaustive detail\n`
    for (let i = 0; i < 50; i++) src += `const x${i} = ${i}\n`
    expect(run(commentFlood, makeCtx(src)).length).toBe(1)
  })
  it('passes balanced files', () => {
    let src = ''
    for (let i = 0; i < 40; i++) src += `// note ${i}\n`
    for (let i = 0; i < 80; i++) src += `const y${i % 40}v = ${i}\n`
    src = src.replace(/const y(\d+)v =/g, (_, d) => `const v${d}a =`)
    src = src.replace(/v0a|v1a|v2a|v3a/g, (m) => m.replace(/\d/, ''))
    expect(run(commentFlood, makeCtx(src)).length).toBe(0)
  })
})

describe('copy-paste', () => {
  const dupBlock = [
    'const payload = normalizeInput(user)',
    'const budgeted = trimToLimit(payload)',
    'const stamped = applyDefaults(budgeted)',
    'const sealed = sealForTransport(stamped)',
    'const verified = runSchemaChecks(sealed)',
    'return finalizeReport(verified)',
  ].map((l) => '  ' + l).join('\n')
  it('flags identical blocks across files', () => {
    const a = makeCtx(`function processA(user: any) {\n${dupBlock}\n}\n`, 'typescript', 'src/a.ts')
    const b = makeCtx(`function processB(user: any) {\n${dupBlock}\n}\n`, 'typescript', 'src/b.ts')
    const f = detectCopyPaste([a, b])
    expect(f.length).toBe(1)
    expect(f[0]!.ruleId).toBe(copyPaste.id)
  })
  it('does not flag shifted self-windows', () => {
    const a = makeCtx(`function processA(user: any) {\n${dupBlock}\n}\n`, 'typescript', 'src/a.ts')
    expect(detectCopyPaste([a]).length).toBe(0)
  })
})

describe('scoring & fixtures', () => {
  const clean = analyzeProject(join(HERE, 'fixtures/clean-project'))
  const slop = analyzeProject(join(HERE, 'fixtures/slop-project'))

  it('clean fixture grades A or B', () => {
    expect(clean.score).toBeLessThan(30)
    expect(['A', 'B']).toContain(gradeOf(clean.score))
  })
  it('slop fixture grades C or worse', () => {
    expect(slop.score).toBeGreaterThan(45)
    expect(slop.findings.length).toBeGreaterThan(8)
  })
  it('computeScore handles empty input', () => {
    expect(computeScore([]).score).toBe(0)
  })
})

describe('badge', () => {
  it('renders valid svg with score and grade', () => {
    const svg = badgeSvg(50, 'C')
    expect(svg).toContain('<svg')
    expect(svg).toContain('50/100')
    expect(svg).toContain('#dfb317')
  })
})
