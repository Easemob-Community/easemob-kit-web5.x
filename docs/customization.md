# `@emkit/vue` 自定义与扩展指南

本文档面向需要深度定制视觉样式、交互动作、消息渲染、业务流程或开发独立插件的 Web 开发者。所有示例均基于 `@emkit/vue`（`0.2.4`）真实公开 API 编写。

---

## 自定义能力速查表

`@emkit/vue` 提供**五档 UI 自定义**、**四档 Op 业务介入**与**三层路由编排**，按需逐层深入，无需修改 UIKit 源码：

| 维度 | 档位 / 机制 | 对应 API | 典型场景 |
| --- | --- | --- | --- |
| **UI 自定义** | 第 1 档：主题 Token | `defaultKit.theme.register(tokens)` / `buildThemeStyle` / `:theme-mode` | 替换品牌主色（默认翡翠绿 `#0E8A78`）、气泡色、圆角、暗黑模式 |
| **UI 自定义** | 第 2 档：内置交互配置 | `KitHost :layout` / `ActionSheet :presenter` / `MessageBubble :show-hover-bar` | 切换桌面三栏与 H5 单栏、悬停操作栏、气泡菜单（`popover`）与底部面板（`sheet`） |
| **UI 自定义** | 第 3 档：动作列表定制 | `defaultKit.actions.extend(ActionListIds.xxx, transformer)` | 增删改加号面板按钮、消息右键/长按菜单、会话菜单、资料页条目 |
| **UI 自定义** | 第 4 档：自定义呈现器 | `createVueNavAdapter` + 自定义菜单组件监听 `navAdapter.state.actionSheet` | 保留全部业务逻辑，用自己的 UI 组件绘制动作菜单并调用 `action.perform()` |
| **UI 自定义** | 第 5 档：局部插槽与整页替换 | Vue 组件 `header / item / footer / composer / default` 插槽、`defaultKit.pages.register(PageIds.xxx, Comp)` | 定制会话行、聊天标题栏、输入区、气泡外框，或整页替换内置步骤页 |
| **消息管道** | 发送/接收中间件与渲染器 | `defaultKit.messages.beforeSend` / `afterReceive` / `registerRenderer` | 消息加签/脱敏/拦截、补充扩展字段、全局注册自定义或覆写消息气泡 |
| **Op 介入** | 四档介入 | 默认 → `on`（观察）→ `intercept`（洋葱拦截）→ `override`（替换） | 埋点上报、改写入参/出参、对接自有业务搜索/资料/建群接口 |
| **路由三层** | 意图 → 流程 → 步骤 | `defaultKit.intents.bind` / `defaultKit.flows.insertBefore \| insertAfter \| replace \| remove` | 改绑点击跳转目标、在建群/加好友流程中插拔自定义审批或填表步骤 |
| **插件机制** | 独立插件打包 | `setup(client, { plugins: [...] })` + `requires` + `replaces` | 封装地图、表情回应、翻译、音视频等可插拔功能模块 |

---

## 第 1–2 档：主题 Token 与内置交互配置

### 1. 主题 Token 与深浅色切换

`@emkit/vue` 默认采用翡翠绿视觉体系（亮色主色 `#0E8A78`，暗色主色 `#3CC5AE`），全部设计变量均以 `--emk-*` CSS 变量暴露（导出自 `LIGHT_THEME_TOKENS` 与 `DARK_THEME_TOKENS`）。

**全局运行时覆写（推荐）**：在 `setup` 后调用 `defaultKit.theme.register(...)`，`<KitHost />` 会自动合并到根容器样式中：

```ts
import { defaultKit } from '@emkit/vue'

// 将品牌主色与己方气泡色覆写为自定义品牌蓝
defaultKit.theme.register({
  '--emk-brand': '#2563EB',
  '--emk-brand-soft': '#DBEAFE',
  '--emk-bubble-self': '#2563EB',
  '--emk-bubble-self-ink': '#FFFFFF',
  '--emk-radius-md': '14px',
})
```

