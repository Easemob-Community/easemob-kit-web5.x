# 变更日志（CHANGELOG）

本文档记录 `easemob-uikit-web5.x`（`@emkit/core` / `@emkit/vue` / `@emkit/plugin-*` 等）各版本的变更内容。

## [0.2.4] - 2026-12-21

- **修改人**：dujiepeng
- **修改时间**：2026-12-21
- **修改版本**：`0.2.4`
- **修改内容**：
  - **补齐用户资料实时渲染与批量拉取能力（`@emkit/core`）**：
    - `SetupOptions` 新增可选 `profileProvider`；`KitData` 新增 `getCurrentUserId`、`subscribeUsers`、`getUsersSnapshot`、`upsertUsers`、`fetchUserProfiles` 接口。
    - `fetchUserProfiles` 支持按需去重、优先走宿主 `profileProvider`、未覆盖部分自动兜底调用环信 SDK `userInfoManager.getUserInfoByUserId`，并将结果幂等写回数据层。
    - `upsertUsers` 支持精确合并与清空头像，并自动联动刷新单聊会话名称/头像、好友列表缓存与全部订阅者。
  - **统一头像组件与全页面头像/昵称实时渲染（`@emkit/vue`）**：
    - 新增统一头像组件 `EmAvatar.vue` 与响应式组合式函数 `useUsers`：有非空 `avatarUrl` 时渲染圆角 `<img>`，`@error` 加载失败或为空时优雅回退为稳定彩色首字占位，URL 更新后自动重新加载。
    - `MessageBubble.vue`、`ChatPage.vue`、`ConversationListPage.vue`、`ContactsPage.vue`、`UserProfilePage.vue`、`KitHost.vue` 以及置顶横幅 `PinnedBanner.vue`、引用块 `QuoteBubbleBlock.vue`、引用预览条 `QuoteComposerBar.vue` 全部升级为优先渲染真实头像与昵称，进入聊天页/会话列表/通讯录自动补齐缺失资料并实时响应变更。
  - **Demo 资料修改实时回写与 SDK 5.x 字段修复（`demo`）**：
    - `demo/src/App.vue` 在登录、恢复登录态与保存个人资料后立即调用 `defaultKit.upsertUsers` 写回数据层，确保已打开聊天页的消息气泡头像和昵称实时刷新无需刷新页面。
    - 修复 `demo/src/kit-setup.ts` 中 `syncOwnInfoToSdk` 传入环信 Web SDK 5.x `updateOwnInfo` 的头像字段名为标准驼峰 `avatarUrl`。
  - **定制化文档与实拍效果图补齐（`docs`）**：
    - 基于真实本地 Vite + `server-demo` + 环信 5.x Web SDK 实拍 4 张高清定制化对比截图至 `docs/images/custom/`（主题 Token、加号面板扩展、局部插槽、位置静态地图渲染器），并在 `docs/customization.md` 中插入并排对比表格。
  - **单测与版本号同步**：新增核心数据层与 Vue 组件头像/昵称实时渲染单测（全量 56 项通过），迭代版本号至 `0.2.4`。

## [0.2.3] - 2026-12-21

- **修改人**：dujiepeng
- **修改时间**：2026-12-21
- **修改版本**：`0.2.3`
- **修改内容**：
  - **厘清消息举报分层边界（`@emkit/core`）**：环信 5.x 已明确不再支持客户端消息举报，清理 `packages/core/src/data-layer.ts` 中 `SdkClientLike.chatManager.reportMessage` 接口声明与 `Ops.messageReport` 内尝试调用 `chatManager.reportMessage` 的代码；默认实现改为仅派发清晰的 `EventNames.feedback` 事件（`messageKey: 'message.report.unsupportedInSdk'`），明确提示宿主通过 `override(Ops.messageReport)` 对接业务 AppServer。
  - **Demo 对接业务服务端消息举报（`demo`）**：在 `demo/src/api.ts` 新增 `reportMessageOnServer`，并在 `demo/src/kit-setup.ts` 通过 `defaultKit.override(Ops.messageReport, ...)` 真实调用 `server-demo` 的 `POST ${apiBase}/api/messages/report`（携带 `Authorization: Bearer <sessionToken>` 及 `{ messageId, conversationId, conversationType, tag, reason }`），成功后派发 `EventNames.feedback` 提示「举报已提交至业务服务端」。
  - **同步单元测试与版本号**：更新 `data-layer-phase2.test.ts` 中对 `Ops.messageReport` 默认提示与 `override` 接管的断言；迭代根包、`@emkit/core`（含 `KIT_VERSION`）、`@emkit/vue` 与 `demo` 版本号至 `0.2.3`。

