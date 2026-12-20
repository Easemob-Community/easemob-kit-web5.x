# 变更日志（CHANGELOG）

## [0.1.9] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.1.9`
- **修改内容**：
  - 修复 `src/kit-setup.ts` 中 `ChatClient.init` 未开启联系人与群组自动同步的问题：补充 `enableSyncData: ['conversation', 'contact', 'group']` 与 `enableUserInfoSync: true`，确保登录后自动同步真实好友列表、群组列表及用户昵称/头像资料。

## [0.1.8] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.1.8`
- **修改内容**：
  - 修复 `src/kit-setup.ts` 中 `Ops.locationView` 使用 `override` 导致与内置插件 `builtin.location` 触发所有权冲突报错的问题，改为 `intercept` 拦截处理，确保真实登录后可正常进入主界面并查看位置卡片。

## [0.1.7] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.1.7`
- **修改内容**：
  - 新增 `src/components/LocationBubble.vue` 并在 `src/kit-setup.ts` 通过 `beforeSend` / `afterReceive` / `registerRenderer(MessageType.Location, LocationBubble)` 实现发送方与接收方统一渲染位置地图缩略图卡片（加载 `ext.thumbnailUrl`）。

## [0.1.6] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：0.1.6
- **修改内容**：
  - 严格对齐设计稿 `design/uikit-design.html` 的 `W1 Web 登录`、`W1b Web 注册` 与翡翠绿 `#0E8A78` + 浅灰白 `#F2F5F4` 视觉体系，新增独立认证组件 `src/components/AuthView.vue`（桌面端左翡翠绿渐变品牌介绍栏 + 右纯白表单卡片，移动端与窄屏自适应单栏）。
  - 支持顶部「登录 | 注册」分段切换条与底部「还没有账号？立即注册 / 已有账号？立即登录」切换链接、密码与确认密码显隐眼睛按钮、默认勾选的「保持登录状态」复选框（控制 `localStorage` 持久化）、回车提交、加载态防重复点击及清晰中文错误提示。
  - 完善注册模式闭环：新增确认密码一致性校验与选填昵称输入，点击「注册并登录」后自动完成注册、登录、调用 `PATCH /api/me` 保存昵称并同步至环信 SDK。

## [0.1.5] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.5
- **修改内容**：
  - 新增 `localStorage` 登录态持久化，刷新网页自动恢复登录（真实模式自动向 `server-demo` 拉取最新资料并续签环信 Token，离线模式直接恢复），仅在主动点击退出登录时清理。
  - 加号面板移除 Web 端不支持的“拍摄”按钮并将“相册”文案统一为“图片”。

## [0.1.4] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.4
- **修改内容**：
  - 对接 `server-demo` 真模糊搜索接口（`GET /api/users/search`），真实登录模式下搜索已注册用户返回真实数据；离线预览模式补齐演示好友与群聊数据。
  - 新增个人资料入口（左侧 Rail 顶部头像与顶部用户名徽标）及个人信息编辑弹窗，支持修改昵称、头像 URL（含快捷预设）与个人签名，保存时同步写入 `server-demo`（`PATCH /api/me`）与环信 SDK 用户属性。

## [0.1.3] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.3
- **修改内容**：
  - 在 `kit-setup.ts` 监听 `flow.completed` 事件，好友申请发送与建群完成后弹出宿主 Toast 提示。

## [0.1.2] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.2
- **修改内容**：
  - 将当前登录用户 `loggedInUser` 传入 `KitHost` 的 `currentUser` 属性，适配新版桌面端左侧深色 Rail 头像显示。

## [0.1.1] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.1
- **修改内容**：
  - 改造 `web-demo` 为 Vue 3 + Vite + TypeScript 应用，本地接入 `@emkit/vue` 与 `easemob-websdk` 5.x。
  - 新增 `src/api.ts` 对接 `server-demo` 注册、登录与环信 IM Token 续签接口。
  - 新增 `src/kit-setup.ts` 演示 `defaultKit.setup`、自定义加号面板按钮（红包/投票/收藏）、`feature.unavailable`（“下期见”）等事件监听及 `contact.searchUser` 覆写，并提供离线预览模式。
  - 新增 `src/App.vue` 支持布局切换（自适应/桌面三栏/移动单栏）、亮暗主题切换与全局 Toast 容器。
  - 通过 `tsc --noEmit && vite build` 生产构建验证。
