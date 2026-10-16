/**
 * `--fail-on` 阈值判定（纯逻辑，便于单测）。
 *
 * 原先这段判定内联在 `cli.ts` 的 action 回调里，依赖 `process.exit`，
 * 无法被单元测试覆盖；抽出后 CLI 只负责"按结果决定退出码"。
 */

export interface ThresholdResult {
  /** 阈值本身是否合法（非法时 CLI 应退出码 2） */
  ok: boolean
  /** 阈值非法时的提示文案 */
  error?: string
  /** 阈值合法且已越过（CLI 应退出码 1） */
  breached: boolean
}

const GRADE_ORDER = ['A', 'B', 'C', 'D', 'F'] as const

/**
 * 判定是否越过阈值。
 *
 * 阈值可以是分数（`30`，score > 30 即越线）或等级（`C`，当前等级不优于 C 即越线）。
 * 空字符串视为"不设门禁"。
 */
export function evaluateThreshold(
  score: number,
  grade: string,
  raw: string | undefined | null,
): ThresholdResult {
  const t = String(raw ?? '').trim()

  // 未设置 / 空值：不做门禁
  if (t === '') {
    return { ok: true, breached: false }
  }

  const numeric = Number(t)
  if (!Number.isNaN(numeric)) {
    return { ok: true, breached: score > numeric }
  }

  const targetIndex = GRADE_ORDER.indexOf(t.toUpperCase() as (typeof GRADE_ORDER)[number])
  if (targetIndex === -1) {
    return {
      ok: false,
      error: `invalid --fail-on value: ${t} (use a score like 40 or a grade like C)`,
      breached: false,
    }
  }

  const currentIndex = GRADE_ORDER.indexOf(grade.toUpperCase() as (typeof GRADE_ORDER)[number])
  // 目标等级不在表内时按"未越线"处理，避免误杀
  if (currentIndex === -1) {
    return { ok: true, breached: false }
  }

  return { ok: true, breached: currentIndex >= targetIndex }
}
