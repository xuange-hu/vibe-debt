import type { Finding, Rule, RuleContext } from '../core/types'

export function defineRule(
  id: string,
  title: string,
  blurb: string,
  severity: Rule['severity'],
  weight: number,
  detect: (ctx: RuleContext) => Finding[],
): Rule {
  return { id, title, blurb, severity, weight, detect }
}

export function mk(
  rule: Rule,
  ctx: RuleContext,
  lineIdx: number,
  message: string,
  confidence = 1,
  snippet?: string,
): Finding {
  return {
    ruleId: rule.id,
    file: ctx.relPath,
    line: lineIdx + 1,
    severity: rule.severity,
    confidence,
    message,
    snippet: (snippet ?? ctx.lines[lineIdx] ?? '').trim().slice(0, 160),
  }
}

export function isTestFile(relPath: string): boolean {
  return /(^|\/)(tests?|__tests__|spec|examples?|samples?|demos?|docs?)\//i.test(relPath)
    || /\.(test|spec)\.[cm]?[jt]sx?$/i.test(relPath)
    || /_test\.(go|py)$/i.test(relPath)
    || /(^|\/)test_[^/]+\.py$/i.test(relPath)
}
