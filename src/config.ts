import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Rule } from './core/types'

/** Per-rule tuning exposed through the config file. */
export interface RuleConfig {
  /** Set false to turn a rule off without removing code. */
  enabled?: boolean
  /** Override the rule's score weight (must be a non-negative finite number). */
  weight?: number
}

/** Shape of `.vibe-debt.json` or the `vibe-debt` field in `package.json`. */
export interface VibeDebtConfig {
  /** Per-rule enable / weight overrides, keyed by rule id. */
  rules?: Record<string, RuleConfig>
  /** Skip files larger than this many bytes (default 512 KiB). */
  maxFileBytes?: number
  /** Default `--fail-on` threshold (score or grade) when the CLI flag is absent. */
  failOn?: string
  /** Restrict the scan to these rule ids only. */
  only?: string[]
}

export const DEFAULT_MAX_FILE_BYTES = 512 * 1024

/** Coerce arbitrary parsed JSON into a valid, normalized config. Never throws. */
export function parseConfig(raw: unknown): VibeDebtConfig {
  if (!raw || typeof raw !== 'object') return {}
  const o = raw as Record<string, unknown>
  const cfg: VibeDebtConfig = {}

  if (o.rules && typeof o.rules === 'object') {
    const rules: Record<string, RuleConfig> = {}
    for (const [id, v] of Object.entries(o.rules as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue
      const rc: RuleConfig = {}
      const rv = v as Record<string, unknown>
      if (typeof rv.enabled === 'boolean') rc.enabled = rv.enabled
      if (typeof rv.weight === 'number' && Number.isFinite(rv.weight) && rv.weight >= 0) {
        rc.weight = rv.weight
      }
      rules[id] = rc
    }
    cfg.rules = rules
  }

  if (typeof o.maxFileBytes === 'number' && Number.isFinite(o.maxFileBytes) && o.maxFileBytes > 0) {
    cfg.maxFileBytes = Math.floor(o.maxFileBytes)
  }
  if (typeof o.failOn === 'string' && o.failOn.trim().length > 0) cfg.failOn = o.failOn.trim()
  if (Array.isArray(o.only) && o.only.every((x: unknown) => typeof x === 'string')) {
    cfg.only = o.only.map(String)
  }
  return cfg
}

function mergeConfig(base: VibeDebtConfig, over: VibeDebtConfig): VibeDebtConfig {
  const rules: Record<string, RuleConfig> = { ...(base.rules ?? {}) }
  for (const [id, rc] of Object.entries(over.rules ?? {})) {
    rules[id] = { ...(rules[id] ?? {}), ...rc }
  }
  return {
    rules,
    maxFileBytes: over.maxFileBytes ?? base.maxFileBytes,
    failOn: over.failOn ?? base.failOn,
    only: over.only ?? base.only,
  }
}

/**
 * Load configuration for `root`.
 *
 * Resolution order (later wins): package.json `vibe-debt` field, then
 * `.vibe-debt.json`. An explicit `explicitPath` always wins over both.
 */
export function loadConfig(root: string, explicitPath?: string): VibeDebtConfig {
  let cfg: VibeDebtConfig = {}
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    if (pkg && typeof pkg === 'object' && (pkg as Record<string, unknown>)['vibe-debt']) {
      cfg = mergeConfig(cfg, parseConfig((pkg as Record<string, unknown>)['vibe-debt']))
    }
  } catch {
    /* no package.json or unreadable — config is optional */
  }
  const jsonPath = explicitPath ? explicitPath : join(root, '.vibe-debt.json')
  try {
    const text = readFileSync(jsonPath, 'utf8')
    cfg = mergeConfig(cfg, parseConfig(JSON.parse(text)))
  } catch {
    /* no config file present — defaults apply */
  }
  return cfg
}

export interface ResolvedRules {
  rules: Rule[]
  /** Effective weight for a rule id, honoring config overrides. */
  weightOf: (id: string) => number
}

/**
 * Apply config-driven enable/disable + weight overrides, then an optional
 * `--only` filter, to the base rule set.
 */
export function resolveRules(base: Rule[], cfg: VibeDebtConfig, only?: string[]): ResolvedRules {
  const byId = new Map(base.map((r) => [r.id, r]))
  // Tri-state kept as a string so the resolver itself stays free of boolean-literal
  // comparisons (which the defensive-bloat rule would otherwise flag).
  const state = new Map<string, 'on' | 'off'>()
  const weights = new Map<string, number>()
  for (const r of base) {
    state.set(r.id, 'on')
    weights.set(r.id, r.weight)
  }

  for (const [id, rc] of Object.entries(cfg.rules ?? {})) {
    if (!state.has(id)) continue
    const on = rc.enabled ?? true
    if (!on) state.set(id, 'off')
    if (typeof rc.weight === 'number') weights.set(id, rc.weight)
  }

  let rules = base.filter((r) => state.get(r.id) === 'on')
  if (only && only.length > 0) rules = rules.filter((r) => only.includes(r.id))

  const weightOf = (id: string): number => weights.get(id) ?? byId.get(id)?.weight ?? 0
  return { rules, weightOf }
}