**实拍效果对比（默认翡翠绿 vs 品牌深海蓝 Token 覆写）**：

| 默认效果（翡翠绿 `#0E8A78`） | 定制效果（品牌深海蓝 `#2563EB` + `14px` 圆角） |
| :---: | :---: |
| ![默认聊天页](./images/06_chat.png) | ![品牌深海蓝主题定制](./images/custom/custom_01_theme_brand.png) |

**常用主题 Token 一览**：

| Token 名称 | 亮色默认值（`LIGHT_THEME_TOKENS`） | 暗色默认值（`DARK_THEME_TOKENS`） | 用途 |
| --- | --- | --- | --- |
| `--emk-bg` | `#F2F5F4` | `#0E1413` | 页面背景底色 |
| `--emk-surface` | `#FFFFFF` | `#151C1A` | 卡片、列表与输入栏表面色 |
| `--emk-ink` | `#16201E` | `#E9EFEC` | 主文字颜色 |
| `--emk-muted` | `#7E8C88` | `#93A19D` | 辅助文字、时间戳颜色 |
| `--emk-line` | `#E4E9E7` | `#26322F` | 分割线与描边色 |
| `--emk-brand` | `#0E8A78` | `#3CC5AE` | 品牌主色（按钮、选中态、索引圆点） |
| `--emk-brand-soft` | `#D9ECE8` | `#16322D` | 品牌浅底色（头像底色、高亮胶囊） |
| `--emk-soft` | `#EDF3F1` | `#1C2623` | 悬停底色、次级按钮底色 |
| `--emk-danger` | `#E5484D` | `#FF6B6F` | 危险操作、未读红点 |
| `--emk-bubble-self` | `#0E8A78` | `#185A4F` | 己方消息气泡背景 |
| `--emk-bubble-self-ink` | `#FFFFFF` | `#E9EFEC` | 己方消息气泡文字 |
| `--emk-bubble-peer` | `#FFFFFF` | `#1C2623` | 对方消息气泡背景 |
| `--emk-bubble-peer-ink` | `#16201E` | `#E9EFEC` | 对方消息气泡文字 |
| `--emk-radius-sm / md / lg` | `6px / 12px / 16px` | `6px / 12px / 16px` | 小 / 中 / 大圆角 |

如果你独立挂载单页组件（不通过 `<KitHost />`），可使用 `buildThemeStyle` 生成 `:style` 对象：

```ts
import { buildThemeStyle } from '@emkit/vue'

const customStyle = buildThemeStyle('dark', {
  '--emk-brand': '#0E8A78',
})
```

### 2. 内置交互配置（悬停操作栏 / 右键 / 气泡菜单 / 底部面板）

- **消息气泡悬停操作栏与右键菜单**：`MessageBubble` 默认开启右键菜单（`@contextmenu.prevent`）与桌面端悬停操作栏（`:show-hover-bar="true"`）。如需关闭悬停栏，传入 `:show-hover-bar="false"` 即可。
- **动作菜单呈现形式**：`ActionSheet` 内置三种呈现模式（`presenter`）：
  - `'sheet'`：移动端底部弹出面板（自带安全区与取消按钮）；
  - `'popover'`：桌面端气泡浮层菜单；
  - `'hover'`：行内横向悬停操作条。
  `<KitHost />` 会根据当前布局自动在桌面端选用 `'popover'`、在移动端选用 `'sheet'`。

---

## 第 3–4 档：菜单动作定制与自定义呈现器

### 1. 第 3 档：用 `actions.extend` 定制菜单动作

UIKit 中所有菜单（加号面板、消息长按/右键、会话菜单、聊天标题栏、资料页操作等）均由 `ActionListIds` 统一标识，每个动作遵循六端统一的 `EmAction` 结构（`id`、`label`、`icon`、`style`、`subtitle`、`badge`、`placement`、`visible`、`perform`）。

