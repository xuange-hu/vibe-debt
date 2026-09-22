import type { Rule } from '../core/types'
import { commentRestating } from './comment-restating'
import { silentCatch } from './silent-catch'
import { deadCode } from './dead-code'
import { llmSlop } from './llm-slop'
import { hallucinatedDeps } from './hallucinated-deps'
import { giantFunction } from './giant-function'
import { phantomAbstractions } from './phantom-abstractions'
import { genericNames } from './generic-names'
import { debugLogs } from './debug-logs'
import { defensiveBloat } from './defensive-bloat'
import { commentFlood } from './comment-flood'
import { copyPaste } from './copy-paste'

export const rules: Rule[] = [
  silentCatch,
  deadCode,
  hallucinatedDeps,
  giantFunction,
  copyPaste,
  phantomAbstractions,
  commentRestating,
  llmSlop,
  debugLogs,
  genericNames,
  defensiveBloat,
  commentFlood,
]

export const rulesById = new Map(rules.map((r) => [r.id, r]))
export { detectCopyPaste } from './copy-paste'
