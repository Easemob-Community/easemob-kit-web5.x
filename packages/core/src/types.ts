// emkit 核心公共类型。所有名字与 spec/catalog.json 对应，类型来自生成的 catalog.ts。

import type { Op, Intent } from './generated/op'
import type {
  ConversationType,
  PageIds,
  MessageType,
} from './generated/catalog'
import { EmCancelError } from './errors'

export { EmCancelError }

// ── 页面与导航 ────────────────────────────────────────────────────────────────

/** 页面交回的结果：正常完成一律用 ok(value)；系统返回（返回键、手势、浏览器后退）才是 back。 */
export type PageResult<T> =
  | { kind: 'ok'; value: T }
  | { kind: 'back' }

export function pageOk<T>(value: T): PageResult<T> {
  return { kind: 'ok', value }
}

export function pageBack<T = never>(): PageResult<T> {
  return { kind: 'back' }
}

/** 推给导航适配层的页面描述。type 是 catalog 中的页面 id 或插件注册的自定义页面 id；props 传给页面组件。 */
export interface PageDescriptor {
  type: string
  props?: Record<string, unknown>
  /** 目的地页面：用于宿主路由的路径（可选）；步骤页面不需要。 */
  path?: string
}

/**
 * 平台导航适配层。核心只通过它和平台导航交互，只做两件事：
 * - push(page)：推入页面并等待结果（ok 或 back）；
 * - popToBase()：流程结束时一起退出，回到发起页面。
 */
export interface NavAdapter {
  push<T>(descriptor: PageDescriptor): Promise<PageResult<T>>
  popToBase(): void
  /** 可选：宿主路由的返回；没有时由各平台适配层自行处理。 */
  back?(): void
  /** 可选：宿主 / 适配层当前页面上下文，传给回调的 PageContext.page。 */
  getCurrentPage?(): unknown
  /** 可选：呈现动作菜单（长按菜单、底部面板等）。没有时由页面组件自行呈现。 */
  presentActions?(actions: readonly EmAction[], ctx: PageContext, payload?: unknown): void
}

// ── 步骤结果 ──────────────────────────────────────────────────────────────────

/** 步骤结果：ok 进入下一步并合并 value（Partial<D>）；back 退到上一步（保留 ctx.data）；cancel 结束流程。 */
export type StepResult<D extends object> =
  | { kind: 'ok'; value: Partial<D> }
  | { kind: 'back' }
  | { kind: 'cancel' }

export const StepResult = {
  ok<D extends object>(value: Partial<D> = {}): StepResult<D> {
    return { kind: 'ok', value }
  },
  back<D extends object>(): StepResult<D> {
    return { kind: 'back' }
  },
  cancel<D extends object>(): StepResult<D> {
    return { kind: 'cancel' }
  },
}

// ── 流程会话与上下文 ──────────────────────────────────────────────────────────

/** 流程会话：sessionId → 当前步骤 + ctx.data。流程结束（完成、取消、失败）后从会话表删除。 */
export interface EmFlowSession<D extends object = Record<string, unknown>> {
  sessionId: string
  flowName: string
  stepIndex: number
  data: D
}

/**
 * 运行时上下文。传给操作实现、步骤实现、拦截器和事件监听器，宿主和插件据此获取当前页面上下文、
 * 调用其他操作、打开页面并等待结果。不放在插件 api 上。
 */
export interface Ctx<D extends object = Record<string, unknown>> {
  /** 当前流程会话的数据；不在流程中时是空对象。宿主自定义数据放在 extra 字段。 */
  readonly data: D
  /** 当前流程会话 id；不在流程中时为 undefined。 */
  readonly sessionId?: string
  /** 当前 kit 页面上下文（宿主路由实例、DOM 容器等，由导航适配层提供）。 */
  readonly page: unknown
  /** 调用另一个操作（走完整的拦截链和事件）。 */
  run<I, O>(op: Op<I, O>, input: I): Promise<O>
  /** 打开一个页面并等待结果。 */
  presentForResult<T>(descriptor: PageDescriptor): Promise<PageResult<T>>
}

