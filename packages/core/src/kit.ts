// emkit 核心：kit 单例（操作注册表、拦截器链、流程会话表、意图绑定、插件机制、事件、动作列表）。
// 与平台无关的部分都在这里；平台导航只通过 NavAdapter 接入；数据层通过 attachDataLayer 接入。

import {
  Ops,
  Intents,
  PageIds,
  EventNames,
  ActionListIds,
  FlowNames,
  FlowStepSpecs,
  ComposerPlusActions,
  MessageLongPressActions,
  ConversationLongPressActions,
  ConversationSwipeActions,
  ChatHeaderActionsActions,
  UserProfileActionsActions,
  GroupDetailActionsActions,
  GroupMemberActionsActions,
  ConnectionState,
  type FlowStepSpec,
} from './generated/catalog'
import type {
  ActionTransformer,
  AfterReceiveFn,
  BeforeSendFn,
  Ctx,
  EmAction,
  EmFlow,
  EmFlowSession,
  EmFlowStep,
  EmkitApi,
  EmPlugin,
  EventHandler,
  FlowOutcome,
  IntentHandler,
  KitData,
  NavAdapter,
  OpImpl,
  OpInterceptor,
  OpListener,
  PageContext,
  PageDescriptor,
  PageResult,
  ProfileProvider,
  SlotFn,
  StepResult,
  UsersMapListener,
} from './types'
import { EmCancelError, EmKitError, errorCodeOf, errorMessageOf } from './errors'
import { createBuiltinFlows, flowInitialDefaults, flowOutput, NAV_AFTER_COMPLETE } from './flows'
import type { Op, Intent } from './generated/op'
import type { Message } from './generated/catalog'
import { setupDataLayer, type SdkClientLike } from './data-layer'
import { createBuiltinPlugins, headlessBuiltinUi } from './plugins/builtin'

// 当前核心包版本（用于插件 requires.kit 版本范围检查）
export const KIT_VERSION = '0.2.4'

// ── Semver ────────────────────────────────────────────────────────────────────

function parseSemver(v: string): [number, number, number] {
  const parts = v.trim().replace(/^[^\d]*/, '').split('.').map((n) => parseInt(n, 10) || 0)
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0]
}

function cmpSemver(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1
  }
  return 0
}

/** 支持 "^x.y.z"、">=x.y.z"、">x.y.z"、"<=x.y.z"、"<x.y.z"、"=x.y.z" 和精确版本；空格分隔的多个条件需同时满足。 */
export function satisfiesRange(kitVersion: string, range: string): boolean {
  const v = parseSemver(kitVersion)
  const clauses = range.trim().split(/\s+/).filter(Boolean)
  if (clauses.length === 0) return false
  for (const raw of clauses) {
    const c = raw.trim()
    if (c.startsWith('^')) {
      const r = parseSemver(c.slice(1))
      if (r[0] > 0) {
        if (!(v[0] === r[0] && cmpSemver(v, r) >= 0)) return false
      } else if (r[1] > 0) {
        if (!(v[0] === 0 && v[1] === r[1] && v[2] >= r[2])) return false
      } else if (!(v[0] === 0 && v[1] === 0 && v[2] === r[2])) {
        return false
      }
    } else if (c.startsWith('>=')) {
      if (cmpSemver(v, parseSemver(c.slice(2))) < 0) return false
    } else if (c.startsWith('<=')) {
      if (cmpSemver(v, parseSemver(c.slice(2))) > 0) return false
    } else if (c.startsWith('>')) {
      if (cmpSemver(v, parseSemver(c.slice(1))) <= 0) return false
    } else if (c.startsWith('<')) {
      if (cmpSemver(v, parseSemver(c.slice(1))) >= 0) return false
    } else if (c.startsWith('=')) {
      if (cmpSemver(v, parseSemver(c.slice(1))) !== 0) return false
    } else if (cmpSemver(v, parseSemver(c)) !== 0) {
      return false
    }
  }
  return true
}

// ── 内部类型 ──────────────────────────────────────────────────────────────────

type AnyImpl = (input: unknown, ctx: Ctx) => Promise<unknown> | unknown
type AnyInterceptor = (input: unknown, next: (input: unknown) => Promise<unknown>, ctx: Ctx) => Promise<unknown> | unknown
type AnyListener = (input: unknown, output: unknown, ctx: Ctx) => void
type AnyFlow = EmFlow<Record<string, unknown>>

interface FlowSessionInternal {
  session: EmFlowSession<Record<string, unknown>>
  flow: AnyFlow
  navAfterComplete?: PageDescriptor
}

interface ResultHook {
  fn: (input: unknown, output: unknown, ctx: Ctx) => void | Promise<void>
}

interface PluginMeta {
  plugin: EmPlugin
  replaces: string[]
}

/** 数据层挂到 kit 上的内部接口（不通过插件 api 暴露）。 */
export interface KitInternals {
  onResult(opName: string, fn: (input: unknown, output: unknown, ctx: Ctx) => void | Promise<void>): void
  /** 给数据层提供的 SDK 客户端（setup 时传入）。 */
  getClient(): SdkClientLike | null
  getTokenProvider(): ((userId: string) => Promise<string>) | undefined
  getProfileProvider(): ProfileProvider | undefined
  /** 数据层注册 kit 内置操作（所有者记为 kit，插件可替换）。 */
  registerBuiltin<I, O>(op: Op<I, O>, impl: OpImpl<I, O>): void
  runMessagesBeforeSend(message: Message): Promise<Message | null>
  runMessagesAfterReceive(message: Message): Promise<Message | null>
  currentPageContext(): PageContext
  makeCtx(data: Record<string, unknown>, sessionId?: string): Ctx
}

// ── Kit 公开接口 ──────────────────────────────────────────────────────────────

export interface Kit extends KitData, KitInternals {
  readonly version: string

  // 操作
  register<I, O>(op: Op<I, O>, impl: OpImpl<I, O>): void
  run<I, O>(op: Op<I, O>, input: I): Promise<O>
  intercept<I, O>(op: Op<I, O>, fn: OpInterceptor<I, O>): void
  override<I, O>(op: Op<I, O>, impl: OpImpl<I, O>): void
  on<I, O>(op: Op<I, O>, listener: OpListener<I, O>): void
  readonly ops: {
    has(name: string): boolean
    names(): string[]
  }

  // 意图
  readonly intents: {
    bind<P>(intent: Intent<P>, handler: IntentHandler<P>): void
    emit<P>(intent: Intent<P>, payload: P): Promise<unknown>
  }

  // 流程
  readonly flows: {
    register<D extends object>(flow: EmFlow<D>): void
    get(name: string): AnyFlow | undefined
    has(name: string): boolean
    names(): string[]
    insertBefore<D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>): void
    insertAfter<D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>): void
    replace<D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>): void
    remove(flowName: string, stepId: string): void
  }
  readonly steps: {
    register<D extends object>(id: string, step: EmFlowStep<D>): void
    get(id: string): EmFlowStep<Record<string, unknown>> | undefined
  }
  readonly sessions: Map<string, EmFlowSession<Record<string, unknown>>>
  runFlow(flowName: string, initialData?: Record<string, unknown>): Promise<FlowOutcome>

  // 页面 / 渲染器 / 动作 / 插槽 / 事件 / 生命周期 / 文案 / 主题
  readonly pages: {
    register(id: string, component: unknown): void
    resolve(id: string): unknown | undefined
    ids(): string[]
  }
  readonly messages: {
    registerRenderer(type: string, renderer: unknown): void
    getRenderer(type: string): unknown | undefined
    beforeSend(fn: BeforeSendFn): void
    afterReceive(fn: AfterReceiveFn): void
  }
  readonly actions: {
    extend(listId: string, fn: ActionTransformer): void
    get(listId: string, payload?: unknown): EmAction[]
    ids(): string[]
  }
  /** 兼容旧写法：等同 actions.get。 */
  getActions(listId: string, payload?: unknown): EmAction[]
  readonly slots: {
    register(slotId: string, fn: SlotFn): void
    get(slotId: string): SlotFn[]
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
    get(locale: string): Record<string, string>
  }
  readonly theme: {
    register(tokens: Record<string, string>): void
    get(): Record<string, string>
  }

  // 宿主可直接调用的扩展方法与入口
  intentBind<P>(intent: Intent<P>, handler: IntentHandler<P>): void
  intentEmit<P>(intent: Intent<P>, payload: P): Promise<unknown>
  registerFlow<D extends object>(flow: EmFlow<D>): void

  // 导航
  setAdapter(adapter: NavAdapter | null): void
  getAdapter(): NavAdapter | null
  back(): void
  presentForResult<T>(descriptor: PageDescriptor): Promise<PageResult<T>>
  presentPage(descriptor: PageDescriptor): void
  presentActions(listId: string, payload?: unknown): EmAction[]
  currentPage(): unknown

  // 初始化与插件
  setup(client: SdkClientLike | null, options?: SetupOptions): Kit
  readonly loadedPlugins: Set<string>
  readonly plugins: ReadonlyMap<string, EmPlugin>
  reset(): void
}

