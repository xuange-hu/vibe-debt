import { BLOCK_COMMENT_LANGS } from '../core/languages'
import { isCommentLine } from '../core/utils'
import { defineRule, mk } from './define'
import type { Finding, RuleContext } from '../core/types'

export const commentFlood = defineRule(
  'comment-flood',
  'Wall of comments',
  'File where comment lines outnumber code lines — JSDoc on every one-line getter. Volume of prose is not documentation.',
  'low',
  0.6,
  (ctx) => {
    const out: Finding[] = []
    let commentLines = 0
    let codeLines = 0
    let inBlock = false
    const blockAware = BLOCK_COMMENT_LANGS.has(ctx.language)
    const { lines, language } = ctx
    const TAGGED_DOC = /^\s*(?:(\/\/|#|\*+)\s*)?@(?:param|return|returns|example|see|deprecated|typedef|api|namespace|memberof|abstract|access|throws|author|since|version|property|type|caption|description)\b/
    // skip only a leading shebang/blank run or a block-comment license header
    let start = 0
    while (start < lines.length && !lines[start]!.trim()) start++
    if (start < lines.length && /^\s*(\/\/!|#!)/.test(lines[start]!)) start++
    if (start < lines.length && blockAware && /^\s*\/\*/.test(lines[start]!)) {
      while (start < Math.min(lines.length, 60)) {
        const done = (lines[start] ?? '').includes('*/')
        start++
        if (done) break
      }
    }
    inBlock = false
    for (let i = start; i < lines.length; i++) {
      const raw = lines[i]!
      if (blockAware && inBlock) {
        if (!TAGGED_DOC.test(raw) && !/^\s*\*\s*$/.test(raw)) commentLines++
        if (raw.includes('*/')) inBlock = false
        continue
      }
      if (!raw.trim()) continue
      if (isCommentLine(raw, language)) {
        if (!TAGGED_DOC.test(raw)) commentLines++
        continue
      }
      if (blockAware && /^\s*\/\*/.test(raw)) {
        const opener = /^\s*\/\*\*/.test(raw) && !raw.includes('*/')
        if (!opener && !TAGGED_DOC.test(raw)) commentLines++
        if (!raw.includes('*/')) inBlock = true
        continue
      }
      codeLines++
    }
    if (codeLines >= 40 && commentLines > codeLines * 1.05) {
      out.push(
        mk(commentFlood, ctx, start, `${commentLines} comment lines vs ${codeLines} code lines`, 0.8),
      )
    }
    return out
  },
)