// ── 流程定义与步骤 ────────────────────────────────────────────────────────────

export interface EmFlowStep<D extends object> {
  readonly id: string
  /** 可选：这一步会调用的操作名，setup 结束时检查它们都已注册。内置步骤由核心自动声明。 */
  readonly calledOps?: readonly string[]
  run(ctx: Ctx<D>): Promise<StepResult<D>>
}

/** 可编辑的流程步骤列表。insertBefore/insertAfter/replace/remove 找不到步骤 id 时直接报错。 */
export interface EmFlow<D extends object> {
  readonly name: string
  readonly steps: ReadonlyArray<EmFlowStep<D>>
  insertBefore(stepId: string, step: EmFlowStep<D>): void
  insertAfter(stepId: string, step: EmFlowStep<D>): void
  replace(stepId: string, step: EmFlowStep<D>): void
  remove(stepId: string): void
}

export function createEmFlow<D extends object>(
  name: string,
  initialSteps: EmFlowStep<D>[] = []
): EmFlow<D> {
  const steps: EmFlowStep<D>[] = [...initialSteps]
  function indexOf(stepId: string): number {
    const i = steps.findIndex((s) => s.id === stepId)
    if (i === -1) {
      throw new Error(`emkit: step "${stepId}" not found in flow "${name}"`)
    }
    return i
  }
  return {
    name,
    get steps() {
      return steps
    },
    insertBefore(stepId, step) {
      steps.splice(indexOf(stepId), 0, step)
    },
    insertAfter(stepId, step) {
      steps.splice(indexOf(stepId) + 1, 0, step)
    },
    replace(stepId, step) {
      steps.splice(indexOf(stepId), 1, step)
    },
    remove(stepId) {
      steps.splice(indexOf(stepId), 1)
    },
  }
}

/** 流程最终结果。intents.emit 返回它，同时发出对应的流程结束事件。 */
export type FlowOutcome =
  | { kind: 'completed'; flow: string; sessionId: string; output: Record<string, unknown> }
  | { kind: 'cancelled'; flow: string; sessionId: string }
  | { kind: 'failed'; flow: string; sessionId: string; errorCode: string; errorMessage?: string }

// ── 意图 ──────────────────────────────────────────────────────────────────────

export type IntentHandler<P> = (payload: P, ctx: PageContext) => unknown

/** 页面上下文：回调（拦截器、意图处理器、动作扩展、事件监听）看到的当前 kit 页面信息与运行时能力。 */
export interface PageContext {
  /** 当前页面上下文（也是 Ctx.page）：宿主路由实例、DOM 容器等，由导航适配层提供。 */
  readonly page: unknown
  /** 当前流程会话 id（在流程内时）。 */
  readonly sessionId?: string
  /** 在回调中调用已注册操作（走完整拦截链与数据层写回）。 */
  readonly run?: <I, O>(op: Op<I, O>, input: I) => Promise<O>
  /** 在回调中启动命名流程。 */
  readonly runFlow?: (flowName: string, initialData?: Record<string, unknown>) => Promise<FlowOutcome>
  /** 在回调中打开目的地页面。 */
  readonly presentPage?: (descriptor: PageDescriptor) => void
  /** 在回调中发出命名意图。 */
  readonly emitIntent?: <P>(intent: Intent<P>, payload: P) => Promise<unknown>
}

// ── 操作实现 ──────────────────────────────────────────────────────────────────

export type OpImpl<I, O> = (input: I, ctx: Ctx) => Promise<O> | O

/** 洋葱式拦截器：可以改输入、改输出、取消（抛错）。不调用 next 即为替换。 */
export type OpInterceptor<I, O> = (
  input: I,
  next: (input: I) => Promise<O>,
  ctx: Ctx
) => Promise<O> | O