export interface SetupOptions {
  plugins?: EmPlugin[]
  tokenProvider?: (userId: string) => Promise<string>
  /** 可选用户资料提供器：当数据层缺失指定用户资料时批量回调宿主拉取 */
  profileProvider?: ProfileProvider
}

// ── 默认动作列表定义 ──────────────────────────────────────────────────────────

interface DefaultActionDef {
  id: string
  label: string
  flow?: string
  op?: string
  intent?: string
  feature?: string
}

function catalogActionDefs(): Record<string, DefaultActionDef[]> {
  return {
    [ActionListIds.composerPlus]: [
      { id: ComposerPlusActions.image, label: '相册', flow: FlowNames.messageSendImageFlow },
      { id: ComposerPlusActions.camera, label: '拍摄', flow: FlowNames.messageSendCaptureFlow },
      { id: ComposerPlusActions.video, label: '视频', flow: FlowNames.messageSendVideoFlow },
      { id: ComposerPlusActions.file, label: '文件', flow: FlowNames.messageSendFileFlow },
      { id: ComposerPlusActions.location, label: '位置', flow: FlowNames.messageSendLocationFlow },
      { id: ComposerPlusActions.card, label: '名片', flow: FlowNames.messageSendCardFlow },
      { id: ComposerPlusActions.quickReply, label: '快捷回复', feature: 'quickReply' },
      { id: ComposerPlusActions.callAudio, label: '语音通话', feature: 'call.audio' },
      { id: ComposerPlusActions.callVideo, label: '视频通话', feature: 'call.video' },
    ],
    [ActionListIds.messageLongPress]: [
      { id: MessageLongPressActions.copy, label: '复制' },
      { id: MessageLongPressActions.reply, label: '引用' },
      { id: MessageLongPressActions.recall, label: '撤回', flow: FlowNames.messageRecallFlow },
      { id: MessageLongPressActions.delete, label: '删除', op: Ops.messageDelete.name },
      { id: MessageLongPressActions.forward, label: '转发', feature: 'message.forward' },
      { id: MessageLongPressActions.multiSelect, label: '多选', feature: 'message.multiSelect' },
      { id: MessageLongPressActions.reaction, label: '表情回应', feature: 'message.reaction' },
      { id: MessageLongPressActions.translate, label: '翻译', feature: 'message.translate' },
      { id: MessageLongPressActions.voiceToText, label: '转文字', feature: 'message.voiceToText' },
      { id: MessageLongPressActions.pin, label: '置顶', feature: 'message.pin' },
      { id: MessageLongPressActions.edit, label: '编辑', feature: 'message.edit' },
      { id: MessageLongPressActions.report, label: '举报', feature: 'message.report' },
      { id: MessageLongPressActions.thread, label: '话题', feature: 'message.thread' },
    ],
    [ActionListIds.conversationLongPress]: [
      { id: ConversationLongPressActions.pin, label: '置顶', op: Ops.conversationSetPinned.name },
      { id: ConversationLongPressActions.mute, label: '免打扰', op: Ops.conversationSetMuted.name },
      { id: ConversationLongPressActions.markRead, label: '标为已读', op: Ops.conversationMarkRead.name },
      { id: ConversationLongPressActions.clearMessages, label: '清空聊天记录', op: Ops.conversationClearMessages.name },
      { id: ConversationLongPressActions.delete, label: '删除', flow: FlowNames.conversationDeleteFlow },
    ],
    [ActionListIds.conversationSwipe]: [
      { id: ConversationSwipeActions.pin, label: '置顶', op: Ops.conversationSetPinned.name },
      { id: ConversationSwipeActions.mute, label: '免打扰', op: Ops.conversationSetMuted.name },
      { id: ConversationSwipeActions.delete, label: '删除', flow: FlowNames.conversationDeleteFlow },
    ],
    [ActionListIds.chatHeaderActions]: [
      { id: ChatHeaderActionsActions.callAudio, label: '语音通话', feature: 'call.audio' },
      { id: ChatHeaderActionsActions.callVideo, label: '视频通话', feature: 'call.video' },
    ],
    [ActionListIds.userProfileActions]: [
      { id: UserProfileActionsActions.sendMessage, label: '发消息', intent: Intents.userProfileSendMessage.name },
      { id: UserProfileActionsActions.addContact, label: '加好友', intent: Intents.userProfileAddContact.name },
      { id: UserProfileActionsActions.removeContact, label: '删除好友', flow: FlowNames.contactRemoveFlow },
    ],
    [ActionListIds.groupDetailActions]: [
      { id: GroupDetailActionsActions.invite, label: '邀请成员', flow: FlowNames.groupInviteFlow },
      { id: GroupDetailActionsActions.kick, label: '移除成员', flow: FlowNames.groupKickFlow },
      { id: GroupDetailActionsActions.transfer, label: '转让群主', flow: FlowNames.groupTransferFlow },
      { id: GroupDetailActionsActions.thread, label: '话题', feature: 'message.thread' },
      { id: GroupDetailActionsActions.leave, label: '退出群聊', flow: FlowNames.groupLeaveFlow },
      { id: GroupDetailActionsActions.destroy, label: '解散群聊', flow: FlowNames.groupDestroyFlow },
    ],
    [ActionListIds.groupMemberActions]: [
      { id: GroupMemberActionsActions.sendMessage, label: '发消息', intent: Intents.userProfileSendMessage.name },
      { id: GroupMemberActionsActions.viewProfile, label: '查看资料', intent: Intents.groupMemberViewProfile.name },
      { id: GroupMemberActionsActions.setAdmin, label: '设为管理员', op: Ops.groupSetAdmin.name },
      { id: GroupMemberActionsActions.remove, label: '移出群聊', op: Ops.groupRemoveMembers.name },
    ],
  }
}

/** 旧版动作列表数据（与 catalog 一致），用常量引用确保改名能被编译期发现。 */
export const ACTION_LIST_DEFS: Readonly<Record<string, readonly DefaultActionDef[]>> = catalogActionDefs()

// ── 默认意图绑定 ──────────────────────────────────────────────────────────────

interface IntentDefault {
  intent: string
  kind: 'page' | 'menu' | 'flow' | 'handler'
  target: string
}

