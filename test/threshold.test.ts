import { describe, expect, it } from 'vitest'
import { evaluateThreshold } from '../src/core/threshold'

describe('evaluateThreshold — 数值阈值', () => {
  it('分数超过阈值即越线', () => {
    expect(evaluateThreshold(45, 'C', '30').breached).toBe(true)
  })

  it('分数未超过阈值不越线', () => {
    expect(evaluateThreshold(15, 'B', '30').breached).toBe(false)
  })

  it('恰好等于阈值不算越线（严格大于）', () => {
    expect(evaluateThreshold(30, 'C', '30').breached).toBe(false)
  })

  it('会 trim 掉空白', () => {
    expect(evaluateThreshold(45, 'C', '  30  ').breached).toBe(true)
  })

  it('0 是合法阈值', () => {
    expect(evaluateThreshold(1, 'B', '0').breached).toBe(true)
    expect(evaluateThreshold(0, 'A', '0').breached).toBe(false)
  })
})

describe('evaluateThreshold — 等级阈值', () => {
  it('等级达到目标即越线（>= 比较）', () => {
    expect(evaluateThreshold(50, 'C', 'C').breached).toBe(true)
    expect(evaluateThreshold(70, 'D', 'C').breached).toBe(true)
    expect(evaluateThreshold(90, 'F', 'C').breached).toBe(true)
  })

  it('等级优于目标不越线', () => {
    expect(evaluateThreshold(10, 'A', 'C').breached).toBe(false)
    expect(evaluateThreshold(25, 'B', 'C').breached).toBe(false)
  })

  it('等级大小写不敏感', () => {
    expect(evaluateThreshold(50, 'C', 'c').breached).toBe(true)
    expect(evaluateThreshold(50, 'c', 'C').breached).toBe(true)
  })

  it('当前等级不在 A–F 表内时按未越线处理（避免误杀）', () => {
    const r = evaluateThreshold(50, 'X', 'C')
    expect(r.ok).toBe(true)
    expect(r.breached).toBe(false)
  })
})

describe('evaluateThreshold — 非法输入与空值', () => {
  it('非数字且非等级时判定为非法', () => {
    const r = evaluateThreshold(50, 'C', 'Z')
    expect(r.ok).toBe(false)
    expect(r.breached).toBe(false)
    expect(r.error).toContain('invalid --fail-on value')
    expect(r.error).toContain('Z')
  })

  it('未设置阈值时不做门禁', () => {
    expect(evaluateThreshold(99, 'F', undefined)).toEqual({ ok: true, breached: false })
    expect(evaluateThreshold(99, 'F', null)).toEqual({ ok: true, breached: false })
  })

  it('空字符串视为未设置', () => {
    const r = evaluateThreshold(99, 'F', '   ')
    expect(r.ok).toBe(true)
    expect(r.breached).toBe(false)
  })

  it('合法输入永远带 ok=true', () => {
    for (const t of ['0', '30', '100', 'A', 'B', 'C', 'D', 'F', 'a']) {
      expect(evaluateThreshold(50, 'C', t).ok).toBe(true)
    }
  })
})