export type OpListener<I, O> = (input: I, output: O, ctx: Ctx) => void

// ── 动作与菜单 ────────────────────────────────────────────────────────────────

/** 动作样式：默认 / 危险 / 主要 / 禁用 */
export type ActionStyle = 'default' | 'danger' | 'primary' | 'disabled'

/** 动作呈现位置：菜单、前滑、后滑（会话侧滑）、悬停操作栏 */
export type ActionPlacement = 'menu' | 'leading' | 'trailing' | 'hover'

/** 六端统一结构：id、label、icon、style、subtitle、badge、placement、visible、perform。 */
export interface EmAction {
  readonly id: string
  readonly label: string
  readonly icon?: string
  readonly style?: ActionStyle
  readonly subtitle?: string
  readonly badge?: string | number
  readonly placement?: ActionPlacement
  readonly visible?: boolean
  perform(): void | Promise<void>
}

export type ActionTransformer = (defaults: EmAction[], ctx: PageContext, payload?: unknown) => EmAction[]

// ── 消息管道与渲染器 ──────────────────────────────────────────────────────────

/** beforeSend：可修改或取消发送（返回 null 取消）；afterReceive：可过滤（返回 null）或改写消息。 */
export type BeforeSendFn = (message: import('./generated/catalog').Message) => import('./generated/catalog').Message | null | Promise<import('./generated/catalog').Message | null>
export type AfterReceiveFn = (message: import('./generated/catalog').Message) => import('./generated/catalog').Message | null | Promise<import('./generated/catalog').Message | null>

/** 渲染类扩展点（Web 里是组件；核心只保存注册值）。 */
export type RendererFn<Model = unknown> = (ctx: RenderContext, model: Model, fallback: unknown) => unknown

export interface RenderContext {
  readonly page: unknown
  readonly message?: import('./generated/catalog').Message
  readonly props?: Record<string, unknown>
}

export type SlotFn<Model = unknown> = (ctx: RenderContext, model: Model, fallback: unknown) => unknown

// ── 事件 ──────────────────────────────────────────────────────────────────────

export type EventHandler = (payload: unknown, ctx: PageContext) => void

// ── 插件 ──────────────────────────────────────────────────────────────────────

/**
 * 扩展点集合：宿主和插件使用同一套公开接口。
 * 插件在 install(api) 中拿到的 api 只有这些字段；运行时能力（run / presentForResult / page）在 ctx 上。
 */
export interface EmkitApi {
  readonly ops: {
    register<I, O>(op: Op<I, O>, impl: OpImpl<I, O>): void
    intercept<I, O>(op: Op<I, O>, fn: OpInterceptor<I, O>): void
    override<I, O>(op: Op<I, O>, impl: OpImpl<I, O>): void
    on<I, O>(op: Op<I, O>, listener: OpListener<I, O>): void
  }
  readonly flows: {
    register<D extends object>(flow: EmFlow<D>): void
    get(name: string): EmFlow<Record<string, unknown>> | undefined
    insertBefore<D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>): void
    insertAfter<D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>): void
    replace<D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>): void
    remove(flowName: string, stepId: string): void
  }
  readonly steps: {
    register<D extends object>(id: string, step: EmFlowStep<D>): void
  }
  readonly pages: {
    register(id: string, component: unknown): void
  }
  readonly intents: {
    bind<P>(intent: Intent<P>, handler: IntentHandler<P>): void
  }
  readonly messages: {
    registerRenderer(type: string, renderer: unknown): void
    beforeSend(fn: BeforeSendFn): void
    afterReceive(fn: AfterReceiveFn): void
  }
  readonly actions: {
    extend(listId: string, fn: ActionTransformer): void
  }
  readonly slots: {
    register(slotId: string, fn: SlotFn): void
  }
  readonly events: {
    on(type: string, handler: EventHandler): () => void
    emit(type: string, payload?: unknown, extra?: Record<string, unknown>): void
  }
  readonly lifecycle: {
    onLogin(fn: () => void): void
    onLogout(fn: () => void): void
  }
  readonly i18n: {
    register(locale: string, messages: Record<string, string>): void
  }
  readonly theme: {
    register(tokens: Record<string, string>): void
  }
}