const DEFAULT_INTENT_BINDINGS: readonly IntentDefault[] = [
  { intent: Intents.conversationTap.name, kind: 'page', target: PageIds.chat },
  { intent: Intents.conversationLongPress.name, kind: 'menu', target: ActionListIds.conversationLongPress },
  { intent: Intents.contactTap.name, kind: 'page', target: PageIds.userProfile },
  { intent: Intents.contactRequestTap.name, kind: 'page', target: PageIds.userProfile },
  { intent: Intents.groupMemberTap.name, kind: 'page', target: PageIds.userProfile },
  { intent: Intents.groupMemberLongPress.name, kind: 'menu', target: ActionListIds.groupMemberActions },
  { intent: Intents.groupMemberViewProfile.name, kind: 'page', target: PageIds.userProfile },
  { intent: Intents.messageAvatarTap.name, kind: 'page', target: PageIds.userProfile },
  { intent: Intents.messageTap.name, kind: 'handler', target: 'message.tap' },
  { intent: Intents.messageLongPress.name, kind: 'menu', target: ActionListIds.messageLongPress },
  { intent: Intents.chatInfoTap.name, kind: 'handler', target: 'chat.infoTap' },
  { intent: Intents.userProfileAddContact.name, kind: 'flow', target: FlowNames.contactAddFlow },
  { intent: Intents.userProfileSendMessage.name, kind: 'page', target: PageIds.chat },
  { intent: Intents.groupDetailMembersTap.name, kind: 'page', target: PageIds.groupMemberList },
  { intent: Intents.composerPlusAction.name, kind: 'handler', target: 'composer.plusAction' },
  { intent: Intents.contactsAddTap.name, kind: 'handler', target: 'contacts.addTap' },
  { intent: Intents.contactListRequestsTap.name, kind: 'page', target: PageIds.contactRequestList },
  { intent: Intents.contactListGroupsTap.name, kind: 'page', target: PageIds.groupList },
  { intent: Intents.conversationsCreateGroupTap.name, kind: 'flow', target: FlowNames.groupCreateFlow },
  { intent: Intents.conversationsNewChatTap.name, kind: 'page', target: PageIds.newChat },
  { intent: Intents.newChatContactTap.name, kind: 'page', target: PageIds.chat },
  { intent: Intents.newChatCreateGroupTap.name, kind: 'flow', target: FlowNames.groupCreateFlow },
  // 二期新增意图默认绑定
  { intent: Intents.messageQuoteTap.name, kind: 'handler', target: 'message.quoteTap' },
  { intent: Intents.messageCombineTap.name, kind: 'page', target: PageIds.combineDetail },
  { intent: Intents.messageThreadTap.name, kind: 'page', target: PageIds.threadChat },
  { intent: Intents.chatPinnedBannerTap.name, kind: 'page', target: PageIds.pinnedMessages },
  { intent: Intents.groupDetailThreadsTap.name, kind: 'page', target: PageIds.threadList },
]

// ── createKit ─────────────────────────────────────────────────────────────────

let globalSessionCounter = 0

