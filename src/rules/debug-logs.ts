import { isCommentLine } from '../core/utils'
import { defineRule, mk, isTestFile } from './define'
import type { Finding, RuleContext } from '../core/types'

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u

function logPattern(language: string): RegExp {
  switch (language) {
    case 'python':
      return /^\s*print\s*\(|\bprint\s*\(/
    case 'go':
      return /\bfmt\.Print(?:ln|f)?\s*\(/
    case 'rust':
      return /\b(?:e)?println!\s*\(|\bprint!\s*\(/
    case 'ruby':
      return /^\s*puts\s|\bp\s*\(/
    case 'javascript':
    case 'typescript':
      return /\bconsole\.(?:log|debug|info)\s*\(|\bdebugger\b/
    default:
      return /\bconsole\.(?:log|debug)\s*\(|\bdebugger\b/
  }
}

export const debugLogs = defineRule(
  'debug-logs',
  'Leftover debug output',
  'High density of console.log/print statements — the debug session was never cleaned up before shipping.',
  'low',
  0.5,
  (ctx) => {
    const out: Finding[] = []
    if (isTestFile(ctx.relPath) || /(^|\/)(scripts?|cli|bin|benchmarks?|examples?)\//i.test(ctx.relPath)) return out
    // build.rs talks to cargo over stdout by protocol; vendored assets are somebody else's code.
    if (/(^|\/)build\.rs$/.test(ctx.relPath)) return out
    if (/(^|\/)(vendors?|third[-_]?party|[a-z0-9_-]+_assets)\//i.test(ctx.relPath)) return out
    if (/(^|\/)cli[^/]*\.(ts|js|mjs|cjs)$|(^|\/)main\.(py|go|ts|js)$/.test(ctx.relPath)) return out
    const re = logPattern(ctx.language)
    const hits: number[] = []
    for (let i = 0; i < ctx.lines.length; i++) {
      const raw = ctx.lines[i]!
      if (isCommentLine(raw, ctx.language)) continue
      if (/\bconsole\.error\b/.test(raw) && ctx.language !== 'python') {
        if (!re.test(raw.replace(/\bconsole\.error\b/, ''))) continue
      }
      if (!re.test(raw)) continue
      hits.push(i)
      if (EMOJI.test(raw)) {
        out.push(mk(debugLogs, ctx, i, 'Emoji-padded debug log', 0.9))
      }
    }
    const kloc = Math.max(hits.length ? Math.ceil((ctx.lines.length / 1000) * 10) / 10 : ctx.lines.length / 1000, 0.3)
    const density = hits.length / kloc
    if (hits.length >= 5 && density >= 2.5) {
      for (const line of hits.slice(0, 12)) {
        out.push(mk(debugLogs, ctx, line, 'Debug output left in shipped code', 0.7))
      }
    }
    return out
  },
)
