import { defineRule, mk, isTestFile } from './define'
import type { Finding, RuleContext } from '../core/types'

const DECL = /\b(?:const|let|var|function)\s+([A-Za-z_$][\w$]*)\s*(?:[:=(]|<\/)/g

function stemOf(name: string): string {
  return name.replace(/\d+$/, '')
}

export const genericNames = defineRule(
  'generic-names',
  'Numbered clones',
  'Identifiers like `result` + `result2` + `handleData2`: when the model needed a second variable it just appended a digit.',
  'low',
  0.7,
  (ctx) => {
    const out: Finding[] = []
    if (isTestFile(ctx.relPath)) return out
    if (!['typescript', 'javascript', 'python', 'go', 'rust', 'java'].includes(ctx.language)) return out
    const names = new Map<string, number[]>() // stem -> occurrences with numbered suffix
    const plain = new Set<string>() // declared names without trailing digit
    const testStart = ctx.language === 'rust' ? ctx.lines.findIndex((l) => /^\s*#\[cfg\(test\)\]/.test(l)) : -1
    for (let i = 0; i < ctx.lines.length; i++) {
      const raw = ctx.lines[i]!
      if (testStart >= 0 && i >= testStart) continue
      DECL.lastIndex = 0
      let mm: RegExpExecArray | null
      while ((mm = DECL.exec(raw))) {
        const name = mm[1]!
        if (name === 'tmp' || name === 'temp' || name === 'dummy' || name === 'data') continue
        const stem = stemOf(name)
        if (stem !== name && stem.length >= 3) {
          const list = names.get(stem) ?? []
          list.push(i)
          names.set(stem, list)
        } else if (!/\d/.test(name)) {
          plain.add(stem)
        }
      }
    }
    for (const [stem, occurrences] of names) {
      const numbered = plain.has(stem)
      if (numbered) {
        for (const line of occurrences) {
          const name = line >= 0 ? ctx.lines[line]!.match(new RegExp(`\\b(${stem}\\d+)\\b`))?.[1] ?? `${stem}N` : `${stem}N`
          out.push(mk(genericNames, ctx, line, `\`${name}\` — a digit was appended instead of a real name`, 0.9))
        }
      } else if (occurrences.length > 1) {
        for (const line of occurrences.slice(1)) {
          out.push(mk(genericNames, ctx, line, `Numbered sibling of \`${stem}\` declarations`, 0.7))
        }
      }
    }
    return out
  },
)