export function createKit(): Kit {
  // 操作
  const impls = new Map<string, AnyImpl>()
  const interceptors = new Map<string, AnyInterceptor[]>()
  const listeners = new Map<string, AnyListener[]>()
  const resultHooks = new Map<string, ResultHook[]>()
  const opOwners = new Map<string, string>()

  // 流程与步骤
  const flowMap = new Map<string, AnyFlow>()
  const flowOwners = new Map<string, string>()
  const stepMap = new Map<string, EmFlowStep<Record<string, unknown>>>()
  const sessions = new Map<string, EmFlowSession<Record<string, unknown>>>()
  const sessionInternals = new Map<string, FlowSessionInternal>()

  // 意图
  const intentHandlers = new Map<string, IntentHandler<unknown>>()

  // 页面 / 渲染器 / 动作 / 插槽
  const pageRegistry = new Map<string, unknown>()
  const pageOwners = new Map<string, string>()
  const rendererRegistry = new Map<string, unknown>()
  const rendererOwners = new Map<string, string>()
  const actionExtenders = new Map<string, Array<{ ownerId: string; replaces: string[]; fn: ActionTransformer }>>()
  const slotRegistry = new Map<string, SlotFn[]>()
  const beforeSendFns: BeforeSendFn[] = []
  const afterReceiveFns: AfterReceiveFn[] = []

  // 事件 / 生命周期 / 文案 / 主题
  const eventHandlers = new Map<string, Array<{ handler: EventHandler; ownerId: string }>>()
  const loginCallbacks: Array<{ fn: () => void; ownerId: string }> = []
  const logoutCallbacks: Array<{ fn: () => void; ownerId: string }> = []
  const i18nMessages = new Map<string, Record<string, string>>()
  const themeTokens: Record<string, string> = {}

  // 插件
  const loadedPlugins = new Set<string>()
  const installedPlugins = new Map<string, EmPlugin>()
  const pluginMetas = new Map<string, PluginMeta>()

  // 数据层与导航
  let adapter: NavAdapter | null = null
  let sdkClient: SdkClientLike | null = null
  let tokenProvider: ((userId: string) => Promise<string>) | undefined
  // 宿主注入的用户资料提供器
  let profileProvider: ProfileProvider | undefined
  let dataLayerAttached = false
  let dataLayerState: { detachSdkListeners: () => void; clearAll: () => void } | null = null
  let placeholderData: KitData | null = null

  // ── 工具 ────────────────────────────────────────────────────────────────────

  function currentPageContext(): PageContext {
    const page = adapter?.getCurrentPage?.()
    const topSessionId = [...sessionInternals.keys()].pop()
    return {
      page,
      sessionId: topSessionId,
      run: runPublic,
      runFlow: runFlowPublic,
      presentPage,
      emitIntent: <P>(intent: Intent<P>, payload: P) => emitIntent(intent.name, payload),
    }
  }

  function makeCtx(data: Record<string, unknown>, sessionId?: string): Ctx {
    const ctx: Ctx = {
      data,
      sessionId,
      page: adapter?.getCurrentPage?.(),
      run<I, O>(op: Op<I, O>, input: I): Promise<O> {
        return runOp(op.name, input as unknown, ctx as Ctx<Record<string, unknown>>) as Promise<O>
      },
      presentForResult<T>(descriptor: PageDescriptor): Promise<PageResult<T>> {
        return presentForResult<T>(descriptor)
      },
    }
    return ctx
  }

  // ── 插件冲突工具 ────────────────────────────────────────────────────────────

  function checkOwnership(
    kind: string,
    item: string,
    ownerId: string,
    replaces: string[],
    owners: Map<string, string>
  ): void {
    const previous = owners.get(item)
    if (!previous || previous === ownerId) {
      owners.set(item, ownerId)
      return
    }
    if (replaces.includes(previous) || previous === 'kit') {
      owners.set(item, ownerId)
      return
    }
    throw new EmKitError(
      'plugin.conflict',
      `emkit: plugin "${ownerId}" conflicts with "${previous}": both claim ${kind} "${item}". ` +
        `Declare replaces: ["${previous}"] on "${ownerId}" to allow this.`
    )
  }

  // ── 操作注册与执行 ──────────────────────────────────────────────────────────

  function registerOp(name: string, impl: AnyImpl, ownerId: string, replaces: string[] = []): void {
    checkOwnership('op', name, ownerId, replaces, opOwners)
    impls.set(name, impl)
  }

  function registerOpUnchecked(name: string, impl: AnyImpl, ownerId = 'builtin'): void {
    if (!opOwners.has(name)) opOwners.set(name, ownerId)
    impls.set(name, impl)
  }

  async function runOp(name: string, input: unknown, ctx: Ctx): Promise<unknown> {
    emit(EventNames.opStarted, { op: name, input })
    const baseImpl = impls.get(name)
    if (!baseImpl) {
      const err = new EmKitError('op.notRegistered', `emkit: no implementation registered for op "${name}"`)
      emit(EventNames.opFinished, { op: name, errorCode: err.code })
      throw err
    }
    const chain = interceptors.get(name) ?? []
    let lastInput: unknown = input
    let fn: (inp: unknown) => Promise<unknown> = (inp) => {
      lastInput = inp
      try {
        return Promise.resolve(baseImpl(inp, ctx))
      } catch (e) {
        return Promise.reject(e)
      }
    }
    for (const ic of chain) {
      const prev = fn
      fn = async (inp: unknown) => {
        const out = await ic(inp, prev, ctx)
        return out
      }
    }
    try {
      const output = await fn(input)
      // 输出写回数据层（无论默认实现、拦截修改还是宿主 override）
      for (const hook of resultHooks.get(name) ?? []) {
        try {
          await hook.fn(lastInput, output, ctx)
        } catch {
          // 写回失败不影响操作结果
        }
      }
      for (const l of listeners.get(name) ?? []) {
        try {
          l(lastInput, output, ctx)
        } catch {
          // 监听器异常不影响操作
        }
      }
      emit(EventNames.opFinished, { op: name, output })
      return output
    } catch (e) {
      emit(EventNames.opFinished, { op: name, errorCode: errorCodeOf(e), error: e })
      throw e
    }
  }

  function registerOpPublic<I, O>(op: Op<I, O>, impl: OpImpl<I, O>): void {
    registerOp(op.name, impl as AnyImpl, 'host')
  }

  function runPublic<I, O>(op: Op<I, O>, input: I): Promise<O> {
    const ctx = makeCtx({})
    return runOp(op.name, input, ctx) as Promise<O>
  }

  function interceptPublic<I, O>(op: Op<I, O>, fn: OpInterceptor<I, O>): void {
    const list = interceptors.get(op.name) ?? []
    list.push(fn as AnyInterceptor)
    interceptors.set(op.name, list)
  }

  function overridePublic<I, O>(op: Op<I, O>, impl: OpImpl<I, O>): void {
    registerOp(op.name, impl as AnyImpl, 'host')
  }

  function onPublic<I, O>(op: Op<I, O>, listener: OpListener<I, O>): void {
    const list = listeners.get(op.name) ?? []
    list.push(listener as AnyListener)
    listeners.set(op.name, list)
  }

  // ── 事件 ────────────────────────────────────────────────────────────────────

  function emit(type: string, payload?: unknown, extra?: Record<string, unknown>): void {
    const list = eventHandlers.get(type)
    if (!list || list.length === 0) return
    const merged =
      payload && typeof payload === 'object' && !Array.isArray(payload)
        ? { ...(payload as Record<string, unknown>), ...(extra ?? {}) }
        : payload ?? extra
    const ctx = currentPageContext()
    for (const entry of list.slice()) {
      try {
        entry.handler(merged, ctx)
      } catch {
        // 事件监听异常不影响发送方
      }
    }
  }

  function onEvent(type: string, handler: EventHandler, ownerId = 'host'): () => void {
    const list = eventHandlers.get(type) ?? []
    const entry = { handler, ownerId }
    list.push(entry)
    eventHandlers.set(type, list)
    return () => {
      const cur = eventHandlers.get(type)
      if (!cur) return
      const i = cur.indexOf(entry)
      if (i !== -1) cur.splice(i, 1)
    }
  }

  // ── 流程 ────────────────────────────────────────────────────────────────────

  function registerFlowImpl(name: string, ownerId: string, replaces: string[] = []): void {
    registerOp(
      name,
      async (input: unknown) => {
        const initial: Record<string, unknown> =
          input && typeof input === 'object' ? { ...(input as Record<string, unknown>) } : {}
        const outcome = await runFlowInternal(name, initial)
        if (outcome.kind === 'completed') return flowOutput(name, outcome.output)
        if (outcome.kind === 'cancelled') return undefined
        throw new EmKitError(outcome.errorCode, outcome.errorMessage)
      },
      ownerId,
      replaces
    )
  }

  function registerFlowInternal(flow: EmFlow<object>, ownerId: string, replaces: string[] = []): void {
    const f = flow as unknown as AnyFlow
    const previousFlowOwner = flowOwners.get(f.name)
    if (previousFlowOwner && previousFlowOwner !== ownerId && previousFlowOwner !== 'kit' && !replaces.includes(previousFlowOwner)) {
      throw new EmKitError(
        'plugin.conflict',
        `emkit: plugin "${ownerId}" conflicts with "${previousFlowOwner}": both register flow "${f.name}". ` +
          `Declare replaces: ["${previousFlowOwner}"] on "${ownerId}" to allow this.`
      )
    }
    flowOwners.set(f.name, ownerId)
    flowMap.set(f.name, f)
    registerFlowImpl(f.name, ownerId, replaces)
  }

  function getFlowOrThrow(flowName: string): AnyFlow {
    const flow = flowMap.get(flowName)
    if (!flow) throw new EmKitError('flow.notFound', `emkit: flow "${flowName}" is not registered`)
    return flow
  }

  function mutateFlow(
    flowName: string,
    mutate: (flow: AnyFlow, index: number) => void,
    stepId: string
  ): void {
    const flow = getFlowOrThrow(flowName)
    const index = flow.steps.findIndex((s) => s.id === stepId)
    if (index === -1) {
      throw new EmKitError(
        'flow.stepNotFound',
        `emkit: step "${stepId}" not found in flow "${flowName}"`
      )
    }
    mutate(flow, index)
  }

  async function runFlowInternal(
    flowName: string,
    initialData: Record<string, unknown>
  ): Promise<FlowOutcome> {
    const flow = flowMap.get(flowName)
    const sessionId = `session-${++globalSessionCounter}`
    if (!flow) {
      const error = new EmKitError('flow.notFound', `emkit: flow "${flowName}" is not registered`)
      emit(EventNames.flowFailed, {
        flow: flowName,
        sessionId,
        errorCode: error.code,
        errorMessage: error.message,
        error,
      })
      return { kind: 'failed', flow: flowName, sessionId, errorCode: error.code, errorMessage: error.message }
    }

    const data: Record<string, unknown> = { ...flowInitialDefaults(flowName), ...initialData }
    const session: EmFlowSession<Record<string, unknown>> = {
      sessionId,
      flowName,
      stepIndex: 0,
      data,
    }
    sessions.set(sessionId, session)
    const internal: FlowSessionInternal = { session, flow }
    sessionInternals.set(sessionId, internal)

    const finish = (
      outcome: FlowOutcome,
      opts: { nav?: PageDescriptor; error?: unknown } = {}
    ): FlowOutcome => {
      sessions.delete(sessionId)
      sessionInternals.delete(sessionId)
      adapter?.popToBase()
      if (opts.nav && adapter) {
        // 流程结束后跳转到目的地页面（不等待该页面关闭）
        void adapter.push(opts.nav).catch(() => {})
      }
      if (outcome.kind === 'completed') {
        emit(EventNames.flowCompleted, {
          flow: flowName,
          sessionId,
          output: outcome.output,
        })
      } else if (outcome.kind === 'cancelled') {
        emit(EventNames.flowCancelled, { flow: flowName, sessionId })
      } else {
        emit(EventNames.flowFailed, {
          flow: flowName,
          sessionId,
          errorCode: outcome.errorCode,
          errorMessage: outcome.errorMessage,
          error: opts.error,
        })
      }
      return outcome
    }

    try {
      while (session.stepIndex >= 0 && session.stepIndex < flow.steps.length) {
        const step = flow.steps[session.stepIndex]
        const ctx = makeCtx(data, sessionId)
        let result: StepResult<Record<string, unknown>>
        try {
          result = await step.run(ctx as Ctx<Record<string, unknown>>)
        } catch (e) {
          if (e instanceof EmCancelError) {
            result = { kind: 'cancel' }
          } else {
            throw e
          }
        }
        if (result.kind === 'cancel') {
          return finish({ kind: 'cancelled', flow: flowName, sessionId })
        }
        if (result.kind === 'back') {
          if (session.stepIndex === 0) {
            return finish({ kind: 'cancelled', flow: flowName, sessionId })
          }
          session.stepIndex--
          continue
        }
        const value: Record<string, unknown> = { ...(result.value ?? {}) }
        const nav = value[NAV_AFTER_COMPLETE]
        if (nav && typeof nav === 'object') {
          delete value[NAV_AFTER_COMPLETE]
          internal.navAfterComplete = nav as PageDescriptor
        }
        Object.assign(session.data, value)
        session.stepIndex++
      }
      const output: Record<string, unknown> = { ...session.data }
      delete output[NAV_AFTER_COMPLETE]
      return finish({ kind: 'completed', flow: flowName, sessionId, output }, { nav: internal.navAfterComplete })
    } catch (e) {
      if (e instanceof EmCancelError) {
        return finish({ kind: 'cancelled', flow: flowName, sessionId })
      }
      return finish(
        {
          kind: 'failed',
          flow: flowName,
          sessionId,
          errorCode: errorCodeOf(e),
          errorMessage: errorMessageOf(e),
        },
        { error: e }
      )
    }
  }

  function runFlowPublic(flowName: string, initialData: Record<string, unknown> = {}): Promise<FlowOutcome> {
    return runFlowInternal(flowName, initialData)
  }

  // ── 导航 ────────────────────────────────────────────────────────────────────

  function presentForResult<T>(descriptor: PageDescriptor): Promise<PageResult<T>> {
    if (!adapter) {
      return Promise.reject(new EmKitError('nav.noAdapter', 'emkit: no NavAdapter set — call kit.setAdapter() first'))
    }
    return adapter.push<T>(descriptor)
  }

  function presentPage(descriptor: PageDescriptor): void {
    if (!adapter) return
    void adapter.push(descriptor).catch(() => {})
  }

  // ── 动作列表 ────────────────────────────────────────────────────────────────

  function buildDefaultActions(listId: string, payload: unknown): EmAction[] {
    const defs = ACTION_LIST_DEFS[listId] ?? []
    const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
    return defs.map((def) => {
      const action: EmAction = {
        id: def.id,
        label: def.label,
        perform: async () => {
          await performDefaultAction(listId, def, p)
        },
      }
      return action
    })
  }

  function performDefaultAction(
    listId: string,
    def: DefaultActionDef,
    payload: Record<string, unknown>
  ): unknown {
    if (def.feature) {
      emit(EventNames.featureUnavailable, { feature: def.feature })
      return undefined
    }
    if (def.flow) {
      return runFlowInternal(def.flow, { ...payload })
    }
    if (def.op) {
      return runOp(def.op, actionOpInput(def.op, listId, payload), makeCtx({}))
    }
    if (def.intent) {
      return emitIntent(def.intent, payload)
    }
    // kit 内置处理（copy / reply）
    if (def.id === MessageLongPressActions.copy) {
      emit(EventNames.featureCustom, { actionId: `${listId}.${def.id}`, payload })
      return undefined
    }
    emit(EventNames.featureCustom, { actionId: `${listId}.${def.id}`, payload })
    return undefined
  }

  function actionOpInput(opName: string, listId: string, payload: Record<string, unknown>): Record<string, unknown> {
    if (listId === ActionListIds.conversationLongPress || listId === ActionListIds.conversationSwipe) {
      const conversationId = String(payload.conversationId ?? '')
      const type = payload.type
      switch (opName) {
        case Ops.conversationSetPinned.name:
          return { conversationId, type, pinned: !payload.isPinned }
        case Ops.conversationSetMuted.name:
          return { conversationId, type, muted: !payload.isMuted }
        case Ops.conversationMarkRead.name:
        case Ops.conversationClearMessages.name:
          return { conversationId, type }
        default:
          return payload
      }
    }
    if (listId === ActionListIds.messageLongPress) {
      if (opName === Ops.messageDelete.name) return { messageId: String(payload.messageId ?? '') }
      return payload
    }
    if (listId === ActionListIds.groupMemberActions) {
      const groupId = String(payload.groupId ?? '')
      const userId = String(payload.userId ?? '')
      switch (opName) {
        case Ops.groupSetAdmin.name:
          return { groupId, userId, admin: payload.admin !== true }
        case Ops.groupRemoveMembers.name:
          return { groupId, userIds: [userId] }
        default:
          return payload
      }
    }
    return payload
  }

  function getActions(listId: string, payload?: unknown): EmAction[] {
    const ctx: PageContext = currentPageContext()
    let current = buildDefaultActions(listId, payload)
    // 默认占位动作归属记为 kit，允许内置插件或第三方插件首次接管而不误报冲突
    const owners = new Map<string, string>()
    for (const a of current) owners.set(a.id, 'kit')
    const claimed = new Map<string, string>()
    for (const a of current) claimed.set(a.id, 'kit')

    for (const ext of actionExtenders.get(listId) ?? []) {
      const previous = current
      const previousMap = new Map<string, { action: EmAction; owner: string }>()
      for (const a of previous) {
        previousMap.set(a.id, { action: a, owner: owners.get(a.id) ?? 'kit' })
      }
      const next = ext.fn(previous, ctx, payload)
      const nextOwners = new Map<string, string>()
      for (const action of next) {
        const before = previousMap.get(action.id)
        if (before && before.action === action) {
          nextOwners.set(action.id, before.owner)
          continue
        }
        // 新增或替换了动作（宿主配置优先级最高，kit 默认占位允许插件接管，不触发冲突报错）
        const ownerBefore = before?.owner ?? claimed.get(action.id)
        if (
          ext.ownerId !== 'host' &&
          ownerBefore &&
          ownerBefore !== 'kit' &&
          ownerBefore !== ext.ownerId &&
          !ext.replaces.includes(ownerBefore)
        ) {
          throw new EmKitError(
            'plugin.conflict',
            `emkit: plugin "${ext.ownerId}" conflicts with "${ownerBefore}": both claim action "${action.id}" in "${listId}". ` +
              `Declare replaces: ["${ownerBefore}"] on "${ext.ownerId}" to allow this.`
          )
        }
        nextOwners.set(action.id, ext.ownerId)
        claimed.set(action.id, ext.ownerId)
      }
      owners.clear()
      for (const [k, v] of nextOwners) owners.set(k, v)
      current = next
    }
    return current
  }

  function presentActions(listId: string, payload?: unknown): EmAction[] {
    const actions = getActions(listId, payload)
    const ctx = currentPageContext()
    adapter?.presentActions?.(actions, ctx, payload)
    return actions
  }

  // ── 消息管道 ────────────────────────────────────────────────────────────────

  async function runMessagesBeforeSend(message: Message): Promise<Message | null> {
    let current: Message | null = message
    for (const fn of beforeSendFns) {
      if (current === null) return null
      // 同步中间件直接解包，避免引入不必要的 microtask 延迟
      const res = fn(current)
      current = res && typeof (res as Promise<unknown>).then === 'function' ? await res : (res as Message | null)
    }
    return current
  }

  async function runMessagesAfterReceive(message: Message): Promise<Message | null> {
    let current: Message | null = message
    for (const fn of afterReceiveFns) {
      if (current === null) return null
      const res = fn(current)
      current = res && typeof (res as Promise<unknown>).then === 'function' ? await res : (res as Message | null)
    }
    return current
  }

  // ── 意图绑定 ────────────────────────────────────────────────────────────────

  function bindIntent(name: string, handler: IntentHandler<unknown>): void {
    intentHandlers.set(name, handler)
  }

  async function emitIntent(name: string, payload: unknown): Promise<unknown> {
    const handler = intentHandlers.get(name)
    if (!handler) return undefined
    return await handler(payload, currentPageContext())
  }

  function installDefaultIntents(): void {
    for (const binding of DEFAULT_INTENT_BINDINGS) {
      const p = (payload: unknown) => (payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {})
      if (binding.kind === 'page') {
        bindIntent(binding.intent, (payload) => {
          const data = p(payload)
          const props: Record<string, unknown> = { ...data }
          if (binding.target === PageIds.chat) {
            // 单聊：conversationId = 对端 userId，type = single
            if (data.conversationId === undefined && data.userId !== undefined) {
              props.conversationId = data.userId
              props.type = 'single'
            }
          }
          presentPage({ type: binding.target, props })
          return undefined
        })
      } else if (binding.kind === 'menu') {
        bindIntent(binding.intent, (payload) => presentActions(binding.target, payload))
      } else if (binding.kind === 'flow') {
        bindIntent(binding.intent, (payload) => runFlowInternal(binding.target, { ...p(payload) }))
      } else {
        bindIntent(binding.intent, (payload) => runDefaultHandler(binding.target, payload))
      }
    }
  }

  function runDefaultHandler(target: string, payload: unknown): unknown {
    const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
    switch (target) {
      case 'message.tap': {
        const messageId = String(data.messageId ?? '')
        const msg = kit.getMessageSnapshot(messageId)
        if (!msg) {
          emit(EventNames.featureCustom, { actionId: 'message.tap', payload: data })
          return undefined
        }
        if (msg.type === 'location' && msg.location) {
          return runOp(Ops.locationView.name, { location: msg.location, messageId: msg.messageId }, makeCtx({}))
        }
        if (msg.type === 'userCard' && msg.card) {
          presentPage({ type: PageIds.userProfile, props: { userId: msg.card.userId } })
          return undefined
        }
        // 合并转发消息点击时默认触发 message.combineTap 意图打开聊天记录详情页
        if (msg.type === 'combine') {
          return emitIntent(Intents.messageCombineTap.name, { messageId: msg.messageId })
        }
        emit(EventNames.featureCustom, { actionId: 'message.tap', payload: { ...data, message: msg } })
        return undefined
      }
      case 'message.quoteTap': {
        // 默认发出引用跳转自定义事件，ChatPage 监听后平滑滚动并高亮对应原消息
        emit(EventNames.featureCustom, { actionId: 'message.quoteTap', payload: data })
        return undefined
      }
      case 'chat.infoTap': {
        const conversationId = String(data.conversationId ?? '')
        const type = data.type
        if (type === 'group') {
          presentPage({ type: PageIds.groupDetail, props: { groupId: conversationId } })
        } else {
          presentPage({ type: PageIds.userProfile, props: { userId: conversationId } })
        }
        return undefined
      }
      case 'composer.plusAction': {
        const actionId = String(data.actionId ?? '')
        const actions = getActions(ActionListIds.composerPlus, data)
        const action = actions.find((a) => a.id === actionId)
        if (!action) return undefined
        return action.perform()
      }
      case 'contacts.addTap': {
        // 默认打开搜索/发起页（addFriend 模式），宿主可用 intents.bind(Intents.contactsAddTap, ...) 替换
        presentPage({ type: PageIds.newChat, props: { mode: 'addFriend' } })
        return undefined
      }
      default:
        return undefined
    }
  }

  // ── 插件加载 ────────────────────────────────────────────────────────────────

  function makePluginApi(plugin: EmPlugin): EmkitApi {
    const pluginId = plugin.id
    const replaces = plugin.replaces ? [...plugin.replaces] : []
    const api: EmkitApi = {
      ops: {
        register<I, O>(op: Op<I, O>, impl: OpImpl<I, O>) {
          registerOp(op.name, impl as AnyImpl, pluginId, replaces)
        },
        intercept<I, O>(op: Op<I, O>, fn: OpInterceptor<I, O>) {
          interceptPublic(op, fn)
        },
        override<I, O>(op: Op<I, O>, impl: OpImpl<I, O>) {
          registerOp(op.name, impl as AnyImpl, pluginId, replaces)
        },
        on<I, O>(op: Op<I, O>, listener: OpListener<I, O>) {
          onPublic(op, listener)
        },
      },
      flows: {
        register<D extends object>(flow: EmFlow<D>) {
          registerFlowInternal(flow, pluginId, replaces)
        },
        get(name: string) {
          return flowMap.get(name) as unknown as EmFlow<Record<string, unknown>> | undefined
        },
        insertBefore<D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>) {
          mutateFlow(flowName, (flow) => flow.insertBefore(stepId, step as EmFlowStep<Record<string, unknown>>), stepId)
        },
        insertAfter<D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>) {
          mutateFlow(flowName, (flow) => flow.insertAfter(stepId, step as EmFlowStep<Record<string, unknown>>), stepId)
        },
        replace<D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>) {
          mutateFlow(flowName, (flow) => flow.replace(stepId, step as EmFlowStep<Record<string, unknown>>), stepId)
        },
        remove(flowName: string, stepId: string) {
          mutateFlow(flowName, (flow) => flow.remove(stepId), stepId)
        },
      },
      steps: {
        register<D extends object>(id: string, step: EmFlowStep<D>) {
          stepMap.set(id, step as EmFlowStep<Record<string, unknown>>)
        },
      },
      pages: {
        register(id: string, component: unknown) {
          checkOwnership('page', id, pluginId, replaces, pageOwners)
          pageRegistry.set(id, component)
        },
      },
      intents: {
        bind<P>(intent: Intent<P>, handler: IntentHandler<P>) {
          bindIntent(intent.name, handler as IntentHandler<unknown>)
        },
      },
      messages: {
        registerRenderer(type: string, renderer: unknown) {
          checkOwnership('renderer', type, pluginId, replaces, rendererOwners)
          rendererRegistry.set(type, renderer)
        },
        beforeSend(fn: BeforeSendFn) {
          beforeSendFns.push(fn)
        },
        afterReceive(fn: AfterReceiveFn) {
          afterReceiveFns.push(fn)
        },
      },
      actions: {
        extend(listId: string, fn: ActionTransformer) {
          const list = actionExtenders.get(listId) ?? []
          list.push({ ownerId: pluginId, replaces, fn })
          actionExtenders.set(listId, list)
        },
      },
      slots: {
        register(slotId: string, fn: SlotFn) {
          const list = slotRegistry.get(slotId) ?? []
          list.push(fn)
          slotRegistry.set(slotId, list)
        },
      },
      events: {
        on(type: string, handler: EventHandler) {
          return onEvent(type, handler, pluginId)
        },
        emit(type: string, payload?: unknown, extra?: Record<string, unknown>) {
          emit(type, payload, extra)
        },
      },
      lifecycle: {
        onLogin(fn: () => void) {
          loginCallbacks.push({ fn, ownerId: pluginId })
        },
        onLogout(fn: () => void) {
          logoutCallbacks.push({ fn, ownerId: pluginId })
        },
      },
      i18n: {
        register(locale: string, messages: Record<string, string>) {
          i18nMessages.set(locale, { ...(i18nMessages.get(locale) ?? {}), ...messages })
        },
      },
      theme: {
        register(tokens: Record<string, string>) {
          Object.assign(themeTokens, tokens)
        },
      },
    }
    return api
  }

  function installPlugin(plugin: EmPlugin): void {
    if (installedPlugins.has(plugin.id)) {
      throw new EmKitError('plugin.duplicate', `emkit: plugin "${plugin.id}" is already loaded`)
    }
    if (plugin.requires?.kit && !satisfiesRange(KIT_VERSION, plugin.requires.kit)) {
      throw new EmKitError(
        'plugin.kitVersion',
        `emkit: plugin "${plugin.id}" requires kit "${plugin.requires.kit}" but current version is "${KIT_VERSION}"`
      )
    }
    for (const dep of plugin.requires?.plugins ?? []) {
      if (!loadedPlugins.has(dep)) {
        throw new EmKitError(
          'plugin.missingDependency',
          `emkit: plugin "${plugin.id}" requires plugin "${dep}" which is not loaded`
        )
      }
    }
    pluginMetas.set(plugin.id, { plugin, replaces: plugin.replaces ? [...plugin.replaces] : [] })
    plugin.install(makePluginApi(plugin))
    installedPlugins.set(plugin.id, plugin)
    loadedPlugins.add(plugin.id)
  }

  function validateFlows(): void {
    // 目录里声明的每个内置流程都必须存在，且步骤 id / 类型与目录一致
    const flowNameLookup = FlowNames as unknown as Record<string, string>
    for (const [flowKey, specs] of Object.entries(FlowStepSpecs as unknown as Record<string, ReadonlyArray<FlowStepSpec>>)) {
      const flowName = flowNameLookup[flowKey] ?? flowKey
      const flow = flowMap.get(flowName)
      if (!flow) {
        throw new EmKitError('flow.missing', `emkit: builtin flow "${flowName}" is not registered`)
      }
      for (const spec of specs) {
        const step = flow.steps.find((s) => s.id === spec.id)
        if (!step) {
          throw new EmKitError(
            'flow.stepMissing',
            `emkit: flow "${flowName}" is missing step "${spec.id}" required by the catalog`
          )
        }
      }
    }
    for (const [flowName, flow] of flowMap) {
      for (const step of flow.steps) {
        for (const opName of step.calledOps ?? []) {
          if (!impls.has(opName)) {
            throw new EmKitError(
              'flow.opMissing',
              `emkit: flow "${flowName}" step "${step.id}" calls op "${opName}" which is not registered`
            )
          }
        }
      }
    }
  }

  // ── 数据层占位实现（未接入 SDK 时的空快照） ─────────────────────────────────

  function createPlaceholderData(): KitData {
    const empty = <T>(): readonly T[] => Object.freeze([])
    return {
      async login() {
        throw new EmKitError('sdk.unavailable', 'emkit: SDK 未接入，请先调用 kit.setup(client)')
      },
      async logout() {
        throw new EmKitError('sdk.unavailable', 'emkit: SDK 未接入，请先调用 kit.setup(client)')
      },
      getCurrentUserId: () => null,
      subscribeConversations(listener) {
        listener(empty())
        return () => {}
      },
      getConversationsSnapshot: () => empty(),
      subscribeMessages(_type, _id, listener) {
        listener(empty())
        return () => {}
      },
      getMessagesSnapshot: () => empty(),
      getMessageSnapshot: () => undefined,
      // 未接入数据层时上传进度固定回调 undefined
      subscribeMessageUploadProgress(_messageId, listener) {
        listener(undefined)
        return () => {}
      },
      getMessageUploadProgress: () => undefined,
      openConversation() {},
      closeConversation() {},
      subscribeUser(_userId, listener) {
        listener(undefined)
        return () => {}
      },
      getUserSnapshot: () => undefined,
      // 未接入数据层时返回空用户 Map 快照
      subscribeUsers(listener) {
        listener(new Map())
        return () => {}
      },
      getUsersSnapshot: () => new Map(),
      upsertUsers() {},
      async fetchUserProfiles() {
        return []
      },
      subscribeGroup(_id, listener) {
        listener(undefined)
        return () => {}
      },
      getGroupSnapshot: () => undefined,
      subscribeGroupMembers(_id, listener) {
        listener(empty())
        return () => {}
      },
      getGroupMembersSnapshot: () => empty(),
      subscribeContacts(listener) {
        listener(empty())
        return () => {}
      },
      getContactsSnapshot: () => empty(),
      subscribeContactRequests(listener) {
        listener(empty())
        return () => {}
      },
      getContactRequestsSnapshot: () => empty(),
      subscribeGroups(listener) {
        listener(empty())
        return () => {}
      },
      getGroupsSnapshot: () => empty(),
      // 二期数据层占位方法：未接入 SDK 时返回空快照
      getPinnedMessages: () => empty(),
      subscribePinnedMessages(_conversationId, listener) {
        listener(empty())
        return () => {}
      },
      setPinnedMessages() {},
      updateMessageReactions() {},
      applyMessageEdited() {},
      setMessageTranslation() {},
      getThreads: () => empty(),
      subscribeThreads(_groupId, listener) {
        listener(empty())
        return () => {}
      },
      upsertThread() {},
      updateMessageThreadInfo() {},
    }
  }

  // ── kit 对象 ────────────────────────────────────────────────────────────────

  const kit: Kit = {
    version: KIT_VERSION,
    get sessions() {
      return sessions
    },
    get loadedPlugins() {
      return loadedPlugins
    },
    get plugins(): ReadonlyMap<string, EmPlugin> {
      return installedPlugins
    },

    // 操作
    register: registerOpPublic,
    run: runPublic,
    intercept: interceptPublic,
    override: overridePublic,
    on: onPublic,
    ops: {
      has: (name: string) => impls.has(name),
      names: () => [...impls.keys()],
    },

    // 意图
    intents: {
      bind: <P>(intent: Intent<P>, handler: IntentHandler<P>) => bindIntent(intent.name, handler as IntentHandler<unknown>),
      emit: <P>(intent: Intent<P>, payload: P) => emitIntent(intent.name, payload),
    },
    intentBind: <P>(intent: Intent<P>, handler: IntentHandler<P>) => bindIntent(intent.name, handler as IntentHandler<unknown>),
    intentEmit: <P>(intent: Intent<P>, payload: P) => emitIntent(intent.name, payload),

    // 流程
    flows: {
      register: <D extends object>(flow: EmFlow<D>) => registerFlowInternal(flow, 'host'),
      get: (name: string) => flowMap.get(name),
      has: (name: string) => flowMap.has(name),
      names: () => [...flowMap.keys()],
      insertBefore: <D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>) =>
        mutateFlow(flowName, (flow) => flow.insertBefore(stepId, step as EmFlowStep<Record<string, unknown>>), stepId),
      insertAfter: <D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>) =>
        mutateFlow(flowName, (flow) => flow.insertAfter(stepId, step as EmFlowStep<Record<string, unknown>>), stepId),
      replace: <D extends object>(flowName: string, stepId: string, step: EmFlowStep<D>) =>
        mutateFlow(flowName, (flow) => flow.replace(stepId, step as EmFlowStep<Record<string, unknown>>), stepId),
      remove: (flowName: string, stepId: string) => mutateFlow(flowName, (flow) => flow.remove(stepId), stepId),
    },
    registerFlow: <D extends object>(flow: EmFlow<D>) => registerFlowInternal(flow, 'host'),
    steps: {
      register: <D extends object>(id: string, step: EmFlowStep<D>) =>
        stepMap.set(id, step as EmFlowStep<Record<string, unknown>>),
      get: (id: string) => stepMap.get(id),
    },
    runFlow: runFlowPublic,

    // 页面 / 渲染器 / 动作 / 插槽 / 事件 / 生命周期 / 文案 / 主题
    pages: {
      register(id: string, component: unknown) {
        pageOwners.set(id, 'host')
        pageRegistry.set(id, component)
      },
      resolve: (id: string) => pageRegistry.get(id),
      ids: () => [...pageRegistry.keys()],
    },
    messages: {
      registerRenderer(type: string, renderer: unknown) {
        rendererOwners.set(type, 'host')
        rendererRegistry.set(type, renderer)
      },
      getRenderer: (type: string) => rendererRegistry.get(type),
      beforeSend(fn: BeforeSendFn) {
        beforeSendFns.push(fn)
      },
      afterReceive(fn: AfterReceiveFn) {
        afterReceiveFns.push(fn)
      },
    },
    actions: {
      extend(listId: string, fn: ActionTransformer) {
        const list = actionExtenders.get(listId) ?? []
        list.push({ ownerId: 'host', replaces: [], fn })
        actionExtenders.set(listId, list)
      },
      get: getActions,
      ids: () => Object.keys(ACTION_LIST_DEFS),
    },
    getActions,
    slots: {
      register(slotId: string, fn: SlotFn) {
        const list = slotRegistry.get(slotId) ?? []
        list.push(fn)
        slotRegistry.set(slotId, list)
      },
      get: (slotId: string) => slotRegistry.get(slotId) ?? [],
    },
    events: {
      on: (type: string, handler: EventHandler) => onEvent(type, handler, 'host'),
      emit,
    },
    lifecycle: {
      onLogin(fn: () => void) {
        loginCallbacks.push({ fn, ownerId: 'host' })
      },
      onLogout(fn: () => void) {
        logoutCallbacks.push({ fn, ownerId: 'host' })
      },
    },
    i18n: {
      register(locale: string, messages: Record<string, string>) {
        i18nMessages.set(locale, { ...(i18nMessages.get(locale) ?? {}), ...messages })
      },
      get: (locale: string) => ({ ...(i18nMessages.get(locale) ?? {}) }),
    },
    theme: {
      register(tokens: Record<string, string>) {
        Object.assign(themeTokens, tokens)
      },
      get: () => ({ ...themeTokens }),
    },

    // 导航
    setAdapter(next: NavAdapter | null) {
      adapter = next
    },
    getAdapter: () => adapter,
    back() {
      adapter?.back?.()
    },
    presentForResult,
    presentPage,
    presentActions,
    currentPage: () => adapter?.getCurrentPage?.(),

    // 内部接口（数据层使用）
    onResult(opName: string, fn: (input: unknown, output: unknown, ctx: Ctx) => void | Promise<void>) {
      const list = resultHooks.get(opName) ?? []
      list.push({ fn })
      resultHooks.set(opName, list)
    },
    getClient: () => sdkClient,
    getTokenProvider: () => tokenProvider,
    getProfileProvider: () => profileProvider,
    registerBuiltin<I, O>(op: Op<I, O>, impl: OpImpl<I, O>) {
      registerOp(op.name, impl as AnyImpl, 'kit')
    },
    runMessagesBeforeSend,
    runMessagesAfterReceive,
    currentPageContext,
    makeCtx,

    // KitData：登录 / 登出走操作，订阅等由数据层挂载后覆盖
    ...createPlaceholderData(),

    // 初始化
    setup(client: SdkClientLike | null, options: SetupOptions = {}) {
      if (!dataLayerAttached) {
        sdkClient = client
        tokenProvider = options.tokenProvider
        profileProvider = options.profileProvider
        // 先加载内置插件，再加载宿主传入的插件，最后才是宿主自己的配置
        for (const builtin of getBuiltinPlugins()) {
          installPlugin(builtin)
        }
        dataLayerState = setupDataLayer(kit, client, {
          tokenProvider: options.tokenProvider,
          profileProvider: options.profileProvider,
        })
        dataLayerAttached = true
      } else if (client && client !== sdkClient) {
        dataLayerState?.detachSdkListeners()
        dataLayerState?.clearAll()
        sdkClient = client
        tokenProvider = options.tokenProvider
        profileProvider = options.profileProvider
        dataLayerState = setupDataLayer(kit, client, {
          tokenProvider: options.tokenProvider,
          profileProvider: options.profileProvider,
        })
      }
      for (const plugin of options.plugins ?? []) {
        installPlugin(plugin)
      }
      validateFlows()
      return kit
    },

    reset() {
      dataLayerState?.detachSdkListeners()
      dataLayerState?.clearAll()
      dataLayerState = null
      dataLayerAttached = false
      sdkClient = null
      tokenProvider = undefined
      profileProvider = undefined
      impls.clear()
      interceptors.clear()
      listeners.clear()
      resultHooks.clear()
      opOwners.clear()
      flowMap.clear()
      flowOwners.clear()
      stepMap.clear()
      sessions.clear()
      sessionInternals.clear()
      intentHandlers.clear()
      pageRegistry.clear()
      pageOwners.clear()
      rendererRegistry.clear()
      rendererOwners.clear()
      actionExtenders.clear()
      slotRegistry.clear()
      beforeSendFns.length = 0
      afterReceiveFns.length = 0
      eventHandlers.clear()
      loginCallbacks.length = 0
      logoutCallbacks.length = 0
      i18nMessages.clear()
      for (const k of Object.keys(themeTokens)) delete themeTokens[k]
      loadedPlugins.clear()
      installedPlugins.clear()
      pluginMetas.clear()
      adapter = null
      initDefaults()
    },
  } as unknown as Kit

  // 登录 / 登出：login 走 auth.login 操作并触发生命周期回调；logout 无论操作成败都清理回调
  function wireDataMethods(): void {
    kit.login = async (userId: string) => {
      await runOp(Ops.authLogin.name, { userId }, makeCtx({}))
      for (const cb of loginCallbacks.slice()) {
        try {
          cb.fn()
        } catch {
          // ignore
        }
      }
      for (const meta of pluginMetas.values()) {
        try {
          meta.plugin.onLogin?.()
        } catch {
          // ignore
        }
      }
    }
    kit.logout = async () => {
      try {
        await runOp(Ops.authLogout.name, undefined as unknown, makeCtx({}))
      } finally {
        for (const cb of logoutCallbacks.slice()) {
          try {
            cb.fn()
          } catch {
            // ignore
          }
        }
        for (const meta of pluginMetas.values()) {
          try {
            meta.plugin.onLogout?.()
          } catch {
            // ignore
          }
        }
      }
    }
  }

  function initDefaults(): void {
    placeholderData = createPlaceholderData()
    Object.assign(kit, placeholderData)
    for (const flow of createBuiltinFlows()) {
      flowMap.set(flow.name, flow as unknown as AnyFlow)
      flowOwners.set(flow.name, 'builtin')
      if (!opOwners.has(flow.name)) opOwners.set(flow.name, 'builtin')
      registerOpUnchecked(flow.name, async (input: unknown) => {
        const initial: Record<string, unknown> =
          input && typeof input === 'object' ? { ...(input as Record<string, unknown>) } : {}
        const outcome = await runFlowInternal(flow.name, initial)
        if (outcome.kind === 'completed') return flowOutput(flow.name, outcome.output)
        if (outcome.kind === 'cancelled') return undefined
        throw new EmKitError(outcome.errorCode, outcome.errorMessage)
      })
    }
    installDefaultIntents()
    wireDataMethods()
  }

  initDefaults()
  return kit
}