/** 插件定义。install 只能使用 api 上的公开扩展点；运行时能力通过传给操作和步骤的 ctx 提供。 */
export interface EmPlugin {
  readonly id: string
  readonly version: string
  readonly requires?: {
    /** kit 版本范围，如 "^0.1.0"、">=0.1.0" */
    readonly kit?: string
    /** 必须已加载的插件 id */
    readonly plugins?: readonly string[]
  }
  /** 本插件有意替换的其他插件 id（冲突检测时豁免） */
  readonly replaces?: readonly string[]
  install(api: EmkitApi): void
  onLogin?(): void
  onLogout?(): void
}

// ── 宿主数据层接口 ────────────────────────────────────────────────────────────

/** 消息窗口订阅回调：每次数据变化推送新的快照（按时间升序）。 */
export type MessageWindowListener = (messages: readonly import('./generated/catalog').Message[]) => void

/** 会话列表订阅回调。 */
export type ConversationListener = (conversations: readonly import('./generated/catalog').Conversation[]) => void

/** 全量用户资料 Map 订阅回调。 */
export type UsersMapListener = (users: ReadonlyMap<string, import('./generated/catalog').User>) => void

/** 宿主用户资料提供器：当数据层缺失指定用户资料时批量回调拉取。 */
export type ProfileProvider = (userIds: string[]) => Promise<readonly import('./generated/catalog').User[]>

/**
 * kit 数据层挂在 Kit 上的公开接口。
 * 页面只从这里读数据、订阅变化；写入通过操作完成。
 */