## [0.2.2] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：`0.2.2`
- **修改内容**：
  - 移除 Web 端聊天页（`ChatPage.vue`）桌面与移动端输入栏中的语音发送按钮（Web 端不再提供语音录制发送入口，仍完整保留接收并播放移动端发来的语音消息与声波动画能力）。
  - 同步更新 `vue-kit.test.ts` 输入栏单元测试，全量 53 项测试与构建通过。

## [0.2.1] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：0.2.1
- **修改内容**：
  - **修复二期插件异步操作未捕获异常（`@emkit/vue` / `@emkit/plugin-reaction` / `@emkit/plugin-thread`）**：
    - `EditComposerBar.vue`：在提交 `Ops.messageEdit` 时增加 `try / catch`，当环信服务端未开通消息编辑服务（返回 `Sorry, edit is not available` / `SERVER_SERVING_DISABLED`）或网络异常时，优雅发出 `EventNames.feedback` 提示，彻底消除浏览器未捕获 Promise 异常（`pageerror`）。
    - `PinnedMessagesPage.vue`、`ReactionBar.vue`、`ThreadChatPage.vue`：分别为取消置顶、表情回应切换、退出/解散话题的 `kit.run(...)` 调用补充 `try / catch` 并通过 `EventNames.feedback` 向宿主上报可读错误。
  - **修复 Demo 误弹自定义扩展 Toast（`demo`）**：更新 `demo/src/kit-setup.ts` 的 `EventNames.featureCustom` 监听，仅在携带 `feature` 字段时提示，避免二期插件内部 `actionId` 事件（引用/编辑/表情回应/收起译文）误触发「宿主自定义扩展已触发：custom」。

## [0.2.0] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：0.2.0
- **修改内容**：
  - **二期核心数据层与多插槽叠加架构（`@emkit/core` + `@emkit/vue`）**：
    - 升级 `spec/catalog.json` 生成契约至 `0.2.0`，补齐消息编辑、置顶、引用、合并转发、举报、表情回应（Reaction）、群话题（Thread）与消息翻译（Translate）的全部数据模型、Op、Intent、Event 与 Flow。
    - 升级 `SlotOutlet.vue` 支持同一 `slotId` 下多插件按注册顺序叠加渲染、互不覆盖，保证扩展能力彻底解耦。
  - **新增二期 5 个内置消息高阶插件（`@emkit/core` + `@emkit/vue`）**：
    - `builtin.quote`：引用回复输入预览条、气泡上方引用块与点击回跳原消息高亮；
    - `builtin.edit`：己方文本消息编辑与气泡状态区「已编辑」标注；
    - `builtin.pin`：聊天页顶部置顶横幅、置顶/取消置顶与置顶消息列表页（`PinnedMessagesPage`）；
    - `builtin.forward`：多选模式、底部多选工具栏、逐条/合并转发、合并消息卡片（`CombineBubble`）与聊天记录详情页（`CombineDetailPage`）；
    - `builtin.report`：消息举报原因选择页（`ReportMessagePage`）与提交流程。
  - **新增 3 个独立外部插件包（`packages/plugin-*`）**：
    - `@emkit/plugin-reaction`（`plugin.reaction`）：提供 `createReactionPlugin({ quickEmojis? })`，扩展消息菜单「表情回应」弹出快捷表情选择器，挂载 `message.bubbleBottom` 渲染回应胶囊条（含己方高亮态、一键切换）与回应成员详情弹窗（调用 `Ops.messageReactionDetail`）。
    - `@emkit/plugin-thread`（`plugin.thread`）：提供 `createThreadPlugin()`，扩展群消息菜单「发起/进入话题」与群详情「群话题」，挂载 `message.bubbleBottom` 翡翠绿话题入口条，并注册 `ThreadListPage` 与 `ThreadChatPage`（支持回复、退出与解散话题）。
    - `@emkit/plugin-translate`（`plugin.translate`）：提供 `createTranslatePlugin({ defaultTargetLang?, translateProvider? })`，扩展文本消息菜单「翻译 / 隐藏译文」，支持自定义 `translateProvider` 通过 `ops.intercept(Ops.messageTranslate)` 接管翻译逻辑，未传时默认调用环信 5.x SDK 并在未开通服务时优雅触发 `EventNames.feedback` 提示，挂载 `message.bubbleBottom` 渲染译文卡片与「收起」按钮。
  - **Demo 完整接入与文档更新**：
    - 在 `demo/package.json` 引入 3 个本地插件包并在 `demo/src/kit-setup.ts` 显式注入，其中翻译插件优先尝试调用环信 SDK 原生翻译，未开通时优雅回退示例译文便于体验。
    - 同步全部包版本号至 `0.2.0`，更新 `README.md`、`docs/customization.md` 与 `CHANGELOG.md`，并补齐 3 个插件包的 Vitest 单元测试（全库 9 个测试文件、53 个测试用例全部通过）。

