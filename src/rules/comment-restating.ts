import { commentBody, isCommentLine, isStatementLine, normalizePhrase, codeWords } from '../core/utils'
import { defineRule, mk, isTestFile } from './define'
import type { Finding } from '../core/types'

const EXPLAINERS =
  /\b(because|why|note[:s]?|caveat|hack|todo|fixme|xxx|warn|deprecat|important|see\b|e\.g\.|http|www\.|license|copyright|@param|@return|@throws|per\b|rfc|issue|bug|workaround|context|assumption|example|usage|slack|jira)/i

const VERBS: [string, RegExp][] = [
  ['increment', /\+\+|\+=/],
  ['decrement', /--|-=/],
  ['return', /\breturn\b/],
  ['returns', /\breturn\b/],
  ['set', /=[^=]/],
  ['assign', /=[^=]/],
  ['update', /=[^=]/],
  ['get', /\breturn\b|\.get\(/],
  ['fetch', /\bawait\b|\.get\(|\.fetch\(|\breturn\b/],
  ['check', /\bif\b|===|!==|\?\?|&&/],
  ['validate', /\bif\b|\bthrow\b|\.test\(/],
  ['call', /\w\(/],
  ['invoke', /\w\(/],
  ['run', /\w\(/],
  ['execute', /\w\(/],
  ['iterate', /\bfor\b|\bwhile\b|\.map\(|\.forEach\(|\.reduce\(/],
  ['loop', /\bfor\b|\bwhile\b/],
  ['print', /\bconsole\.\w|\bprint\(|\blg\./],
  ['log', /\bconsole\.\w|\bprint\(|\blg\./],
  ['create', /\bnew\b|create/i],
  ['init', /\bnew\b|init/i],
  ['add', /\.push\(|\.add\(|\+=/],
  ['append', /\.push\(|\.append\(/],
  ['remove', /\.delete\(|\.remove\(|\.splice\(|-=/],
  ['delete', /\.delete\(|\.remove\(|rm\b/],
  ['define', /\b(const|let|var|function|class|def|func|fn)\b/],
  ['declare', /\b(const|let|var|function|class|def|func|fn)\b/],
  ['parse', /parse|JSON\./i],
  ['open', /\.open\(|\bopen\b/],
  ['close', /\.close\(|\bclose\b/],
  ['convert', /convert|cast|Number\(|String\(|parseInt/i],
]

const LEAD_VERB = new RegExp(`^(${VERBS.map(([w]) => w).join('|')})\\b`, 'i')

function verbSymbolsFor(verb: string): RegExp | undefined {
  const v = verb.toLowerCase()
  return VERBS.find(([w]) => w === v)?.[1]
}

export const commentRestating = defineRule(
  'comment-restating',
  'Restating comments',
  'A comment that merely paraphrases the code on the next line ("// increment counter" over `counter++`). LLMs love these; they add noise and rot instantly.',
  'low',
  0.35,
  (ctx) => {
    const out: Finding[] = []
    const { lines, language } = ctx
    if (isTestFile(ctx.relPath)) return out
    for (let i = 0; i < lines.length - 1; i++) {
      const raw = lines[i]!
      if (!isCommentLine(raw, language)) continue
      const body = commentBody(raw, language)
      if (body.length < 3 || EXPLAINERS.test(body)) continue
      const next = lines[i + 1]!
      if (!isStatementLine(next) || isCommentLine(next, language)) continue
      // Go's tooling requires doc comments to open with the declared name; that's convention, not restating.
      if (language === 'go') {
        const lead = body.trim().split(/[\s.]/)[0] ?? ''
        if (lead.length >= 2 && next.includes(lead)) continue
      }
      // Rustdoc /// above an item or field declaration is the documented API-comment convention.
      if (language === 'rust' && /^\s*\/\/\//.test(raw)) {
        if (/^\s*(pub(\([a-z]+\)\s+)?)?(default_)?(fn|struct|enum|trait|impl|mod|type|const|static|union|unsafe)\b/.test(next)) continue
        if (/^\s*(pub\s+)?[a-z_][\w]*\s*:\s*[A-Za-z_]/.test(next)) continue
      }

      const verbMatch = body.match(LEAD_VERB)
      const rest = verbMatch ? body.slice(verbMatch[0].length) : body
      const tokens = normalizePhrase(rest)
      const allTokens = normalizePhrase(body)
      if (allTokens.length === 0) continue
      if (allTokens.length > 8) continue // long comments carry information

      const words = codeWords(next)
      const lowerNext = next.toLowerCase()
      const probe = tokens.length > 0 ? tokens : allTokens
      const hasVerb = Boolean(verbMatch)
      if (!hasVerb && probe.length < 3) continue // short noun comments are labels, not restatements
      const hit = probe.filter((t) => words.has(t) || lowerNext.includes(t)).length
      const overlap = hit / probe.length
      const verbOk = hasVerb ? verbSymbolsFor(verbMatch![0])?.test(next) ?? false : false
      const needed = hasVerb ? 0.8 : 0.85

      if ((overlap >= needed && probe.length >= (hasVerb ? 2 : 3)) || (verbOk && overlap >= 0.6)) {
        out.push(mk(commentRestating, ctx, i, `Comment restates the code: "${body}"`, 0.85))
      }
    }
    return out
  },
)
