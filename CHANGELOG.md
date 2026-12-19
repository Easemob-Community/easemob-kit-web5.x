# 变更日志（CHANGELOG）

本文档记录 `easemob-uikit-web5.x`（`@emkit/core` / `@emkit/vue` 等）各版本的变更内容。

## [0.1.5] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.5
- **修改内容**：
  - 修复所有 Vue 页面中与 `spec/catalog.json` 不一致的 `Intents.*` 常量名（`contactsAddTap`、`contactListRequestsTap`、`contactListGroupsTap`、`conversationsNewChatTap`、`groupDetailMembersTap`、`chatInfoTap`、`conversationTap`），解决点击加好友、新的朋友、群聊、发起聊天等按钮无响应的问题。
  - 将 `contacts.addTap` 默认接入 `NewChatPage`（`addFriend` 模式），增强 `NewChatPage` 搜索用户后一键“加好友”（进入 `contact.addFlow` 填附言发送申请）与“发消息”能力。
  - 新增通讯录加好友全链路集成测试（全库 22 个用例全部通过）。

## [0.1.4] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.4
- **修改内容**：
  - 按 `design/uikit-design.html` W2/W3 设计稿升级 `@emkit/vue` 桌面端为标准四区 IM 布局：最左侧 56px 深色图标 Rail（Logo、未读角标、通讯录、用户头像）+ 264px 会话列表（搜索框 + 全部/单聊/群聊筛选胶囊）+ 聊天主区（顶部紧凑单行不折行标题栏 + 桌面工具栏 + 多行 `textarea` 输入区 `Enter 发送 · Shift+Enter 换行`）+ 268px 可折叠右侧资料栏。
  - 修复桌面模式下点击会话额外弹出全屏 `chat` 遮盖层的问题，并将桌面端流程步骤页升级为居中弹窗卡片。
  - 补充桌面布局与不弹遮盖层的集成测试断言。

## [0.1.3] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.3
- **修改内容**：
  - 新增 `NewChatPage.vue`（对应 `PageIds.newChat`），补齐一期全部目的地页面并注册到 `registerVuePages`。
  - 新增 `packages/vue/vite.config.ts` 单包构建配置（内联 `@emkit/core`，仅外部化 `vue` 与 `easemob-websdk`），根目录新增 `build:vue` 与 `pack:vue` 脚本，输出 `dist/index.mjs`、`dist/index.cjs` 与 `dist/style.css`。
  - 优化 `EmKitError` 对 `cause` 属性的赋值方式，消除宿主项目使用 `ES2020` `tsconfig` 时的 `TS4113` 编译冲突。

## [0.1.2] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.2
- **修改内容**：
  - 新增 `@emkit/vue` 一期基础层：翡翠绿亮暗双主题 Token（`theme.ts`）、响应式数据订阅 Composables 与视口断点检测（`composables.ts`）、Vue 导航适配层（`nav-adapter.ts`，支持内置栈 + `popstate` 转 `back` 及 `vue-router` 接入）。
  - 新增通用交互容器与消息渲染器：`ActionSheet.vue`（底部面板/气泡菜单/悬停栏，开放 `header`/`item`/`footer` 插槽）、`PlusPanel.vue`（默认 4x2 分页网格与页码圆点，内置 9 项 + 宿主扩展）、`MessageBubble.vue`、`TextBubble.vue`、`MediaBubble.vue`、`LocationBubble.vue`、`UserCardBubble.vue`。
  - 新增自适应双布局宿主 `KitHost.vue`（移动端 H5 单栏 + 桌面端三栏）及一期全部目的地页面（会话列表、聊天页、通讯录、好友申请列表、用户资料、群列表、群详情、群成员列表）与步骤页面（成员多选、联系人单选、申请附言、群信息表单、确认弹窗、示例位置页、录音页）。
  - 新增 `@emkit/vue` 入口与内置插件 UI 自动绑定（`packages/vue/src/index.ts`），以及组件集成测试（`vue-kit.test.ts`，全库 3 个测试文件共 21 个用例全部通过）。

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