以下示例演示如何定制聊天加号面板（移除 Web 不支持的「拍摄」，重命名「相册」为「图片」，并追加业务按钮）：

```ts
import { ActionListIds, defaultKit } from '@emkit/vue'

defaultKit.actions.extend(ActionListIds.composerPlus, (defaults, ctx, payload) => [
  ...defaults
    .filter((a) => a.id !== 'camera')
    .map((a) => (a.id === 'image' ? { ...a, label: '图片' } : a)),
  {
    id: 'host.redPacket',
    label: '红包',
    style: 'primary',
    perform() {
      console.log('打开自定义红包弹窗', payload)
    },
  },
  {
    id: 'host.poll',
    label: '投票',
    perform() {
      console.log('发起群投票', payload)
    },
  },
])
```

**实拍效果对比（默认加号面板 vs `actions.extend` 隐藏部分项并追加「红包」「投票」）**：

| 默认加号面板 | 定制加号面板（追加「红包」「投票」业务按钮） |
| :---: | :---: |
| ![默认加号面板](./images/08_chat_plus.png) | ![定制加号面板](./images/custom/custom_02_plus_actions.png) |

**内置 `ActionListIds` 清单**：
- `ActionListIds.composerPlus`：聊天加号面板（4×2 分页网格）
- `ActionListIds.messageLongPress`：消息右键/长按菜单
- `ActionListIds.conversationLongPress`：会话右键/长按菜单
- `ActionListIds.conversationSwipe`：移动端会话侧滑菜单
- `ActionListIds.chatHeaderActions`：聊天页标题栏右侧动作
- `ActionListIds.userProfileActions`：用户资料页操作
- `ActionListIds.groupDetailActions`：群详情页操作
- `ActionListIds.groupMemberActions`：群成员操作面板

### 2. 第 4 档：替换动作菜单呈现器

如果你希望使用自有设计系统的 Dropdown / Drawer 绘制菜单，而复用 UIKit 的全部动作列表与执行逻辑，只需传入自定义 `NavAdapter`（或复用 `createVueNavAdapter()` 并在自己的呈现组件中消费 `navAdapter.state.actionSheet`）：

```ts
import { createVueNavAdapter, defaultKit, type EmAction } from '@emkit/vue'

const baseAdapter = createVueNavAdapter()

// 覆写 presentActions，交由宿主菜单组件渲染
const customAdapter = {
  ...baseAdapter,
  presentActions(actions: readonly EmAction[]) {
    // 将 actions 交给宿主自己的弹出菜单组件；
    // 用户点击某一项时，只需调用 await action.perform()，所有业务逻辑仍由 UIKit 完成
    openMyCustomContextMenu(actions)
  },
}

defaultKit.setAdapter(customAdapter)
```

---

## 第 5 档：Vue 局部渲染插槽与整页替换

### 1. 内置组件开放的 Vue 插槽

`@emkit/vue` 内置容器统一开放 `header / item / footer` 及业务局部插槽，传入默认内容作为 fallback；容器负责点击态、禁用态、安全区与键盘/遮罩关闭，宿主只需专注内容绘制：

| 组件 | 插槽名 | 插槽作用域 Props | 典型用途 |
| --- | --- | --- | --- |
| `ConversationListPage` | `header` / `item` / `footer` | `item`: `{ conversation }` | 定制顶部标题栏、会话行（如增加 VIP 标签/业务状态）、底部版权/提示条 |
| `ChatPage` | `header` / `composer` | — | 定制聊天顶部栏（如工单信息条）、替换底部输入栏 |
| `MessageBubble` | `default` | `{ message }` | 在保留外层头像、方向对齐、重试按钮与悬停栏的前提下定制气泡内容 |
| `ActionSheet` | `header` / `item` / `footer` | `item`: `{ action }` | 定制菜单标题、自定义图标条目与底部取消栏 |
| `PlusPanel` | `header` / `item` / `footer` | `item`: `{ action }` | 定制加号面板顶部提示、图标卡片样式与底部扩展区 |