export interface KitData {
  login(userId: string): Promise<void>
  logout(): Promise<void>
  /** 获取当前已登录用户 ID（未登录时返回 null）。 */
  getCurrentUserId(): string | null
  subscribeConversations(listener: ConversationListener): () => void
  getConversationsSnapshot(): readonly import('./generated/catalog').Conversation[]
  /** 打开会话的消息窗口（默认加载最近 20 条），返回取消订阅函数。 */
  subscribeMessages(type: ConversationType, conversationId: string, listener: MessageWindowListener): () => void
  getMessagesSnapshot(type: ConversationType, conversationId: string): readonly import('./generated/catalog').Message[]
  /** 按消息 id（服务端 id 或本地 id 别名）查找已缓存的消息。 */
  getMessageSnapshot(messageId: string): import('./generated/catalog').Message | undefined
  /** 订阅指定消息（按 messageId 或 localId）的附件发送上传进度（0~100，非上传态为 undefined）。 */
  subscribeMessageUploadProgress(messageId: string, listener: (progress: number | undefined) => void): () => void
  /** 读取指定消息当前的附件发送上传进度（0~100，非上传态返回 undefined）。 */
  getMessageUploadProgress(messageId: string): number | undefined
  /** 打开/关闭当前聊天页对应的会话：设置 SDK 当前会话并标记已读。 */
  openConversation(type: ConversationType, conversationId: string): void
  closeConversation(type: ConversationType, conversationId: string): void
  /** 订阅单个用户资料（SDK 用户属性或宿主 Provider）；返回当前快照和取消函数。 */
  subscribeUser(userId: string, listener: (user: import('./generated/catalog').User | undefined) => void): () => void
  getUserSnapshot(userId: string): import('./generated/catalog').User | undefined
  /** 订阅全量已缓存用户资料表，任意用户资料更新时推送新快照。 */
  subscribeUsers(listener: UsersMapListener): () => void
  /** 读取当前已缓存用户资料表的只读快照。 */
  getUsersSnapshot(): ReadonlyMap<string, import('./generated/catalog').User>
  /** 批量写入或更新用户资料到数据层，并联动刷新会话列表、好友列表与订阅者。 */
  upsertUsers(users: readonly import('./generated/catalog').User[]): void
  /** 批量拉取缺失的用户资料（优先走宿主 profileProvider，未覆盖部分回退 SDK userInfoManager）。 */
  fetchUserProfiles(
    userIds: readonly string[],
    options?: { force?: boolean }
  ): Promise<import('./generated/catalog').User[]>
  /** 订阅群信息。 */
  subscribeGroup(groupId: string, listener: (group: import('./generated/catalog').Group | undefined) => void): () => void
  getGroupSnapshot(groupId: string): import('./generated/catalog').Group | undefined
  /** 订阅群成员列表。 */
  subscribeGroupMembers(groupId: string, listener: (members: readonly import('./generated/catalog').GroupMember[]) => void): () => void
  getGroupMembersSnapshot(groupId: string): readonly import('./generated/catalog').GroupMember[]
  /** 订阅好友列表。 */
  subscribeContacts(listener: (contacts: readonly import('./generated/catalog').User[]) => void): () => void
  getContactsSnapshot(): readonly import('./generated/catalog').User[]
  /** 订阅好友申请列表。 */
  subscribeContactRequests(listener: (requests: readonly import('./generated/catalog').ContactRequest[]) => void): () => void
  getContactRequestsSnapshot(): readonly import('./generated/catalog').ContactRequest[]
  /** 订阅已加入群列表。 */
  subscribeGroups(listener: (groups: readonly import('./generated/catalog').Group[]) => void): () => void
  getGroupsSnapshot(): readonly import('./generated/catalog').Group[]
  /** 获取指定会话的置顶消息列表快照。 */
  getPinnedMessages(conversationId: string): readonly import('./generated/catalog').PinnedMessageInfo[]
  /** 订阅指定会话的置顶消息列表变化。 */
  subscribePinnedMessages(
    conversationId: string,
    listener: (items: readonly import('./generated/catalog').PinnedMessageInfo[]) => void
  ): () => void
  /** 全量设置指定会话的置顶消息列表（按 messageId 幂等写入并同步消息 isPinned 状态）。 */
  setPinnedMessages(
    conversationId: string,
    items: readonly import('./generated/catalog').PinnedMessageInfo[]
  ): void
  /** 更新指定消息的表情回应列表并通知消息窗口订阅者。 */
  updateMessageReactions(
    conversationId: string,
    messageId: string,
    reactions: readonly import('./generated/catalog').ReactionItem[]
  ): void
  /** 应用消息文本编辑结果并标记 isEdited / editedAt。 */
  applyMessageEdited(
    conversationId: string,
    messageId: string,
    newText: string,
    editedAt: number
  ): void
  /** 设置或清除指定消息的译文缓存并通知消息窗口订阅者。 */
  setMessageTranslation(
    conversationId: string,
    messageId: string,
    translation: import('./generated/catalog').TranslationResult | undefined
  ): void
  /** 获取指定群组的话题列表快照。 */
  getThreads(groupId: string): readonly import('./generated/catalog').ChatThreadInfo[]
  /** 订阅指定群组的话题列表变化。 */
  subscribeThreads(
    groupId: string,
    listener: (items: readonly import('./generated/catalog').ChatThreadInfo[]) => void
  ): () => void
  /** 幂等写入或更新单条群话题信息。 */
  upsertThread(thread: import('./generated/catalog').ChatThreadInfo): void
  /** 更新指定消息关联的话题摘要信息并通知消息窗口订阅者。 */
  updateMessageThreadInfo(
    conversationId: string,
    messageId: string,
    threadInfo: import('./generated/catalog').ChatThreadInfo | undefined
  ): void
}

export type PageId = (typeof PageIds)[keyof typeof PageIds]
export type MessageTypeId = MessageType