// ── 内置插件占位：由 plugins/builtin.ts 提供，避免循环依赖用延迟读取 ─────────

let builtinPluginsProvider: (() => EmPlugin[]) = () => createBuiltinPlugins(headlessBuiltinUi)

/** 框架包（如 @emkit/vue）用它把带真实页面组件的内置插件注入核心。 */
export function setBuiltinPluginsProvider(provider: () => EmPlugin[]): void {
  builtinPluginsProvider = provider
}

function getBuiltinPlugins(): EmPlugin[] {
  return builtinPluginsProvider()
}

/** 默认导出、全局唯一的 kit 单例。 */
export const defaultKit: Kit = createKit()

export { Ops, Intents, PageIds, EventNames, ActionListIds, FlowNames, ConnectionState }
export { EmCancelError, EmKitError, errorCodeOf, errorMessageOf }
export { createEmFlow, StepResult, pageOk, pageBack } from './types'
export type {
  ActionTransformer,
  AfterReceiveFn,
  BeforeSendFn,
  Ctx,
  EmAction,
  EmFlow,
  EmFlowSession,
  EmFlowStep,
  EmkitApi,
  EmPlugin,
  EventHandler,
  FlowOutcome,
  IntentHandler,
  KitData,
  MessageWindowListener,
  ConversationListener,
  NavAdapter,
  OpImpl,
  OpInterceptor,
  OpListener,
  PageContext,
  PageDescriptor,
  PageResult,
  ProfileProvider,
  RenderContext,
  RendererFn,
  SlotFn,
  UsersMapListener,
  ActionPlacement,
  ActionStyle,
} from './types'