示例：使用 `ConversationListPage` 的 `#item` 插槽在会话行右侧增加自定义业务标签：

```vue
<template>
  <ConversationListPage :kit="defaultKit">
    <template #item="{ conversation }">
      <div class="my-conv-row">
        <strong>{{ conversation.name || conversation.conversationId }}</strong>
        <span v-if="conversation.isPinned" class="my-pin">置顶</span>
        <span v-if="conversation.unreadCount > 0" class="my-unread">
          {{ conversation.unreadCount }}
        </span>
      </div>
    </template>
  </ConversationListPage>
</template>
```

此外，`@emkit/core` 同步预留了全局插槽注册表 `defaultKit.slots.register(slotId, fn)`，支持以下 `SlotIds` 常量供插件与跨端配置使用：`SlotIds.messageBubbleTop`、`SlotIds.messageBubbleBottom`、`SlotIds.messageStatus`、`SlotIds.composerTop`、`SlotIds.composerBottom`、`SlotIds.conversationItemTrailing`、`SlotIds.chatBanner`。

**实拍效果对比（默认聊天页 vs `SlotIds.chatBanner` 业务公告横幅 + `SlotIds.messageBubbleBottom` 业务标签）**：

| 默认聊天页 | 局部插槽定制（顶部业务公告横幅 + 气泡下方业务标签） |
| :---: | :---: |
| ![默认聊天页](./images/06_chat.png) | ![局部插槽定制](./images/custom/custom_03_slots.png) |

### 2. 整页替换（`pages.register`）

所有内置目的地页面与步骤页面均注册在 `defaultKit.pages` 中（ID 统一来自 `PageIds`）。宿主可随时用自己的 Vue 组件替换任意内置页面。步骤页面只需遵守**无状态输入/输出契约**：完成时 `$emit('complete', value)`，返回时 `$emit('back')`。

```ts
import { defaultKit, PageIds } from '@emkit/vue'
import MyCustomUserProfilePage from './pages/MyCustomUserProfilePage.vue'

// 替换内置用户资料页（需在 registerVuePages(defaultKit) 之后调用）
defaultKit.pages.register(PageIds.userProfile, MyCustomUserProfilePage)
```

---

## 消息管道中间件与全局渲染器（位置静态地图卡片完整案例）

`@emkit/vue` 的消息扩展遵循两条原则：
1. **收发中间件全局生效**：`beforeSend` 可在发送前修改消息（如补充 `ext` 字段、敏感词改写）或返回 `null` 取消发送；`afterReceive` 可在入库前过滤（返回 `null`）或补齐接收消息字段。
2. **渲染器全局注册一次生效**：通过 `defaultKit.messages.registerRenderer(type, Component)` 注册后，在聊天列表与各类消息展示位置统一生效。

下面以**位置消息静态地图卡片（收发双方向统一渲染）**为例，给出端到端完整代码：

### 第 1 步：编写自定义位置气泡组件（`src/components/LocationBubble.vue`）

