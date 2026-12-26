# Changelog

All notable changes to **vibe-debt** are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/).

## [0.1.2] - 2026-12-26

### 安全与依赖
- 开发依赖升级：`vitest` 2.1.9 → 4.1.12、新增 `vite` ^8.4.6，并通过 `overrides` 把 `esbuild` 提升到 `^0.28.2`；`npm audit` 由 7 条（含 3 条 critical：vitest/vite/tinypool）降为 0 条。测试与 `typecheck`/`build` 全部通过（101 例）。
- 说明：新版 vitest/vite 要求 Node 20.19+ 或 22.12+，CI 的 Node 20 满足；CLI 运行时仍为 Node 18+。

### Added
- `docs/comparison.md`：与 linter / 类型检查器 / SAST / LLM review 的定位对比，解释 vibe-debt 的适用边界。
- `src/config.ts`：`.vibe-debt.json` / `package.json` 配置支持（按规则开关、`only`、`exclude`），
  CLI 新增 `--config`。
- 四条新规则：`loose-any`（导出签名上的 `any`）、`leftover-todos`（TODO/FIXME 堆积）、
  `magic-numbers`（硬编码魔数）、`deep-nesting`（六层以上嵌套）。规则总数 12 → 16。
- `--json` 报告输出（`src/report/json.ts`）与 schema 稳定性测试。
- 大仓库健壮性：忽略二进制 / 非源码文件，尊重体积上限。
- `docs/rules.md`：规则目录与调参指南（同时修复 README 中指向该文件的失效链接）。

### Tests
- 新增 `test/threshold.test.ts`（13 例），测试总数 76 → 89。

### Changed
- 把 `--fail-on` 阈值判定从 `cli.ts` 的 action 回调里抽到纯函数
  `src/core/threshold.ts` 的 `evaluateThreshold()`：原先这段逻辑与 `process.exit` 耦合、
  无法单测，抽出后 CLI 只负责按结果决定退出码。同时补上"当前等级不在 A–F 表内则按未越线
  处理"的兜底，避免异常等级误杀 CI。
- `tsc --noEmit` 通过；自扫描得分 15（B），`--fail-on 30` dogfood 门禁通过。

## [0.1.0] - 2026-09-24

- Published to npm as `vibe-debt`.
- `npx vibe-debt <repo>` scores how much of a codebase was likely written by a machine.
- 12 built-in rules; 51/51 tests passing.
- CI (ci.yml) + dynamic badge (badge.yml) wired up.