## [0.1.14] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：0.1.14
- **修改内容**：
  - **修复联系人资料嵌套字段解析（`@emkit/core`）**：更新 `packages/core/src/data-layer.ts` 的 `SdkContactLike` 与 `Ops.contactLoadList`，新增 `sdkContactToKit` 转换函数，按非空优先级读取 `entry.remark || entry.nickname || entry.userInfo?.nickname` 与 `entry.avatarUrl || entry.userInfo?.avatarUrl`，适配 `easemob-websdk` 5.x 将好友昵称/头像放在 `userInfo` 嵌套对象中的结构，避免好友显示退化为 `userId`。
  - **修复同步完成后通讯录与群组自动刷新（`@emkit/core`）**：更新 `reconcileAfterSync()` 与 `onSyncDataFinished(payload)`，在 SDK 同步完成后自动拉取 `contactManager.getContacts()` 与 `groupManager.getJoinedGroupList()` 写回数据层并触发订阅通知，确保通讯录与群组列表实时刷新。
  - **补全中文开发者文档与界面实拍截图**：新增自包含的 `README.md`（含简介、分层边界、一期能力清单、`docs/images/01_login.png` ~ `09_rich_messages.png` 实拍展示、依赖与单包集成、5 分钟快速上手、布局与导航、事件监听、排障指南）与 `docs/customization.md`（含五档 UI 自定义、主题 Token、Vue 插槽、位置静态地图卡片端到端案例、Op 四档介入、流程步骤编排与插件开发）。
  - **迁入内置 Web Demo 并关联配套 `server-demo`**：将原独立 `web-demo` 完整迁入 `demo/` 目录并将 `@emkit/vue` 依赖调整为 `file:../packages/vue`；在根 `package.json` 补充 `dev:demo` / `build:demo` 快捷脚本并在 `.gitignore` 忽略 `demo/node_modules/`、`demo/dist/` 与 `demo/.env`（同时确认 `@emkit/vue` `.tgz` 打包产物不含 `demo/`）；在 `README.md` 新增「运行本仓库 Demo 与配套 AppServer」章节，给出本地启动命令与 [`server-demo`](https://github.com/Easemob-Community/server-demo) 3 步启动指南。
  - **同步版本号**：同步 `KIT_VERSION` 与各包版本至 `0.1.14`。

## [0.1.13] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：0.1.13
- **修改内容**：
  - **新增纯 TS 零依赖中文拼音首字母分组工具（`@emkit/core`）**：新增 `packages/core/src/contactIndex.ts` 并从 `@emkit/core` 导出 `CONTACT_INDEX_LETTERS`、`getContactIndexLetter`、`groupContactsByLetter` 与 `ContactLetterGroup`，基于 `String.prototype.localeCompare(..., 'zh-CN')` 与 23 个标准汉语拼音声母分界字精准提取简体中文拼音首字母（英文取大写 `A`–`Z`，数字/符号/Emoji 归 `#`）。
  - **升级通讯录字母分组与右侧滑动字母索引栏（`@emkit/vue`）**：更新 `ContactsPage.vue`，保留顶部搜索栏、新的朋友与群聊分组；下方好友列表按 `A`–`Z` / `#` 浅灰底色分组横条有序渲染；列表右侧悬浮极细竖排 `A–Z #` 字母索引条，支持点击与指针按住上下拖动（`pointerdown / pointermove / pointerup` + `setPointerCapture`）实时平滑滚动定位，当前激活字母以翡翠绿 `#0E8A78` 圆点高亮，按住/拖动期间列表中央浮现半透明圆形大号字母提示气泡，松开自动消失。
  - **补充单元测试与同步版本号**：新增 `contactIndex.test.ts` 与 `ContactsPage` 交互集成测试（全库 33 个测试用例全部通过），同步 `KIT_VERSION` 与各包版本至 `0.1.13`。

## [0.1.12] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：0.1.12
- **修改内容**：
  - 参照 iOS `v0.2.3` 标准完成 Web 端输入栏与富媒体附件体验精细打磨：
    - **统一底部输入栏图标尺寸与多行底对齐（`ChatPage.vue`）**：移动端与桌面端输入栏共用统一 `34×34px` 按钮与 `22×22px`（`24×24` 统一圆环画布）SVG 图标，确保语音、Emoji、加号视觉尺寸完全一致；多行 `<textarea>` 随内容自动撑高，并通过 `align-items: flex-end` 保持左右图标按钮与发送按钮底部齐平，附带轻量常用 Emoji 快捷选择栏。
    - **文件卡片区分收发方状态文案（`MediaBubble.vue`）**：发送方展示「上传中 xx% / 上传失败 / 已上传」，接收方展示「点击下载 / 下载中 xx% / 已下载」，并支持流式下载进度条与跨域优雅降级。
    - **全附件消息补齐发送上传实时进度（`@emkit/core` + `@emkit/vue`）**：在 `packages/core/src/data-layer.ts` 的 SDK 发送适配器中接入 `easemob-websdk` 的 `onFileUploadProgress`（按 `Math.round((loaded / total) * 100)` 换算），通过 `subscribeMessageUploadProgress` / `getMessageUploadProgress` 与 `useMessageUploadProgress` 暴露给 `MediaBubble.vue`，完整覆盖图片蒙层（`上传 xx%`）、视频环形进度（`xx%`）、文件进度条（`上传中 xx%`）与语音条（`上传中 xx%`）四类附件实时上传反馈。
  - 补充核心层上传进度与 Vue 组件集成测试（全库 27 个测试用例全部通过），同步 `KIT_VERSION` 与各包版本至 `0.1.12`。

## [0.1.11] - 2026-12-20

- **修改人**：dujiepeng
- **修改时间**：2026-12-20
- **修改版本**：0.1.11
- **修改内容**：
  - 对齐 iOS `v0.2.2` 视觉与交互标准，升级 `@emkit/vue` 聊天页与富媒体气泡：
    - **居中时间分组条**：在 `ChatPage.vue` 中按相邻消息间隔超过 5 分钟展示居中时间标签（今天 `HH:mm`、昨天 `昨天 HH:mm`、一周内 `星期X HH:mm`、更早 `M月d日 HH:mm`）。
    - **微信风视频气泡**：圆角封面图 + 底部渐变 + 右下角格式化时长 `M:SS` + 中央圆形半透明边框播放按钮；接收方点击支持环形加载/下载进度指示，完成后弹出 `<video controls autoplay>` 播放模态窗。
    - **微信风文件卡片**：`236px` 宽纯白圆角卡片，左侧最多 2 行截断文件名与格式化大小（`B / KB / M`），右侧按扩展名着色的折角文档图标，点击支持下载或新标签页打开。
    - **纯净圆角图片气泡**：`MessageBubble.vue` 对图片、视频、文件启用无外框模式，去除外层多余底色与内边距边框，点击图片弹出全屏大图预览模态窗。
    - **微信风语音条 + 声波律动动画**：弹性宽度 + 三道 SVG 声波弧线（己方在右朝左扩散，对方在左朝右扩散）+ 秒数标签；点击通过 `<audio>` 真实播放并触发三道声波逐级律动 CSS 动画，支持全局互斥播放、播完或再次点击自动停止。
  - 新增 `packages/vue/src/utils/message-format.ts` 格式化工具函数并补充单元测试。

## [0.1.10] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.10
- **修改内容**：
  - 修复 `easemob-websdk` 5.x 三个真实参数校验问题：名片自定义消息改用 `event` / `params`、新建群聊补齐 `public` / `joinApprovalRequired` / `allowInvites` / `inviteNeedConfirm` / `memberIds`、会话置顶改用 `pinned` 参数。
  - 修复 `onContactAgreed` 回调实时刷新好友列表；`ContactPickPage` 与 `MemberSelectPage` 挂载时自动加载好友列表避免空白；`UserProfilePage` 按是否好友动态隐藏“加好友”或“删除好友”按钮。

## [0.1.9] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.9
- **修改内容**：
  - 修复 `kit.ts` 中 `getActions` 对宿主（`host`）通过 `actions.extend` 改写内置动作属性时误报 `plugin.conflict` 的 Bug，解决桌面端点击会话时聊天页渲染中断空白、未读红点不清零的问题。
  - 优化 `ChatPage.vue`：打开或切换会话时，若本地消息窗口为空则自动拉取最新 20 条历史消息，解决 Web 刷新后点开会话消息为空白的问题。

## [0.1.8] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.8
- **修改内容**：
  - 新增浏览器原生文件选择器（`packages/vue/src/browser-media.ts`）：支持图片（仅 `image/*`）、视频（仅 `video/*`）、文件（任意类型）选择，选中后缓存原始 `File` 对象供 `easemob-websdk` 5.x 上传并发送对应类型的环信消息（`createImageMessage` / `createVideoMessage` / `createFileMessage`）。
  - 桌面聊天页快捷工具栏移除 Web 不支持的“拍摄”，保留图片、视频、文件、位置、名片。
  - 加固 `KitHost` 弹窗关闭能力：支持点击半透明遮罩或按 `Esc` 键关闭顶层弹窗，未注册页面兜底显示可关闭提示，彻底避免弹窗卡死。

## [0.1.7] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.7
- **修改内容**：
  - 修复好友申请附言收发字段映射：`easemob-websdk` 5.x 的 `contactManager.addContact` 与 `onContactInvited` 事件均使用 `message` 字段承载申请理由（此前误用 `reason`），同时在收到好友申请时同步提取 `payload.userInfo` 的昵称与头像。

## [0.1.6] - 2026-12-19

- **修改人**：dujiepeng
- **修改时间**：2026-12-19
- **修改版本**：0.1.6
- **修改内容**：
  - 按微信桌面端参考图重构 `@emkit/vue` 桌面双页签布局：
    - 左侧深色 Rail 顶部放置当前用户头像（支持真实头像图片，点击发出 `open-profile` 事件打开个人信息编辑）；
    - 第一页签（消息）：默认展示左侧会话列 + 右侧纯聊天主区，聊天信息栏改为默认折叠、点击右上角按需抽屉展开；
    - 第二页签（通讯录）：重构为“新的朋友 / 群聊(N) / 好友(N) 按首字母分组”折叠树，点击好友或群聊后右侧居中仅展示对应详情卡片，点击“发消息/进入群聊”无缝切回第一页签开始聊天。
  - 修复 `flows.ts` 中 `contactAddFlow` 的 `compose` 步骤透传 `userId`，确保“申请添加好友”弹窗正确显示目标用户 ID。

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