```vue
<template>
  <div class="loc-card" @click="onOpenMap">
    <div class="loc-head">
      <div class="loc-title">{{ title }}</div>
      <div class="loc-addr">{{ address }}</div>
    </div>
    <div class="loc-map">
      <img
        v-if="thumbUrl && !imgFailed"
        :src="thumbUrl"
        alt="位置地图预览"
        @error="imgFailed = true"
      />
      <div v-else class="loc-fallback">📍 {{ coordText }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { defaultKit, Ops, type Message } from '@emkit/vue'

const props = defineProps<{ message: Message }>()
const imgFailed = ref(false)

const title = computed(() => props.message.location?.name || '示例位置')
const coordText = computed(() => {
  const loc = props.message.location
  return loc ? `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}` : ''
})
const address = computed(() => props.message.location?.address || coordText.value)
const thumbUrl = computed(() => (props.message.ext?.thumbnailUrl as string) || '')

function onOpenMap(): void {
  if (!props.message.location) return
  void defaultKit.run(Ops.locationView, {
    location: props.message.location,
    messageId: props.message.messageId,
  })
}
</script>

<style scoped>
.loc-card {
  width: 236px;
  background: #ffffff;
  border: 1px solid #e4e9e7;
  border-radius: 12px;
  overflow: hidden;
  cursor: pointer;
  text-align: left;
  box-shadow: 0 2px 8px rgba(16, 36, 32, 0.06);
}
.loc-head {
  padding: 9px 12px 7px;
  background: #ffffff;
}
.loc-title {
  font-size: 13.5px;
  font-weight: 600;
  color: #16201e;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.loc-addr {
  margin-top: 2px;
  font-size: 11.5px;
  color: #7e8c88;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.loc-map {
  width: 100%;
  height: 112px;
  background: #edf3f1;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.loc-map img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.loc-fallback {
  font-size: 12px;
  color: #0e8a78;
}
</style>
```

### 第 2 步：注册收发管道中间件、全局渲染器与点击查看拦截

```ts
import { defaultKit, MessageType, Ops } from '@emkit/vue'
import LocationBubble from './components/LocationBubble.vue'

// 根据经纬度生成静态地图缩略图 URL（可替换为高德/腾讯/百度静态地图接口）
function buildStaticMapUrl(lat: number, lng: number, name = ''): string {
  return `https://your-server.example.com/api/static-map?lat=${lat}&lng=${lng}&name=${encodeURIComponent(name)}`
}

// 1. 发送前自动补齐 ext.thumbnailUrl，确保对端（含 iOS/Android/Web）也能直接展示地图缩略图
defaultKit.messages.beforeSend((msg) => {
  if (msg.type === MessageType.Location && msg.location && !msg.ext?.thumbnailUrl) {
    return {
      ...msg,
      ext: {
        ...msg.ext,
        thumbnailUrl: buildStaticMapUrl(
          msg.location.latitude,
          msg.location.longitude,
          msg.location.name ?? ''
        ),
      },
    }
  }
  return msg
})

// 2. 接收端兜底补齐：即使对端未传 thumbnailUrl，本端接收后仍自动拼出静态图地址
defaultKit.messages.afterReceive((msg) => {
  if (msg.type === MessageType.Location && msg.location && !msg.ext?.thumbnailUrl) {
    return {
      ...msg,
      ext: {
        ...msg.ext,
        thumbnailUrl: buildStaticMapUrl(
          msg.location.latitude,
          msg.location.longitude,
          msg.location.name ?? ''
        ),
      },
    }
  }
  return msg
})

// 3. 全局注册位置消息渲染器，收发双方向气泡自动切换为静态地图卡片
defaultKit.messages.registerRenderer(MessageType.Location, LocationBubble)

// 4. 使用 intercept 接管点击卡片后的位置查看行为（不与 builtin.location 产生 override 冲突）
defaultKit.intercept(Ops.locationView, async ({ location }) => {
  window.open(
    `https://uri.amap.com/marker?position=${location.longitude},${location.latitude}&name=${encodeURIComponent(location.name ?? '位置')}`,
    '_blank'
  )
})
```

**实拍效果对比（标准聊天页 vs `beforeSend` / `afterReceive` + `registerRenderer` 收发双方位置静态地图卡片）**：

| 默认聊天页 | 自定义全局消息渲染器（收发双方微信风位置静态地图卡片） |
| :---: | :---: |
| ![默认聊天页](./images/06_chat.png) | ![位置静态地图卡片渲染](./images/custom/custom_04_custom_renderer.png) |

---

## Op 四档介入、路由改绑与流程步骤编排

### 1. Op 四档介入（`on` / `intercept` / `override`）

UIKit 内所有有业务含义的动作都是强类型 `Op<Input, Output>`（定义在 `Ops` 类中）。宿主可以在不修改 UIKit 内部代码的前提下按四档介入：

```ts
import { defaultKit, Ops } from '@emkit/vue'

