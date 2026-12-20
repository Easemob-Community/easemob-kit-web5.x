# 环信 UIKit 5.x Web（`@emkit/vue`）

面向第三方 Web 开发者的环信即时通讯 UI 组件库（基于环信 `easemob-websdk` 5.x 从头自研，**当前版本 `0.2.0`**）。仓库采用 Monorepo 结构，包含框架无关的核心层 `@emkit/core`、Vue 3 封装层 `@emkit/vue` 以及二期独立外部插件包 `@emkit/plugin-reaction`、`@emkit/plugin-thread`、`@emkit/plugin-translate`；对外交付时 `@emkit/vue` 内联 `@emkit/core`，集成方只需引入单个包即可开箱获得会话列表、单聊、群聊、通讯录、好友申请、富媒体消息与二期高阶消息能力。

---

## 目录

- [分层边界与设计理念](#分层边界与设计理念)
- [一期能力清单](#一期能力清单)
- [界面样式实拍展示](#界面样式实拍展示)
- [环境与依赖要求](#环境与依赖要求)
- [安装与集成方式](#安装与集成方式)
- [5 分钟快速上手](#5-分钟快速上手)
- [运行本仓库 Demo 与配套 AppServer](#运行本仓库-demo-与配套-appserver)
- [布局与导航集成](#布局与导航集成)
- [事件监听与宿主反馈](#事件监听与宿主反馈)
- [常见问题排障](#常见问题排障)
- [文档导航](#文档导航)

---

## 分层边界与设计理念

`@emkit/vue` 严格遵守「**SDK → UIKit → 宿主业务**」单向依赖原则：

- **UIKit 只与环信 5.x SDK 交互**：所有会话、消息、群组、群成员、好友及好友申请数据均由 `@emkit/core` 数据层统一维护（按主键幂等 `upsert`），UIKit 不依赖任何业务服务端，也不主动发起业务 HTTP 请求。
- **AppKey 与 SDK 初始化归宿主**：宿主直接使用 `ChatClient.init(...)` 初始化 `easemob-websdk`（含私有化地址、推送、日志等全部配置），再通过 `defaultKit.setup(client, { tokenProvider })` 将已初始化的客户端注入 UIKit。
- **外部能力以回调与可拦截操作（Op）解耦**：Token 获取与续签通过 `tokenProvider` 向宿主索取；业务用户搜索、资料补全、建群前后同步等可通过 `intercept` / `override` 随时截断或替换，操作输出仍自动写回数据层并驱动页面刷新。
- **反馈与业务提示归宿主**：UIKit 不内置弹窗 Toast，所有状态变化、权限缺失、后续期入口点击均通过 `defaultKit.events.on(...)` 抛出标准事件，由宿主决定呈现方式。

---

## 一期能力清单

| 模块 | 一期已支持能力 |
| --- | --- |
| **会话列表** | 置顶排序、未读角标（免打扰灰点区分）、本地关键词搜索、全部/单聊/群聊筛选胶囊、右键/更多菜单（置顶、免打扰、标为已读、清空聊天记录、删除会话） |
| **单聊与群聊** | 居中时间分组条（相邻消息 > 5 分钟自动分组）、历史消息分页加载、消息撤回/删除/重发、桌面端多行底对齐输入栏（语音 / 自动撑高 `textarea` / 常用 Emoji / 加号面板） |
| **常用消息类型** | 文字、图片（无外框圆角 + 全屏大图预览）、视频（圆角封面 + 时长标签 + 弹窗播放）、语音（微信风弹性声波条 + 三道声波律动动画 + 全局互斥播放）、文件（扩展名着色折角文档卡片）、位置（可插拔静态地图卡片）、名片 |
| **微信风富媒体双进度** | **发送方上传实时进度**：接入 `easemob-websdk` `onFileUploadProgress`，通过 `useMessageUploadProgress` 覆盖图片蒙层（`上传 xx%`）、视频环形进度、文件进度条（`上传中 xx%`）与语音条（`上传中 xx%`）；**接收方下载进度**：文件/视频卡片支持流式下载进度与状态文案（`点击下载 / 下载中 xx% / 已下载`）及跨域降级 |
| **通讯录与中文拼音索引** | 顶部搜索栏、新的朋友（好友申请列表、同意/拒绝）、我的群聊、按中文拼音首字母 `A–Z` 与 `#` 零依赖自动分组（`groupContactsByLetter`），右侧悬浮竖排 `A–Z #` 索引条，支持点击与按住上下拖动（`pointerdown/move/up` + 中央半透明字母气泡提示 + `#0E8A78` 当前高亮） |
| **群组管理** | 发起群聊（选成员 → 填群信息 → 建群 → 进入聊天）、群详情、群成员列表、邀请/移除成员、设为管理员、转让群主、退出群聊、解散群聊 |
| **双端自适应布局** | 桌面端三栏（56px 深色 Rail + 264px 列表栏 + 主内容区，右侧资料栏按需抽屉展开）与移动端 H5 单栏（底部 Tab + 全屏页面栈），默认按 `900px` 视口宽度自动切换 |
| **二期内置高阶插件（5 个）** | 默认随 `@emkit/vue` 加载，全部通过公开插槽与扩展点实现：`builtin.quote`（引用回复与点击回跳高亮）、`builtin.edit`（己方文本编辑与「已编辑」标注）、`builtin.pin`（消息置顶横幅与置顶消息列表页）、`builtin.forward`（单条转发、多选工具栏、逐条/合并转发与聊天记录详情页）、`builtin.report`（消息举报原因选择与提交） |
| **二期独立外部插件包（3 个）** | 按需在 `setup(client, { plugins: [...] })` 中显式注入：`@emkit/plugin-reaction`（快捷表情回应、胶囊条与回应成员详情弹窗）、`@emkit/plugin-thread`（群话题入口条、群话题列表页与话题聊天页）、`@emkit/plugin-translate`（文本消息翻译、译文卡片与自定义 `translateProvider` 接管） |
| **后续期入口预留** | 语音转文字、快捷回复、音视频通话等非本期能力保留默认入口，点击时发出 `EventNames.featureUnavailable` 事件 |

---

## 界面样式实拍展示

以下截图来自基于 `@emkit/vue` `0.1.14` 集成的真实 Web 应用桌面端实拍（翡翠绿 `#0E8A78` 亮色主题）：

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/images/01_login.png" width="420" alt="登录与注册页" /><br />
      <sub><b>01. 登录与注册页</b>：宿主接入层演示登录、账号注册与离线预览入口</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/images/02_add_contact.png" width="420" alt="添加联系人与搜索" /><br />
      <sub><b>02. 添加好友与用户搜索</b>：支持通过 <code>Ops.contactSearchUser</code> 对接业务模糊搜索并发起好友申请</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/images/03_contacts.png" width="420" alt="通讯录与中文拼音 A-Z 索引" /><br />
      <sub><b>03. 通讯录与 A–Z 侧滑索引</b>：中文拼音首字母分组、右侧竖排索引条拖动定位与用户资料卡片</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/images/04_groups.png" width="420" alt="群聊列表与群详情" /><br />
      <sub><b>04. 群聊列表</b>：通讯录群组折叠树与已加入群聊卡片，一键发起群聊</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/images/05_conversations.png" width="420" alt="会话列表与筛选" /><br />
      <sub><b>05. 会话列表</b>：左侧深色 Rail 未读汇总、会话搜索、全部/单聊/群聊筛选胶囊与置顶标识</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/images/06_chat.png" width="420" alt="单聊与群聊主界面" /><br />
      <sub><b>06. 聊天主界面</b>：居中时间分组条、桌面快捷工具栏与多行底对齐输入区</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/images/07_group_detail.png" width="420" alt="群资料与成员管理" /><br />
      <sub><b>07. 群资料抽屉</b>：聊天页按需展开右侧群资料抽屉，支持成员管理、邀请/移除、转让与退群</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/images/08_chat_plus.png" width="420" alt="聊天加号扩展面板" /><br />
      <sub><b>08. 聊天加号扩展面板</b>：每页 4×2 分页网格，支持通过 <code>actions.extend</code> 增删自定义业务按钮</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="./docs/images/09_rich_messages.png" width="420" alt="微信风富媒体消息与位置卡片" /><br />
      <sub><b>09. 富媒体消息全览</b>：无外框图片/视频气泡、声波语音条、扩展名着色文件卡片、静态地图位置卡片与名片</sub>
    </td>
    <td align="center">
      <img src="./docs/images/10_phase2_chat.png" width="420" alt="二期高阶消息综合态" /><br />
      <sub><b>10. [二期] 高阶消息综合态</b>：置顶横幅、引用回复、已编辑、表情回应胶囊、译文卡片与合并转发卡片</sub>
    </td>
  </tr>
  <tr>
    <td align="center">
      <img src="./docs/images/11_phase2_multiselect.png" width="420" alt="二期多选模式与批量转发工具栏" /><br />
      <sub><b>11. [二期] 多选与批量操作</b>：消息复选框勾选态与底部逐条转发/合并转发/批量删除工具栏</sub>
    </td>
    <td align="center">
      <img src="./docs/images/12_phase2_combine_detail.png" width="420" alt="二期合并转发详情页" /><br />
      <sub><b>12. [二期] 合并转发详情页</b>：点击聊天记录卡片展开合并转发的子消息列表</sub>
    </td>
  </tr>
</table>

---

## 环境与依赖要求

| 依赖项 | 版本要求 | 说明 |
| --- | --- | --- |
| **Node.js** | `>= 18.0.0` | 构建与打包环境 |
| **Vue** | `^3.4.0`（推荐 `3.5+`） | `peerDependency`，由宿主项目安装 |
| **easemob-websdk** | `^5.2.1` | `peerDependency`，环信 Web 5.x SDK（不兼容 4.x） |
| **浏览器** | Chrome / Edge / Safari / Firefox 现代版本 | 需支持 ES2020、CSS Variables 与 Pointer Events |

---

## 安装与集成方式

> **发布策略说明**：`@emkit/vue` **不发布到公共 npm 仓库**，仅提供**本地构建集成**与 **GitHub Release `.tgz` 单包集成**两种方式。打包产物已内联 `@emkit/core`，宿主无需单独安装 `@emkit/core`。

### 方式一：GitHub Release `.tgz` 单包集成（推荐）

1. 前往本仓库 GitHub Releases 下载对应版本的 `.tgz` 产物（Tag 格式为不带 `v` 的 SemVer，例如 `0.1.14` 对应 `emkit-vue-0.1.14.tgz`）。
2. 在宿主 Vue 3 项目中安装 `peerDependencies` 与 `.tgz` 包：

```bash
npm install easemob-websdk@^5.2.1 vue@^3.4.0
npm install ./libs/emkit-vue-0.1.14.tgz
```

### 方式二：本地源码打包 / 路径集成

如果你已克隆本仓库到本地，可先执行打包脚本生成 `.tgz` 或直接通过本地目录依赖：

```bash
# 在 easemob-uikit-web5.x 仓库根目录执行
npm install
npm run pack:vue
# 产物将输出为 packages/vue/emkit-vue-0.1.14.tgz（或根目录同目录）
```

随后在宿主项目的 `package.json` 中指向该 `.tgz` 或构建后的 `packages/vue` 目录：

```json
{
  "dependencies": {
    "@emkit/vue": "file:../easemob-uikit-web5.x/packages/vue",
    "easemob-websdk": "^5.2.1",
    "vue": "^3.5.0"
  }
}
```

### 引入组件样式

在宿主项目入口（如 `src/main.ts`）中引入 `@emkit/vue` 样式文件：

```ts
import '@emkit/vue/style.css'
```

---

## 5 分钟快速上手

下面以一个标准 Vue 3 + TypeScript 项目为例，展示从初始化环信 5.x SDK 到渲染完整 IM 界面的全过程。

### 1. 初始化 SDK 与接入 `defaultKit`（`src/kit-setup.ts`）

```ts
import {
  ChatClient,
  ChatManager,
  ContactManager,
  GroupManager,
  PushManager,
  UserInfoManager,
} from 'easemob-websdk'
import {
  defaultKit,
  EventNames,
  FlowNames,
  Ops,
  registerVuePages,
  type SdkClientLike,
} from '@emkit/vue'

/** 1. 由宿主初始化环信 5.x SDK（AppKey 与 SDK 参数由宿主直接控制） */
export function createEasemobClient(appKey: string): SdkClientLike {
  const client = ChatClient.init({
    appKey,
    // 强烈建议开启：登录后自动同步会话、好友与群组快照，并同步好友用户资料
    enableSyncData: ['conversation', 'contact', 'group'],
    enableUserInfoSync: true,
    managers: [ChatManager, ContactManager, GroupManager, UserInfoManager, PushManager],
  })
  return client as unknown as SdkClientLike
}

/** 2. 初始化 emkit 并绑定 Token 供给、资料补充与事件监听 */
export function setupImKit(options: {
  appKey: string
  fetchImToken: (userId: string) => Promise<string>
  searchUsers?: (keyword: string) => Promise<Array<{ userId: string; nickname?: string; avatarUrl?: string }>>
  onToast?: (text: string) => void
}): void {
  const { appKey, fetchImToken, searchUsers, onToast } = options

  // 重置并注册 @emkit/vue 一期全部内置页面
  defaultKit.reset()
  registerVuePages(defaultKit)

  // 注入 SDK 客户端与 tokenProvider（登录与 token 即将过期续签时自动调用）
  const client = createEasemobClient(appKey)
  defaultKit.setup(client, {
    async tokenProvider(userId) {
      return fetchImToken(userId)
    },
  })

  // 可选：接入业务服务器的用户资料/模糊搜索，结果会自动幂等写回数据层
  if (searchUsers) {
    defaultKit.override(Ops.contactSearchUser, async (input) => {
      const kw = input.keyword.trim()
      if (!kw) return { items: [] }
      const users = await searchUsers(kw)
      return { items: users }
    })
  }

  // 监听 UIKit 事件，由宿主统一弹 Toast
  defaultKit.events.on(EventNames.featureUnavailable, (payload) => {
    const feat = (payload as { feature?: string } | undefined)?.feature
    onToast?.(`该功能暂未开放（${feat ?? 'unknown'}）`)
  })
  defaultKit.events.on(EventNames.feedback, (payload) => {
    const msg = (payload as { message?: string } | undefined)?.message
    if (msg) onToast?.(msg)
  })
  defaultKit.events.on(EventNames.flowCompleted, (payload) => {
    const p = payload as { flow?: string } | undefined
    if (p?.flow === FlowNames.groupCreateFlow) onToast?.('群聊创建成功')
  })
}
```

> **关于用户资料供给**：环信 5.x SDK 在开启 `enableUserInfoSync: true` 后会自动拉取并缓存好友昵称与头像（`@emkit/core` 会在 `onSyncDataFinished` 时自动同步写入数据层）。如果你的用户昵称/头像托管在自有业务服务端，可通过 `defaultKit.intercept(Ops.contactLoadList, ...)` 或 `defaultKit.override(Ops.contactSearchUser, ...)` 补充 `nickname` / `avatarUrl`，返回结果会自动幂等写回数据层并触发页面刷新。

### 2. 登录并挂载 `<KitHost />`（`src/App.vue`）

```vue
<template>
  <div class="im-container">
    <KitHost
      v-if="loggedIn"
      :kit="defaultKit"
      layout="auto"
      theme-mode="light"
      :current-user="currentUser"
      :current-user-avatar="currentUserAvatar"
      @open-profile="handleOpenProfile"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { defaultKit, KitHost } from '@emkit/vue'
import { setupImKit } from './kit-setup'

const loggedIn = ref(false)
const currentUser = ref('alice')
const currentUserAvatar = ref('')

onMounted(async () => {
  setupImKit({
    appKey: 'your-org#your-app',
    async fetchImToken(userId) {
      const res = await fetch(`/api/im-token?userId=${encodeURIComponent(userId)}`)
      const data = await res.json()
      return data.token
    },
    onToast(text) {
      console.info('[IM Toast]', text)
    },
  })

  // kit.login 会自动调用 tokenProvider 获取 token 并登录 SDK，切换用户前自动清空旧用户数据层
  await defaultKit.login(currentUser.value)
  loggedIn.value = true
})

function handleOpenProfile(): void {
  // 点击桌面左侧 Rail 顶部头像时触发，由宿主打开个人资料编辑弹窗
}
</script>

<style scoped>
.im-container {
  width: 100vw;
  height: 100vh;
}
</style>
```

> 如果宿主选择绕过 `kit.login` 直接调用环信 SDK 登录，`@emkit/core` 也会通过监听 SDK 连接与同步事件自动开始同步数据。

---

## 运行本仓库 Demo 与配套 AppServer

本仓库内置了完整的 Vue 3 集成示例工程 [`demo/`](./demo/)（演示真实 SDK 初始化、登录/注册、离线预览、双布局/双主题切换、加号面板扩展、业务搜索覆写与静态地图位置卡片），可直接本地启动体验。

### 1. 启动本仓库 `demo/`

在 `easemob-uikit-web5.x` 仓库根目录依次执行：

```bash
# 1. 构建本地 @emkit/vue 产物
npm run build:vue

# 2. 安装 demo 依赖（已通过 file:../packages/vue 关联本地 @emkit/vue）
npm --prefix demo install

# 3. （可选）按需配置 demo 环境变量，默认连接 http://localhost:3000
cp demo/.env.example demo/.env

# 4. 启动开发服务器（默认监听 http://localhost:5173）
npm run dev:demo

# 如需验证生产构建，可执行：
npm run build:demo
```

> 若暂未启动服务端，也可在登录页点击「离线预览」直接体验本地 UI 与交互效果。

### 2. 配套 AppServer：`server-demo`

真实账号登录与业务扩展演示配套使用开源示例服务端仓库：**[`https://github.com/Easemob-Community/server-demo`](https://github.com/Easemob-Community/server-demo)**。

**提供的核心能力**：
- **账号注册与登录**：维护业务账号体系并自动在环信侧完成 IM 用户创建；
- **环信 5.x Token 下发与续期**：为客户端 `tokenProvider` 签发与刷新用户级 IM Token；
- **用户资料与搜索**：提供业务侧昵称/头像资料查询与模糊搜索接口（供 Demo 演示 `Ops.contactSearchUser` 覆写）；
- **模拟静态地图接口（`/api/mock-map`）**：提供免第三方地图 Key 的本地 SVG 静态地图预览图，用于演示位置消息卡片自定义渲染。

**3 步本地启动方式**：

```bash
git clone https://github.com/Easemob-Community/server-demo.git
cd server-demo

# 第 1 步：复制环境变量模板
cp .env.example .env

# 第 2 步：编辑 .env，填写你的环信 AppKey、Client ID、Client Secret 与 REST 地址（EASEMOB_REST_BASE）

# 第 3 步：安装依赖并启动（默认监听 http://localhost:3000）
npm install && npm run dev
```

启动后，`demo/` 的 Vite 开发代理会自动将 `/api/*` 请求转发至 `http://localhost:3000`（可通过 `demo/.env` 中的 `VITE_APP_SERVER_BASE` 调整）。

---

## 布局与导航集成

### 桌面三栏与 H5 单栏自适应

`<KitHost />` 支持通过 `layout` 属性控制布局模式：

- `layout="auto"`（默认）：内部调用 `useViewportMode(900)`，视口宽度 `>= 900px` 渲染桌面端布局（深色 Rail + 列表栏 + 主内容区 + 可展开资料抽屉），`< 900px` 渲染移动端 H5 单栏布局（列表 + 底部 Tab + 全屏页面栈）。
- `layout="desktop"` / `layout="mobile"`：强制固定为桌面端或移动端布局，便于内嵌到固定尺寸的侧边栏或移动端 WebView。

### 接入 `vue-router` 与内置导航栈

`@emkit/vue` 通过 `createVueNavAdapter({ router })` 对接导航层，支持两种模式：

1. **内置页面栈（默认）**：不传 `adapter` 时，`<KitHost />` 自动创建 `createVueNavAdapter()`，管理流程弹窗（桌面端居中卡片，支持点击遮罩或按 `Esc` 返回）与移动端全屏页面栈，并只在 kit 页面处于栈顶时消费浏览器 `popstate` 后退事件。
2. **接入宿主 `vue-router`**：将宿主 `router` 实例传入 `createVueNavAdapter({ router })`，再将 `adapter` 传给 `<KitHost :adapter="navAdapter" />`，即可同步目的地页面 URL 与浏览器前进/后退：

```ts
import { useRouter } from 'vue-router'
import { createVueNavAdapter } from '@emkit/vue'

const router = useRouter()
const navAdapter = createVueNavAdapter({ router })
```

```vue
<KitHost :kit="defaultKit" :adapter="navAdapter" />
```

---

## 事件监听与宿主反馈

UIKit 不直接弹出 Toast 或 Alert，宿主通过 `defaultKit.events.on(eventName, handler)` 统一接管用户提示（该方法返回取消订阅函数）：

| 事件常量（`EventNames`） | 事件名 | 触发时机与典型处理 |
| --- | --- | --- |
| `EventNames.featureUnavailable` | `feature.unavailable` | 点击后续期预留入口（转发、翻译、音视频通话等），`payload.feature` 为功能标识，宿主可提示「功能暂未开放」 |
| `EventNames.featureCustom` | `feature.custom` | 触发内置占位能力（如默认未覆写的 `location.view`），供宿主接入第三方地图或自定义能力 |
| `EventNames.feedback` | `feedback` | 复制成功、操作提示等轻量反馈，`payload.message` 为建议文案 |
| `EventNames.connectionChanged` | `connection.changed` | SDK 连接状态变化（`connecting` / `connected` / `disconnected` / `reconnectFailed`） |
| `EventNames.flowCompleted` | `flow.completed` | 多步骤流程成功结束（如建群、发送好友申请），携带 `{ flow, sessionId, output }` |
| `EventNames.flowCancelled` | `flow.cancelled` | 用户主动取消或返回退出流程 |
| `EventNames.flowFailed` | `flow.failed` | 流程执行失败，携带 `{ flow, sessionId, errorCode, errorMessage }` |
| `EventNames.authTokenWillExpire` | `auth.tokenWillExpire` | Token 即将过期（UIKit 会先自动调用 `tokenProvider` 尝试续签） |
| `EventNames.authTokenExpired` | `auth.tokenExpired` | Token 已过期，宿主可引导用户重新登录 |
| `EventNames.permissionDenied` | `permission.denied` | 浏览器权限被拒（如麦克风录音权限） |

### 订阅富媒体附件上传进度

内置 `MediaBubble` 已自动展示图片、视频、文件、语音四类附件的实时上传进度。若宿主自定义消息气泡并希望读取同一份进度，可直接使用 Composable 或核心订阅 API：

```ts
import { useMessageUploadProgress, defaultKit } from '@emkit/vue'

// 方式 1：在 Vue 组件中使用 Composable（返回 Ref<number | undefined>，0~100，非上传态为 undefined）
const uploadProgress = useMessageUploadProgress(() => props.message.messageId)

// 方式 2：在非组件代码中使用核心订阅
const unsubscribe = defaultKit.subscribeMessageUploadProgress(messageId, (pct) => {
  console.log('上传进度：', pct)
})
```

---

## 常见问题排障

### 1. 新设备登录后通讯录为空，或好友只显示 `userId` 不显示昵称/头像？

请检查宿主初始化 `ChatClient.init(...)` 时是否同时开启了数据同步与用户资料同步，并注册了 `ContactManager` 与 `UserInfoManager`：

```ts
ChatClient.init({
  appKey,
  enableSyncData: ['conversation', 'contact', 'group'],
  enableUserInfoSync: true,
  managers: [ChatManager, ContactManager, GroupManager, UserInfoManager, PushManager],
})
```

`@emkit/core` `0.1.14+` 已兼容 `easemob-websdk` 5.x 将昵称/头像嵌套在 `contact.userInfo` 内的结构，并会在 `onSyncDataFinished` 回调后自动拉取最新好友与群组列表刷新界面。

### 2. 测试应用 `easemob-demo#support-ngi` 请求 REST API 报 `client_id does not match`？

测试应用 `easemob-demo#support-ngi` 对应的环信 REST 地址为 **`https://ngi-a1.easemob.com`**（不是默认的 `a1.easemob.com`）。请检查你接入的业务服务端（AppServer）环境变量中的 `EASEMOB_REST_BASE` 配置是否正确。

### 3. 界面无样式或样式错乱？

请确认在入口文件（如 `main.ts`）中引入了 `@emkit/vue/style.css`，且 `<KitHost />` 的父容器具有明确的高度（如 `height: 100vh` 或固定高度）。

### 4. 自定义位置查看时使用 `override(Ops.locationView, ...)` 报错？

`Ops.locationView` 由内置插件 `builtin.location` 注册了默认实现。根据插件所有权规则：
- 若在宿主业务代码中接管点击位置后的行为，推荐使用 **`defaultKit.intercept(Ops.locationView, async ({ location }) => { ... })`**；
- 若以插件形式完整替换地图选点与查看能力，请在插件定义中声明 **`replaces: ['builtin.location']`**。详见 [自定义与扩展指南](./docs/customization.md)。

---

## 文档导航

- **[自定义与扩展指南（`docs/customization.md`）](./docs/customization.md)**：五档 UI 自定义、主题 Token 覆写、Vue 插槽、消息管道中间件与位置静态地图卡片端到端案例、Op 四档介入、流程编排与插件开发。
- **[变更日志（`CHANGELOG.md`）](./CHANGELOG.md)**：各版本迭代记录与破坏性变更说明。
