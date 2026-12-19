# 变更日志（CHANGELOG）

本文档记录 `easemob-uikit-web5.x`（`@emkit/core` / `@emkit/vue` 等）各版本的变更内容。

## [0.1.1] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.1
- **修改内容**：
  - 落地 `@emkit/core` 一期核心架构骨架（`kit.ts`、`flows.ts`、`types.ts`、`errors.ts`、`location.ts` 及 `spec/catalog.json` 生成代码）。
  - 实现 Web 数据层（`packages/core/src/data-layer.ts`）：完整注册一期数据类操作（登录、会话、消息、联系人与好友申请、群组），支持主键幂等 upsert、发送中本地 ID 替换与别名保留、`MODERATION_001` 内容审核错误识别、`beforeSend`/`afterReceive` 中间件、重连对账、Token 自动续期与登出数据清理。
  - 实现一期内置插件（`packages/core/src/plugins/builtin.ts`）：包含 `builtin.location`、`builtin.contact`、`builtin.media`、`builtin.voice`、`builtin.dialog` 及无头默认 UI 绑定，支持通过 `replaces` 替换。
  - 补齐 `@emkit/core` 统一导出入口（`packages/core/src/index.ts`）。
  - 修复 `kit.ts` 中 `validateFlows` 映射 `FlowStepSpecs` 键名与 `FlowNames` 名称不一致的问题，修复 `errors.ts`/`flows.ts`/`kit.ts` 严格 TypeScript 类型检查问题。
  - 新增 `@emkit/core` 单元测试（`kit.test.ts`、`data-layer.test.ts`，共 16 个用例全部通过）。