// 档位 1：on —— 纯观察操作结果（例如数据埋点）
defaultKit.on(Ops.groupCreate, (input, output) => {
  console.log('新建群成功，群 ID：', output.group.groupId, '群名：', input.name)
})

// 档位 2：intercept —— 洋葱式拦截（可改入参、改出参、或抛错取消）
defaultKit.intercept(Ops.messageSend, async (input, next) => {
  // 在发送前补充统一业务追踪字段
  const patched = {
    ...input,
    ext: { ...input.ext, source: 'web-portal' },
  }
  const result = await next(patched)
  return result
})

// 档位 3：override —— 完全替换实现（如对接自有业务模糊搜索）
defaultKit.override(Ops.contactSearchUser, async (input) => {
  const res = await fetch(`/api/users/search?q=${encodeURIComponent(input.keyword)}`)
  const users = await res.json()
  return { items: users }
})
```

> **数据层一致性保障**：无论通过 `intercept` 还是 `override` 返回的数据，UIKit 都会将最终输出按主键幂等写回数据层，并自动触发 `useConversations`、`useMessages`、`useContacts`、`useUser` 等响应式订阅刷新。

### 2. 意图改绑（`intents.bind`）

页面交互不写死跳转，而是发出命名意图（`Intents`）。宿主可用 `defaultKit.intents.bind` 改绑任意意图，接入自己的业务页面或弹窗：

```ts
import { defaultKit, Intents } from '@emkit/vue'

// 点击群成员头像时，改用宿主路由跳转到自有员工名片页
defaultKit.intents.bind(Intents.groupMemberTap, (payload, ctx) => {
  const router = (ctx.page as { router?: { push: (p: string) => void } } | null)?.router
  router?.push(`/employee/${payload.userId}`)
})
```

### 3. 流程步骤编排（`insertBefore` / `insertAfter` / `replace` / `remove`）

多步骤操作（如 `FlowNames.groupCreateFlow`、`FlowNames.contactAddFlow`、`FlowNames.groupInviteFlow` 等）由可编辑的 `EmFlowStep` 列表组成。每个内置流程的步骤 ID 是公开契约（见 `FlowStepSpecs`），找不到步骤 ID 时会直接抛错，避免静默失效。

示例：在建群流程 `group.createFlow`（默认步骤：`selectMembers` → `fillInfo` → `create` → `openChat`）的 `create` 步骤前插入一个自定义合规校验步骤：

```ts
import { defaultKit, FlowNames, StepResult, type EmFlowStep } from '@emkit/vue'

const auditStep: EmFlowStep<Record<string, unknown>> = {
  id: 'host.groupAudit',
  async run(ctx) {
    const memberIds = (ctx.data.memberIds as string[] | undefined) ?? []
    if (memberIds.length > 50) {
      // 返回 back 退回上一步并保留用户已填数据；返回 cancel 结束整个流程
      return StepResult.back()
    }
    return StepResult.ok({ extra: { auditedAt: Date.now() } })
  },
}

defaultKit.flows.insertBefore(FlowNames.groupCreateFlow, 'create', auditStep)
```

### 4. 主动驱动数据层刷新

除 SDK 推送与内置页面操作外，宿主也可以随时通过 `defaultKit.run(Op, input)` 主动触发数据类操作来拉取或更新数据层（结果自动回写内存视图并通知全部订阅方）：

```ts
import { defaultKit, Ops } from '@emkit/vue'

