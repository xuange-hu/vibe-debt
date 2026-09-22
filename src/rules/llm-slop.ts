import { commentBody, isCommentLine } from '../core/utils'
import { defineRule, mk, isTestFile } from './define'
import type { Finding, RuleContext } from '../core/types'

const PHRASES: [RegExp, string][] = [
  [/\bcertainly[,!.]/i, 'Chatbot filler leaked into a comment'],
  [/\bas an ai\b|\blanguage model\b/i, 'LLM self-reference'],
  [/\bdeep[- ]dives?\b|\bdelve\b/i, '"deep dive / delve" — favorite LLM vocabulary'],
  [/\bseamless(ly)?\b/i, '"seamless" — marketing prose in source code'],
  [/\brobust\b/i, '"robust" — unfalsifiable adjective'],
  [/\bcomprehensive\b/i, '"comprehensive" — unfalsifiable adjective'],
  [/\bthis (file|module|class|function|method|helper|component)s? (is (designed|intended) to|contains|provides|handles)\b/i, 'Narrating header comment'],
  [/\bfor now\b/i, '"for now" — the code knows it is a placeholder'],
  [/\bfor (simplicity|brevity|demonstration purposes?)\b/i, '"for simplicity" — toy code shipped to prod'],
  [/\bin a (real|production) (application|scenario|setup|world|system)\b/i, '"in a real app" disclaimer'],
  [/\bmock(ed)? (implementation|data|code|version)\b/i, 'Mock left in the codebase'],
  [/\bplaceholder\b/i, 'Placeholder marker'],
  [/\bTODO:?\s*(implement|finish|fill|complete|write|add)\b/i, 'Unfinished generator stub'],
  [/\bfeel free\b|\bof course\b/i, 'Chatbot voice'],
  [/\bleverage(s|d|ing)?\b/i, '"leverage" as a verb'],
]

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u
const LOG_CALL = /\bconsole\.\w|\bprint\s*\(|\blg\(|\bdebug\(|\bfmt\.Print|\bprintln!|\blogger\./

export const llmSlop = defineRule(
  'llm-slop',
  'LLM tells',
  'Chatbot vocabulary, "in a real app…" disclaimers and emoji decorations — fingerprints of copy-pasted model output.',
  'low',
  0.6,
  (ctx) => {
    const out: Finding[] = []
    const { lines, language } = ctx
    if (isTestFile(ctx.relPath)) return out
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i]!
      const isComment = isCommentLine(raw, language) || /^\s*\*[^*/]/.test(raw) || /^\s*\/\*/.test(raw)
      if (isComment) {
        const body = commentBody(raw, language)
        if (body.length < 4) continue
        for (const [re, why] of PHRASES) {
          if (re.test(body)) {
            out.push(mk(llmSlop, ctx, i, why, 0.85))
            break
          }
        }
      } else if (EMOJI.test(raw) && LOG_CALL.test(raw)) {
        out.push(mk(llmSlop, ctx, i, 'Emoji-decorated log line — signature output styling', 0.9))
      }
    }
    return out
  },
)