// 例如业务层更新了好友列表或群资料后，主动刷新数据层缓存
await defaultKit.run(Ops.contactLoadList, undefined)
await defaultKit.run(Ops.groupFetchInfo, { groupId: 'group_1001' })
```

---

## 插件开发

新功能（如第三方地图选点、表情回应、消息翻译、音视频通话等）推荐封装为独立插件，在 `defaultKit.setup(client, { plugins: [...] })` 中显式注入。

### 1. 插件接口与生命周期

插件实现 `EmPlugin` 接口：`{ id, version, requires, replaces, install(api), onLogin, onLogout }`。`install(api)` 拿到的 `api`（`EmkitApi`）与宿主扩展点完全一致，运行时能力（`run`、`presentForResult`、`page`）通过传给 Op 与 Step 的 `ctx` 提供。

### 2. 内置插件清单与冲突治理

`@emkit/core` 与 `@emkit/vue` 默认自动加载 **10 个内置插件**：
- **一期基础内置插件（5 个）**：`builtin.location`、`builtin.contact`、`builtin.media`、`builtin.voice`、`builtin.dialog`。
- **二期高阶消息内置插件（5 个）**：
  - `builtin.quote`：接管消息菜单「引用」动作，通过 `beforeSend` 写入 `ext.msgQuote`，挂载 `composer.top` 引用预览条与 `message.bubbleTop` 引用块（点击回跳并高亮原消息）。
  - `builtin.edit`：接管己方文本消息菜单「编辑」动作，挂载 `composer.top` 编辑条与 `message.status`「已编辑」标注。
  - `builtin.pin`：注册 `PageIds.pinnedMessages` 置顶消息列表页，接管「置顶 / 取消置顶」动作并挂载 `chat.banner` 置顶横幅。
  - `builtin.forward`：注册 `MessageType.Combine` 合并转发气泡、`PageIds.combineDetail` 聊天记录详情页与 `PageIds.forwardTarget` 转发目标选择页，接管「转发」与「多选」动作。
  - `builtin.report`：注册 `PageIds.reportMessage` 举报页，接管「举报」动作并驱动 `message.reportFlow` 流程。

- **加载顺序**：内置插件 → `setup` 传入的宿主插件（按数组顺序）→ 宿主在 `setup` 后直接调用的配置（优先级最高）。
- **冲突直接报错**：每个操作（`register` / `override`）、页面、消息渲染器均记录所有者。若两个插件修改同一项，会在 `setup` 阶段立即抛错并指出冲突双方；若插件有意替换某个内置插件或其他插件，必须在定义中显式声明 `replaces: ['<目标插件 id>']`。
- **版本与依赖检查**：`requires.kit` 支持 SemVer 范围（如 `^0.2.0`、`>=0.2.0`）；`requires.plugins` 声明前置插件依赖，不满足时在 `setup` 阶段直接报错。

### 3. 安装与接入二期 3 个独立外部插件包

除 5 个内置二期插件外，表情回应、群话题与消息翻译以独立外部插件包交付（位于 `packages/plugin-*`），宿主按需安装并在 `defaultKit.setup(client, { plugins: [...] })` 中显式注入：

| 插件包名 | 插件 ID | 工厂函数 | 能力说明 |
| --- | --- | --- | --- |
| `@emkit/plugin-reaction` | `plugin.reaction` | `createReactionPlugin({ quickEmojis? })` | 扩展消息菜单「表情回应」弹出快捷表情选择器，挂载 `message.bubbleBottom` 展示回应胶囊条、己方高亮切换与回应成员详情弹窗 |
| `@emkit/plugin-thread` | `plugin.thread` | `createThreadPlugin()` | 扩展群消息菜单「发起/进入话题」与群详情「群话题」，挂载 `message.bubbleBottom` 翡翠绿话题入口条，注册 `threadList` 与 `threadChat` 页面 |
| `@emkit/plugin-translate` | `plugin.translate` | `createTranslatePlugin({ defaultTargetLang?, translateProvider? })` | 扩展文本消息菜单「翻译 / 隐藏译文」，支持通过 `translateProvider` 拦截 `Ops.messageTranslate` 接管翻译，挂载 `message.bubbleBottom` 译文卡片与「收起」按钮 |

**本地 workspace / 依赖配置（`package.json`）**：

```json
{
  "dependencies": {
    "@emkit/vue": "file:../packages/vue",
    "@emkit/plugin-reaction": "file:../packages/plugin-reaction",
    "@emkit/plugin-thread": "file:../packages/plugin-thread",
    "@emkit/plugin-translate": "file:../packages/plugin-translate"
  }
}
```

**在宿主初始化时显式注入（零冲突接入示例）**：

```ts
import { defaultKit, registerVuePages } from '@emkit/vue'
import { createReactionPlugin } from '@emkit/plugin-reaction'
import { createThreadPlugin } from '@emkit/plugin-thread'
import { createTranslatePlugin } from '@emkit/plugin-translate'

defaultKit.reset()
registerVuePages(defaultKit)

defaultKit.setup(client, {
  tokenProvider,
  plugins: [
    // 1. 表情回应插件（可自定义快捷表情列表）
    createReactionPlugin({
      quickEmojis: ['👍', '❤️', '😂', '😮', '😢', '🙏'],
    }),
    // 2. 群话题插件
    createThreadPlugin(),
    // 3. 消息翻译插件（不传 translateProvider 时默认走环信 5.x SDK 原生翻译）
    createTranslatePlugin({
      defaultTargetLang: 'zh-Hans',
      // 可选：接入自定义翻译服务或在 SDK 未开通翻译时提供降级逻辑
      async translateProvider(text, targetLang) {
        return `[${targetLang}] ${text}`
      },
    }),
  ],
})
```

### 4. 完整示例：编写高德地图插件替换 `builtin.location`

```ts
import {
  EmCancelError,
  MessageType,
  Ops,
  PageIds,
  type EmPlugin,
  type LocationPickOutput,
  type LocationViewInput,
} from '@emkit/vue'
import AMapPickerPage from './AMapPickerPage.vue'
import LocationBubble from './LocationBubble.vue'

export function createAMapPlugin(config: { apiKey: string }): EmPlugin {
  return {
    id: 'com.example.amap',
    version: '1.0.0',
    requires: {
      kit: '>=0.1.14',
    },
    // 显式声明替换内置位置插件，避免 setup 阶段报所有权冲突
    replaces: ['builtin.location'],

    install(api) {
      // 1. 注册自定义选点页与位置气泡渲染器
      api.pages.register(PageIds.locationExample, AMapPickerPage)
      api.messages.registerRenderer(MessageType.Location, LocationBubble)

      // 2. 替换 location.pick：打开高德选点页面并等待用户确认或返回
      api.ops.override<void, LocationPickOutput>(Ops.locationPick, async (_input, ctx) => {
        const res = await ctx.presentForResult<LocationPickOutput>({
          type: PageIds.locationExample,
          props: { apiKey: config.apiKey },
        })
        if (res.kind === 'back') throw new EmCancelError('amap pick cancelled')
        return res.value
      })

      // 3. 替换 location.view：打开地图详情
      api.ops.override<LocationViewInput, void>(Ops.locationView, async ({ location }) => {
        window.open(
          `https://uri.amap.com/marker?position=${location.longitude},${location.latitude}&name=${encodeURIComponent(location.name ?? '位置')}`,
          '_blank'
        )
      })
    },

    onLogin() {
      // 登录时初始化插件缓存
    },

    onLogout() {
      // 登出时清理插件缓存（不会清除宿主已注册的监听）
    },
  }
}
```

在宿主中显式注入该插件：

```ts
import { defaultKit, registerVuePages } from '@emkit/vue'
import { createAMapPlugin } from './plugins/amap'

defaultKit.reset()
registerVuePages(defaultKit)

defaultKit.setup(client, {
  tokenProvider,
  plugins: [createAMapPlugin({ apiKey: 'YOUR_AMAP_KEY' })],
})
```
