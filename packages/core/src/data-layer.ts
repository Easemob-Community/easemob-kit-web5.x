// emkit Web 数据层：封装环信 Web SDK 5.x（easemob-websdk），维护会话、消息、用户、群组、联系人等内存视图。
// 遵循 docs/data-layer.md 的六端统一契约：
// 1. 不重复持久化，仅做 SDK 之上的内存视图；
// 2. 所有写入均按主键幂等 upsert，且所有数据类 Op 的最终输出均写回数据层；
// 3. 发送中消息先用本地 id，服务端确认后删除本地条目并改用服务端 id（保留 localId 别名映射）；
// 4. 区分内容审核拒绝（MODERATION_001）与普通网络失败；
// 5. 未读数以 SDK 为准，登录前注册 SDK 监听，登出时清空内存数据但保留宿主事件监听。

import {
  Ops,
  EventNames,
  ConnectionState,
  ConversationType,
  MessageType,
  MessageStatus,
  MessageDirection,
  GroupMemberRole,
  ContactRequestStatus,
  type Conversation,
  type Message,
  type User,
  type Group,
  type GroupMember,
  type ContactRequest,
  type AuthLoginInput,
  type ConversationLoadListInput,
  type ConversationLoadListOutput,
  type ConversationDeleteInput,
  type ConversationClearMessagesInput,
  type ConversationMarkReadInput,
  type ConversationSetPinnedInput,
  type ConversationSetMutedInput,
  type MessageSendInput,
  type MessageSendOutput,
  type MessageResendInput,
  type MessageResendOutput,
  type MessageLoadHistoryInput,
  type MessageLoadHistoryOutput,
  type MessageRecallInput,
  type MessageDeleteInput,
  type MessageSendReadAckInput,
  type MessageDownloadAttachmentInput,
  type MessageDownloadAttachmentOutput,
  type ContactLoadListOutput,
  type ContactSearchUserInput,
  type ContactSearchUserOutput,
  type ContactSendRequestInput,
  type ContactLoadRequestsOutput,
  type ContactAcceptRequestInput,
  type ContactDeclineRequestInput,
  type ContactRemoveInput,
  type GroupLoadJoinedInput,
  type GroupLoadJoinedOutput,
  type GroupFetchInfoInput,
  type GroupFetchInfoOutput,
  type GroupCreateInput,
  type GroupCreateOutput,
  type GroupUpdateInfoInput,
  type GroupLoadMembersInput,
  type GroupLoadMembersOutput,
  type GroupAddMembersInput,
  type GroupRemoveMembersInput,
  type GroupSetAdminInput,
  type GroupLeaveInput,
  type GroupDestroyInput,
  type GroupTransferOwnerInput,
} from './generated/catalog'
import { EmCancelError, EmKitError } from './errors'
import { LOCATION_COORD_TYPE } from './location'
import type { Kit } from './kit'
import type { ConversationListener, MessageWindowListener } from './types'

// ── SDK 抽象类型（避免 core 强耦合 easemob-websdk 具体版本，便于单测 Mock） ──

/** SDK 会话结构最小子集 */
export interface SdkConversationLike {
  conversationId: string
  conversationType: string
  unreadCount?: number
  lastMessage?: SdkLastMessageLike | null
  lastMessageAt?: number
  isPinned?: boolean
  isMuted?: boolean
  conversationName?: string
  conversationAvatar?: string
}

/** SDK 会话最后一条消息摘要最小子集 */
export interface SdkLastMessageLike {
  msgServerId?: string
  msgLocalId?: string
  from?: string
  to?: string
  body?: Record<string, unknown>
  ext?: Record<string, unknown>
  type?: string
  timestamp?: number
  sendStatus?: string
}

/** SDK 消息结构最小子集 */
export interface SdkMessageLike {
  msgServerId?: string
  msgLocalId?: string
  from?: string
  to?: string
  conversationId?: string
  conversationType?: string
  type?: string
  sendStatus?: string
  ext?: Record<string, unknown>
  timestamp?: number
  body?: Record<string, unknown>
  direct?: string
  isOnline?: boolean
}

/** SDK 联系人结构最小子集 */
export interface SdkContactLike {
  /** 好友用户 ID */
  userId: string
  /** 好友备注（可能为空字符串） */
  remark?: string
  /** 顶层昵称字段（兼容自定义/测试适配器） */
  nickname?: string
  /** 顶层头像字段（兼容自定义/测试适配器） */
  avatarUrl?: string
  /** easemob-websdk 5.x 嵌套的用户资料视图 */
  userInfo?: {
    userId?: string
    nickname?: string
    avatarUrl?: string
  }
}

/** SDK 群组结构最小子集 */
export interface SdkGroupLike {
  groupId: string
  groupName?: string
  name?: string
  description?: string
  announcement?: string
  owner?: string
  ownerId?: string
  affiliationsCount?: number
  memberCount?: number
}

/** SDK 事件处理器集合 */
export interface SdkEventHandlersLike {
  onConnecting?: (payload?: { state?: string; reason?: string }) => void
  onConnected?: (payload?: { state?: string; reason?: string }) => void
  onDisconnected?: (payload?: { state?: string; reason?: string }) => void
  onReconnectFailed?: (payload?: { state?: string; reason?: string }) => void
  onTokenWillExpire?: () => void
  onTokenExpired?: () => void
  onOfflineMessageSyncStart?: () => void
  onOfflineMessageSyncFinish?: () => void
  onMessage?: (message: SdkMessageLike) => void
  onMessageRecalled?: (payload: { messageId?: string; msgServerId?: string; conversationId?: string }) => void
  onConversationListUpdate?: (payload: { items: readonly SdkConversationLike[] }) => void
  onSyncDataFinished?: (payload?: { dataType?: string; status?: string }) => void
  onContactInvited?: (payload: {
    from?: string
    userId?: string
    message?: string
    reason?: string
    timestamp?: number
    userInfo?: { userId?: string; nickname?: string; avatarUrl?: string }
  }) => void
  onContactAdded?: (payload: { userId?: string; from?: string; userInfo?: { userId?: string; nickname?: string; avatarUrl?: string } }) => void
  onContactAgreed?: (payload: { userId?: string; from?: string; userInfo?: { userId?: string; nickname?: string; avatarUrl?: string } }) => void
  onContactDeleted?: (payload: { userId?: string; from?: string }) => void
}

/** 环信 Web SDK 5.x ChatClient 抽象接口 */
export interface SdkClientLike {
  login(params: { userId: string; token: string }, opts?: { timeoutMs?: number }): Promise<void>
  logout(): Promise<void>
  getCurrentUserId?(): string | null
  getConnectionState?(): string
  renewToken?(token: string): Promise<unknown>
  refreshSessionList?(params?: { includeEmpty?: boolean }): Promise<readonly SdkConversationLike[]>
  addEventHandler?(id: string, handlers: SdkEventHandlersLike): void
  removeEventHandler?(id: string): void
  chatManager?: {
    getConversationList?(): readonly SdkConversationLike[]
    setCurrentConversation?(params: { conversationId: string; conversationType: string }): void
    resetCurrentConversation?(): void
    getCurrentConversation?(): { conversationId: string; conversationType: string } | null
    clearConversationUnreadMessageCount?(params: { conversationId: string; conversationType: string }): Promise<void>
    sendMessageReadReceipts?(params: { conversationId: string; conversationType: string; messageIds: string[] }): Promise<void>
    deleteConversation?(params: { conversationId: string; conversationType: string; deleteRemoteMessages?: boolean }): Promise<unknown>
    setConversationPinned?(params: { conversationId: string; conversationType: string; pinned: boolean }): Promise<unknown>
    removeHistoryMessages?(params: { conversationId: string; conversationType: string; messageIds?: string[]; beforeTimestamp?: number }): Promise<void>
    recallMessage?(params: { messageId: string; conversationId: string; conversationType: string }): Promise<unknown>
    downloadAttachment?(params: { message: SdkMessageLike } | { messageId: string }): Promise<{ localPath?: string; url?: string } | Array<{ localPath?: string; url?: string }>>
    createTextMessage?(params: { conversationId: string; conversationType: string; content: string; ext?: Record<string, unknown> }): SdkMessageLike
    createImageMessage?(params: Record<string, unknown>): SdkMessageLike
    createVoiceMessage?(params: Record<string, unknown>): SdkMessageLike
    createVideoMessage?(params: Record<string, unknown>): SdkMessageLike
    createFileMessage?(params: Record<string, unknown>): SdkMessageLike
    createLocationMessage?(params: Record<string, unknown>): SdkMessageLike
    createCustomMessage?(params: Record<string, unknown>): SdkMessageLike
    sendMessage?(
      message: SdkMessageLike,
      options?: {
        onSending?: (m: SdkMessageLike) => void
        onSuccess?: (m: SdkMessageLike) => void
        onFailed?: (m: SdkMessageLike, err: unknown) => void
        onFileUploadProgress?: (progress: { loaded?: number; total?: number; percent?: number }) => void
      }
    ): Promise<SdkMessageLike>
    getHistoryMessages?(params: {
      conversationId: string
      conversationType: string
      cursor?: string
      pageSize?: number
      searchDirection?: 'up' | 'down'
    }): Promise<{ items: readonly SdkMessageLike[]; cursor?: string; hasMore?: boolean }>
    refreshSessionList?(params?: { includeEmpty?: boolean }): Promise<readonly SdkConversationLike[]>
  }
  contactManager?: {
    getContacts?(): readonly (SdkContactLike | string)[] | Promise<readonly (SdkContactLike | string)[]>
    addContact?(params: { userId: string; message?: string; reason?: string }): Promise<void>
    deleteContact?(params: { userId: string }): Promise<void>
    acceptContactInvite?(params: { userId: string }): Promise<void>
    declineContactInvite?(params: { userId: string }): Promise<void>
    addEventHandler?(id: string, handlers: Record<string, unknown>): void
    removeEventHandler?(id: string): void
  }
  groupManager?: {
    getJoinedGroupList?(): readonly SdkGroupLike[] | Promise<readonly SdkGroupLike[]>
    getGroupInfo?(params: { groupId: string }): Promise<SdkGroupLike>
    createGroup?(params: {
      name: string
      description: string
      memberIds?: string[]
      public: boolean
      joinApprovalRequired: boolean
      allowInvites: boolean
      inviteNeedConfirm: boolean
    }): Promise<{ groupId: string }>
    updateGroupInfo?(params: { groupId: string; groupName?: string; description?: string }): Promise<void>
    updateGroupAnnouncement?(params: { groupId: string; announcement: string }): Promise<void>
    getGroupMemberList?(params: { groupId: string; cursor?: string; pageSize?: number }): Promise<{
      items?: ReadonlyArray<{ userId: string; role?: string } | string>
      cursor?: string
    }>
    inviteUsersToGroup?(params: { groupId: string; userIds: string[] }): Promise<void>
    removeUsersFromGroup?(params: { groupId: string; userIds: string[] }): Promise<void>
    addGroupAdmin?(params: { groupId: string; userId: string }): Promise<void>
    removeGroupAdmin?(params: { groupId: string; userId: string }): Promise<void>
    leaveGroup?(params: { groupId: string }): Promise<void>
    destroyGroup?(params: { groupId: string }): Promise<void>
    changeGroupOwner?(params: { groupId: string; newOwner: string }): Promise<void>
  }
  userInfoManager?: {
    getUserInfoByUserId?(params: { userIds: string[] }): Promise<ReadonlyArray<{ userId: string; nickname?: string; avatarUrl?: string }>>
  }
  pushManager?: {
    setConversationSilentMode?(params: { conversationId: string; conversationType: string; remindType: string }): Promise<unknown>
  }
}

/** 数据层初始化配置 */
export interface DataLayerConfig {
  /** 宿主提供的 token 获取回调（登录与 token 即将过期续期时调用） */
  tokenProvider?: (userId: string) => Promise<string>
}

/** 数据层句柄，供 kit.reset / 切换 client 时解绑监听与清理内存 */
export interface DataLayerHandle {
  detachSdkListeners(): void
  clearAll(): void
}

// ── 工具函数：类型映射、排序与错误识别 ────────────────────────────────────────

const SDK_HANDLER_ID = 'emkit_core_data_layer'

/** 判断消息类型是否为需要上传附件的富媒体消息（图片、视频、文件、语音） */
function isAttachmentMessageType(type: MessageType): boolean {
  // 仅图片、视频、文件、语音消息在发送时触发文件上传进度
  return (
    type === MessageType.Image ||
    type === MessageType.Video ||
    type === MessageType.File ||
    type === MessageType.Voice
  )
}

/**
 * 将 easemob-websdk 的 onFileUploadProgress 回调对象换算为 0~100 整数百分比：
 * - 优先依据 loaded / total 计算 Math.round((loaded / total) * 100)
 * - 若未提供 total，则回退读取 SDK 提供的 percent 字段
 */
function calcUploadPercent(progress?: { loaded?: number; total?: number; percent?: number }): number | undefined {
  // 回调为空时跳过更新
  if (!progress) return undefined
  // 优先基于已上传字节与总字节数计算百分比
  if (typeof progress.total === 'number' && progress.total > 0 && typeof progress.loaded === 'number') {
    return Math.min(100, Math.max(0, Math.round((progress.loaded / progress.total) * 100)))
  }
  // 兜底读取 SDK 直接给出的 percent 字段
  if (typeof progress.percent === 'number' && !Number.isNaN(progress.percent)) {
    return Math.min(100, Math.max(0, Math.round(progress.percent)))
  }
  return undefined
}

/** 会话主键：`${type}:${conversationId}` */
function convKey(type: ConversationType, conversationId: string): string {
  return `${type}:${conversationId}`
}

/** SDK 会话类型转 kit ConversationType */
function sdkConvTypeToKit(sdkType?: string): ConversationType {
  return sdkType === 'groupChat' || sdkType === ConversationType.Group
    ? ConversationType.Group
    : ConversationType.Single
}

/** kit ConversationType 转 SDK 会话类型 */
function kitConvTypeToSdk(type: ConversationType): 'singleChat' | 'groupChat' {
  return type === ConversationType.Group ? 'groupChat' : 'singleChat'
}

/** 把任意扩展对象规范化为 Record<string, string>（catalog 约定的 ext 类型） */
function normalizeExt(raw?: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw) return out
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null) {
      out[k] = typeof v === 'string' ? v : String(v)
    }
  }
  return out
}

/** SDK 消息类型映射为 kit MessageType */
function sdkMsgTypeToKit(rawType?: string, body?: Record<string, unknown>): MessageType {
  switch (rawType) {
    case 'img':
    case 'image':
      return MessageType.Image
    case 'audio':
    case 'voice':
      return MessageType.Voice
    case 'video':
      return MessageType.Video
    case 'file':
      return MessageType.File
    case 'loc':
    case 'location':
      return MessageType.Location
    case 'custom': {
      // 名片在环信 Web SDK 5.x 中通过 body.event = 'userCard'（兼容 customEvent）承载
      if (body?.event === 'userCard' || body?.customEvent === 'userCard') return MessageType.UserCard
      return MessageType.Text
    }
    case 'userCard':
      return MessageType.UserCard
    default:
      return MessageType.Text
  }
}

/** SDK 消息对象转 kit Message */
function sdkMessageToKit(raw: SdkMessageLike, currentUserId?: string | null): Message {
  const body = raw.body ?? {}
  const type = sdkMsgTypeToKit(raw.type, body)
  const serverId = raw.msgServerId ?? ''
  const localId = raw.msgLocalId ?? serverId
  const messageId = serverId || localId
  const from = raw.from ?? ''
  const to = raw.to ?? ''
  const isSend =
    raw.direct === 'SEND' ||
    raw.direct === 'send' ||
    (Boolean(currentUserId) && from === currentUserId)
  const direction = isSend ? MessageDirection.Send : MessageDirection.Receive
  const status =
    raw.sendStatus === 'sending'
      ? MessageStatus.Sending
      : raw.sendStatus === 'failed'
        ? MessageStatus.Failed
        : direction === MessageDirection.Receive
          ? MessageStatus.Received
          : MessageStatus.Sent
  const ts = typeof raw.timestamp === 'number' ? raw.timestamp : Date.now()

  const msg: Message = {
    messageId,
    localId,
    conversationId: raw.conversationId || (isSend ? to : from),
    conversationType: sdkConvTypeToKit(raw.conversationType),
    from,
    to,
    type,
    timestamp: ts,
    localTimestamp: ts,
    status,
    direction,
    ext: normalizeExt(raw.ext),
  }

  // 按消息类型提取正文、附件、位置或名片字段
  if (type === MessageType.Text) {
    const content = body.content ?? body.msg ?? body.text
    if (typeof content === 'string') msg.text = content
  } else if (type === MessageType.Location) {
    msg.location = {
      latitude: Number(body.latitude ?? body.lat ?? 0),
      longitude: Number(body.longitude ?? body.lng ?? 0),
      name: typeof body.buildingName === 'string' ? body.buildingName : (typeof body.name === 'string' ? body.name : undefined),
      address: typeof body.address === 'string' ? body.address : (typeof body.addr === 'string' ? body.addr : undefined),
    }
  } else if (type === MessageType.UserCard) {
    const exts = (body.params ?? body.customExts ?? body) as Record<string, unknown>
    msg.card = {
      userId: String(exts.uid ?? exts.userId ?? ''),
      nickname: typeof exts.nickname === 'string' ? exts.nickname : undefined,
      avatarUrl: typeof exts.avatar === 'string' ? exts.avatar : (typeof exts.avatarUrl === 'string' ? exts.avatarUrl : undefined),
    }
  } else {
    msg.attachment = {
      remoteUrl: typeof body.url === 'string' ? body.url : undefined,
      localPath: typeof body.localPath === 'string' ? body.localPath : undefined,
      thumbnailUrl: typeof body.thumb === 'string' ? body.thumb : (typeof body.thumbnailUrl === 'string' ? body.thumbnailUrl : undefined),
      fileName: typeof body.filename === 'string' ? body.filename : (typeof body.fileName === 'string' ? body.fileName : undefined),
      mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
      sizeBytes: typeof body.fileLength === 'number' ? body.fileLength : (typeof body.sizeBytes === 'number' ? body.sizeBytes : undefined),
      width: typeof body.width === 'number' ? body.width : undefined,
      height: typeof body.height === 'number' ? body.height : undefined,
      durationMs: typeof body.duration === 'number' ? body.duration * 1000 : (typeof body.durationMs === 'number' ? body.durationMs : undefined),
    }
  }

  return msg
}

/** SDK 会话对象转 kit Conversation */
function sdkConversationToKit(raw: SdkConversationLike, currentUserId?: string | null): Conversation {
  const type = sdkConvTypeToKit(raw.conversationType)
  let lastMessage: Message | undefined
  if (raw.lastMessage) {
    lastMessage = sdkMessageToKit(
      {
        ...raw.lastMessage,
        conversationId: raw.conversationId,
        conversationType: raw.conversationType,
      },
      currentUserId
    )
  }
  return {
    conversationId: raw.conversationId,
    type,
    unreadCount: typeof raw.unreadCount === 'number' ? raw.unreadCount : 0,
    lastMessage,
    lastMessageAt: raw.lastMessageAt ?? lastMessage?.timestamp ?? 0,
    isPinned: Boolean(raw.isPinned),
    isMuted: Boolean(raw.isMuted),
    name: raw.conversationName,
    avatarUrl: raw.conversationAvatar,
  }
}

/** SDK 群组对象转 kit Group */
function sdkGroupToKit(raw: SdkGroupLike): Group {
  return {
    groupId: raw.groupId,
    name: raw.groupName ?? raw.name,
    description: raw.description,
    announcement: raw.announcement,
    ownerId: raw.owner ?? raw.ownerId,
    memberCount: raw.affiliationsCount ?? raw.memberCount ?? 0,
  }
}

/** 判断 SDK 错误是否为内容审核拒绝（MODERATION_001） */
function isModerationRejectedError(err: unknown): boolean {
  if (!err) return false
  if (typeof err === 'string') return err.includes('MODERATION_001')
  if (typeof err === 'object') {
    const e = err as Record<string, unknown>
    const fields = [e.code, e.message, e.errorCode, e.reason]
    for (const f of fields) {
      if (typeof f === 'string' && f.includes('MODERATION_001')) return true
    }
    if (e.details && isModerationRejectedError(e.details)) return true
    if (e.cause && isModerationRejectedError(e.cause)) return true
  }
  return false
}

/** 浏览器本地 File 对象缓存表：将 blob URL（localPath）映射回原始 File，供 SDK 上传使用 */
const localFileRegistry = new Map<string, unknown>()

/** 登记本地路径对应的原始 File/Blob 对象（由 @emkit/vue 文件选择器调用） */
export function registerLocalFile(localPath: string, file: unknown): void {
  localFileRegistry.set(localPath, file)
}

/** 按本地路径取回原始 File/Blob 对象 */
export function getLocalFile(localPath?: string): unknown {
  return localPath ? localFileRegistry.get(localPath) : undefined
}

/** 按数据层约定排序消息：已确认消息按 timestamp 升序（同时间戳按 messageId），sending 消息排在末尾 */
function sortMessages(list: Message[]): Message[] {
  return list.slice().sort((a, b) => {
    const aSending = a.status === MessageStatus.Sending ? 1 : 0
    const bSending = b.status === MessageStatus.Sending ? 1 : 0
    if (aSending !== bSending) return aSending - bSending
    if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp
    return a.messageId.localeCompare(b.messageId)
  })
}

/** 按数据层约定排序会话：置顶优先，其次按 lastMessageAt 倒序 */
function sortConversations(list: Conversation[]): Conversation[] {
  return list.slice().sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1
    if (a.lastMessageAt !== b.lastMessageAt) return b.lastMessageAt - a.lastMessageAt
    return a.conversationId.localeCompare(b.conversationId)
  })
}

// ── setupDataLayer ────────────────────────────────────────────────────────────

/**
 * 将数据层挂载到 kit 实例：
 * - 绑定 SDK 事件监听（在登录前注册）
 * - 注册全部一期数据类操作（Op）
 * - 通过 kit.onResult 把所有操作输出幂等写回内存视图
 * - 将 KitData 订阅与快照方法覆盖挂载到 kit 上
 */
export function setupDataLayer(
  kit: Kit,
  client: SdkClientLike | null,
  config: DataLayerConfig = {}
): DataLayerHandle {
  // ── 内存存储（仅视图，不持久化） ──
  const conversations = new Map<string, Conversation>()
  const messageWindows = new Map<string, Map<string, Message>>()
  /** 本地消息 id → 服务端消息 id 的别名表，便于通过 localId 查回已确认消息 */
  const localIdAlias = new Map<string, string>()
  /** 全局消息索引：messageId → { convKey, message } */
  const messageIndex = new Map<string, { key: string; message: Message }>()
  /** 附件消息发送上传进度表：messageId/localId -> 0~100 整数百分比 */
  const uploadProgressMap = new Map<string, number>()
  const users = new Map<string, User>()
  const contacts = new Map<string, User>()
  const contactRequests = new Map<string, ContactRequest>()
  const groups = new Map<string, Group>()
  const groupMembers = new Map<string, Map<string, GroupMember>>()

  // ── 订阅者集合 ──
  const convListeners = new Set<ConversationListener>()
  const messageListeners = new Map<string, Set<MessageWindowListener>>()
  /** 附件上传进度订阅者表：按消息 id 精准通知渲染器刷新进度 */
  const uploadProgressListeners = new Map<string, Set<(progress: number | undefined) => void>>()
  const userListeners = new Map<string, Set<(user: User | undefined) => void>>()
  const groupListeners = new Map<string, Set<(group: Group | undefined) => void>>()
  const groupMemberListeners = new Map<string, Set<(members: readonly GroupMember[]) => void>>()
  const contactListeners = new Set<(list: readonly User[]) => void>()
  const contactRequestListeners = new Set<(list: readonly ContactRequest[]) => void>()
  const groupListListeners = new Set<(list: readonly Group[]) => void>()

  /** 当前正在前台打开的会话键，重连对账与自动标已读使用 */
  let activeConversation: { type: ConversationType; conversationId: string } | null = null
  /** 当前已登录用户 id，用于检测切换用户 */
  let loggedInUserId: string | null = client?.getCurrentUserId?.() ?? null
  /** 本地临时消息序号 */
  let localMsgSeq = 0

  // ── 通知辅助函数 ──

  function getConversationsSnapshot(): readonly Conversation[] {
    return sortConversations(Array.from(conversations.values()))
  }

  function notifyConversations(): void {
    const snap = getConversationsSnapshot()
    for (const fn of convListeners) fn(snap)
  }

  function getMessagesSnapshot(type: ConversationType, conversationId: string): readonly Message[] {
    const win = messageWindows.get(convKey(type, conversationId))
    if (!win) return []
    return sortMessages(Array.from(win.values()))
  }

  function notifyMessages(key: string): void {
    const listeners = messageListeners.get(key)
    if (!listeners || listeners.size === 0) return
    const win = messageWindows.get(key)
    const snap = win ? sortMessages(Array.from(win.values())) : []
    for (const fn of listeners) fn(snap)
  }

  /** 读取指定消息的上传进度快照（支持按 localId 或服务端 id 查询） */
  function getUploadProgressSnapshot(messageId: string): number | undefined {
    // 优先直接按传入 id 命中，未命中时再尝试通过别名映射查找
    if (uploadProgressMap.has(messageId)) return uploadProgressMap.get(messageId)
    const mapped = localIdAlias.get(messageId)
    return mapped ? uploadProgressMap.get(mapped) : undefined
  }

  /** 通知监听指定消息上传进度的渲染器组件 */
  function notifyUploadProgress(messageId: string): void {
    const listeners = uploadProgressListeners.get(messageId)
    if (!listeners || listeners.size === 0) return
    const pct = getUploadProgressSnapshot(messageId)
    for (const fn of listeners) fn(pct)
  }

  /** 更新消息上传进度并仅在百分比变化时触发通知 */
  function setUploadProgress(messageId: string, progress: number): void {
    const clamped = Math.min(100, Math.max(0, Math.round(progress)))
    if (uploadProgressMap.get(messageId) === clamped) return
    uploadProgressMap.set(messageId, clamped)
    notifyUploadProgress(messageId)
  }

  /** 清除消息上传进度并通知订阅者复位为 undefined */
  function clearUploadProgress(messageId: string): void {
    if (!uploadProgressMap.has(messageId)) return
    uploadProgressMap.delete(messageId)
    notifyUploadProgress(messageId)
  }

  function notifyUser(userId: string): void {
    const listeners = userListeners.get(userId)
    if (!listeners) return
    const snap = users.get(userId)
    for (const fn of listeners) fn(snap)
  }

  function notifyGroup(groupId: string): void {
    const listeners = groupListeners.get(groupId)
    if (!listeners) return
    const snap = groups.get(groupId)
    for (const fn of listeners) fn(snap)
  }

  function notifyGroupMembers(groupId: string): void {
    const listeners = groupMemberListeners.get(groupId)
    if (!listeners) return
    const map = groupMembers.get(groupId)
    const snap = map ? Array.from(map.values()) : []
    for (const fn of listeners) fn(snap)
  }

  function notifyContacts(): void {
    const snap = Array.from(contacts.values())
    for (const fn of contactListeners) fn(snap)
  }

  function notifyContactRequests(): void {
    const snap = Array.from(contactRequests.values()).sort((a, b) => b.timestamp - a.timestamp)
    for (const fn of contactRequestListeners) fn(snap)
  }

  function notifyGroups(): void {
    const snap = Array.from(groups.values())
    for (const fn of groupListListeners) fn(snap)
  }

  // ── 幂等写入辅助函数（upsert） ──

  function upsertConversation(conv: Conversation): void {
    const key = convKey(conv.type, conv.conversationId)
    const prev = conversations.get(key)
    // 保留已有名称/头像/免打扰标记，避免局部刷新丢失字段
    conversations.set(key, {
      ...prev,
      ...conv,
      name: conv.name ?? prev?.name,
      avatarUrl: conv.avatarUrl ?? prev?.avatarUrl,
      isMuted: conv.isMuted ?? prev?.isMuted ?? false,
    })
  }

  function upsertMessage(msg: Message, replaceLocalId?: string): void {
    const key = convKey(msg.conversationType, msg.conversationId)
    let win = messageWindows.get(key)
    if (!win) {
      win = new Map<string, Message>()
      messageWindows.set(key, win)
    }
    // 发送确认到达后，删除 sending 状态的本地 id 条目并建立别名映射
    if (replaceLocalId && replaceLocalId !== msg.messageId) {
      win.delete(replaceLocalId)
      messageIndex.delete(replaceLocalId)
      localIdAlias.set(replaceLocalId, msg.messageId)
    }
    win.set(msg.messageId, msg)
    messageIndex.set(msg.messageId, { key, message: msg })
    if (msg.localId && msg.localId !== msg.messageId) {
      localIdAlias.set(msg.localId, msg.messageId)
    }

    // 同步更新对应会话的 lastMessage 与 lastMessageAt
    const prevConv = conversations.get(key)
    if (!prevConv || msg.timestamp >= prevConv.lastMessageAt) {
      upsertConversation({
        conversationId: msg.conversationId,
        type: msg.conversationType,
        unreadCount: prevConv?.unreadCount ?? 0,
        lastMessage: msg,
        lastMessageAt: msg.timestamp,
        isPinned: prevConv?.isPinned ?? false,
        isMuted: prevConv?.isMuted ?? false,
        name: prevConv?.name,
        avatarUrl: prevConv?.avatarUrl,
      })
      notifyConversations()
    }
    notifyMessages(key)
  }

  function removeMessageById(messageId: string): void {
    const realId = localIdAlias.get(messageId) ?? messageId
    const entry = messageIndex.get(realId)
    if (!entry) return
    const win = messageWindows.get(entry.key)
    win?.delete(realId)
    messageIndex.delete(realId)
    notifyMessages(entry.key)
  }

  function upsertUser(user: User): void {
    const prev = users.get(user.userId)
    users.set(user.userId, { ...prev, ...user })
    notifyUser(user.userId)
  }

  function upsertGroup(group: Group): void {
    const prev = groups.get(group.groupId)
    groups.set(group.groupId, { ...prev, ...group })
    notifyGroup(group.groupId)
  }

  /** 清空所有内存数据并通知各订阅者（登出 / 切换用户 / reset 时调用） */
  function clearAll(): void {
    const touchedMessageKeys = Array.from(messageListeners.keys())
    const touchedProgressIds = Array.from(uploadProgressListeners.keys())
    const touchedUsers = Array.from(userListeners.keys())
    const touchedGroups = Array.from(groupListeners.keys())
    const touchedMemberGroups = Array.from(groupMemberListeners.keys())

    conversations.clear()
    messageWindows.clear()
    localIdAlias.clear()
    messageIndex.clear()
    uploadProgressMap.clear()
    users.clear()
    contacts.clear()
    contactRequests.clear()
    groups.clear()
    groupMembers.clear()
    activeConversation = null
    loggedInUserId = null

    notifyConversations()
    for (const key of touchedMessageKeys) notifyMessages(key)
    for (const id of touchedProgressIds) notifyUploadProgress(id)
    for (const uid of touchedUsers) notifyUser(uid)
    for (const gid of touchedGroups) notifyGroup(gid)
    for (const gid of touchedMemberGroups) notifyGroupMembers(gid)
    notifyContacts()
    notifyContactRequests()
    notifyGroups()
  }

  /** 将 SDK 会话列表快照全量覆盖进内存视图（以 SDK 的未读数为准） */
  function applySdkConversationSnapshot(items: readonly SdkConversationLike[]): void {
    const nextKeys = new Set<string>()
    for (const raw of items) {
      if (raw.conversationType === 'chatRoom') continue
      const conv = sdkConversationToKit(raw, loggedInUserId ?? client?.getCurrentUserId?.())
      const key = convKey(conv.type, conv.conversationId)
      nextKeys.add(key)
      upsertConversation(conv)
    }
    // 移除 SDK 中已不存在的会话
    for (const key of Array.from(conversations.keys())) {
      if (!nextKeys.has(key)) conversations.delete(key)
    }
    notifyConversations()
  }

  /** 重连或数据同步完成后的对账：刷新会话列表 + 补拉当前打开聊天页的最新消息 */
  /** 将 SDK 联系人条目转换为 kit 统一 User 结构（优先取非空备注、顶层昵称、嵌套 userInfo.nickname） */
  function sdkContactToKit(entry: SdkContactLike | string): User {
    if (typeof entry === 'string') {
      return { userId: entry }
    }
    const nickname =
      entry.remark?.trim() ||
      entry.nickname?.trim() ||
      entry.userInfo?.nickname?.trim() ||
      undefined
    const avatarUrl =
      entry.avatarUrl?.trim() ||
      entry.userInfo?.avatarUrl?.trim() ||
      undefined
    return {
      userId: entry.userId,
      nickname,
      avatarUrl,
    }
  }

  async function reconcileAfterSync(syncDataType?: string): Promise<void> {
    if (!client) return
    try {
      const list = client.chatManager?.getConversationList?.()
      if (list && list.length > 0) {
        applySdkConversationSnapshot(list)
      } else if (client.refreshSessionList) {
        const refreshed = await client.refreshSessionList({ includeEmpty: false })
        applySdkConversationSnapshot(refreshed)
      } else if (client.chatManager?.refreshSessionList) {
        const refreshed = await client.chatManager.refreshSessionList({ includeEmpty: false })
        applySdkConversationSnapshot(refreshed)
      }
    } catch {
      // 忽略对账过程中的瞬态网络异常
    }

    if (activeConversation && client.chatManager?.getHistoryMessages) {
      try {
        const { type, conversationId } = activeConversation
        const page = await client.chatManager.getHistoryMessages({
          conversationId,
          conversationType: kitConvTypeToSdk(type),
          pageSize: 20,
          searchDirection: 'up',
        })
        for (const raw of page.items ?? []) {
          const msg = sdkMessageToKit(raw, loggedInUserId ?? client.getCurrentUserId?.())
          upsertMessage(msg)
        }
      } catch {
        // 忽略补拉异常
      }
    }

    // 同步完成后刷新联系人快照并写回数据层，确保通讯录页自动实时更新
    if (client.contactManager?.getContacts) {
      try {
        const rawContacts = await client.contactManager.getContacts()
        if (rawContacts.length > 0 || syncDataType === 'contact') {
          contacts.clear()
          for (const entry of rawContacts) {
            const u = sdkContactToKit(entry)
            contacts.set(u.userId, u)
            upsertUser(u)
          }
          notifyContacts()
        }
      } catch {
        // 忽略同步对账期间的联系人读取异常
      }
    }

    // 同步完成后刷新已加入群组列表并写回数据层
    if (client.groupManager?.getJoinedGroupList) {
      try {
        const rawGroups = await client.groupManager.getJoinedGroupList()
        if (rawGroups.length > 0) {
          for (const g of rawGroups) {
            upsertGroup(sdkGroupToKit(g))
          }
          notifyGroups()
        }
      } catch {
        // 忽略同步对账期间的群组读取异常
      }
    }
  }

  // ── 绑定 SDK 监听（必须在登录前注册） ──

  const sdkHandlers: SdkEventHandlersLike = {
    onConnecting() {
      kit.events.emit(EventNames.connectionChanged, { state: ConnectionState.Connecting })
    },
    onConnected() {
      loggedInUserId = client?.getCurrentUserId?.() ?? loggedInUserId
      kit.events.emit(EventNames.connectionChanged, { state: ConnectionState.Connected })
      void reconcileAfterSync()
    },
    onDisconnected() {
      kit.events.emit(EventNames.connectionChanged, { state: ConnectionState.Disconnected })
    },
    onReconnectFailed() {
      kit.events.emit(EventNames.connectionChanged, { state: ConnectionState.Disconnected })
    },
    async onTokenWillExpire() {
      // 先发出 token 即将过期事件，再尝试通过 tokenProvider 自动续期
      kit.events.emit(EventNames.authTokenWillExpire, {})
      const uid = loggedInUserId ?? client?.getCurrentUserId?.()
      const provider = config.tokenProvider ?? kit.getTokenProvider()
      if (uid && provider && client?.renewToken) {
        try {
          const newToken = await provider(uid)
          await client.renewToken(newToken)
        } catch {
          // 续签失败交由后续 onTokenExpired 或宿主处理
        }
      }
    },
    onTokenExpired() {
      // 发出 token 已过期事件，交由宿主重新登录
      kit.events.emit(EventNames.authTokenExpired, {})
    },
    onOfflineMessageSyncFinish() {
      void reconcileAfterSync()
    },
    onSyncDataFinished(payload) {
      void reconcileAfterSync(payload?.dataType)
    },
    onConversationListUpdate(payload) {
      if (payload?.items) {
        applySdkConversationSnapshot(payload.items)
      }
    },
    async onMessage(raw) {
      const uid = loggedInUserId ?? client?.getCurrentUserId?.()
      const converted = sdkMessageToKit(raw, uid)
      // 经过 afterReceive 中间件管道：返回 null 表示被宿主过滤
      const processed = await kit.runMessagesAfterReceive(converted)
      if (!processed) return

      upsertMessage(processed)
      // 若该会话正处于前台聊天页，保持未读数为 0 并尝试发送已读回执
      if (
        activeConversation &&
        activeConversation.type === processed.conversationType &&
        activeConversation.conversationId === processed.conversationId
      ) {
        const key = convKey(processed.conversationType, processed.conversationId)
        const conv = conversations.get(key)
        if (conv && conv.unreadCount !== 0) {
          conversations.set(key, { ...conv, unreadCount: 0 })
          notifyConversations()
        }
        if (processed.conversationType === ConversationType.Single && processed.messageId) {
          void client?.chatManager?.sendMessageReadReceipts?.({
            conversationId: processed.conversationId,
            conversationType: 'singleChat',
            messageIds: [processed.messageId],
          })
        }
      }

      // 收到消息已通过 upsertMessage 推送给所有订阅者，无需额外非标准事件
    },
    onMessageRecalled(payload) {
      const mid = payload?.messageId ?? payload?.msgServerId
      if (mid) {
        removeMessageById(mid)
      }
    },
    onContactInvited(payload) {
      const userId = payload?.from ?? payload?.userId
      if (!userId) return
      // easemob-websdk 5.x 邀请附言字段为 message（兼容 Mock 的 reason）
      const reason = payload.message ?? payload.reason
      const req: ContactRequest = {
        userId,
        nickname: payload.userInfo?.nickname,
        avatarUrl: payload.userInfo?.avatarUrl,
        reason,
        timestamp: payload.timestamp ?? Date.now(),
        status: ContactRequestStatus.Pending,
      }
      if (payload.userInfo) {
        upsertUser({
          userId,
          nickname: payload.userInfo.nickname,
          avatarUrl: payload.userInfo.avatarUrl,
        })
      }
      // 同一人的多次申请只保留最新一条
      contactRequests.set(userId, req)
      notifyContactRequests()
    },
    onContactAdded(payload) {
      const userId = payload?.userId ?? payload?.from
      if (!userId) return
      const user: User = {
        userId,
        nickname: payload.userInfo?.nickname ?? users.get(userId)?.nickname,
        avatarUrl: payload.userInfo?.avatarUrl ?? users.get(userId)?.avatarUrl,
      }
      contacts.set(userId, user)
      upsertUser(user)
      notifyContacts()
    },
    onContactAgreed(payload) {
      // 对方同意我的好友申请后，实时写入好友列表并通知订阅者
      const userId = payload?.from ?? payload?.userId
      if (!userId) return
      const user: User = {
        userId,
        nickname: payload.userInfo?.nickname ?? users.get(userId)?.nickname,
        avatarUrl: payload.userInfo?.avatarUrl ?? users.get(userId)?.avatarUrl,
      }
      contacts.set(userId, user)
      upsertUser(user)
      notifyContacts()
    },
    onContactDeleted(payload) {
      const userId = payload?.userId ?? payload?.from
      if (!userId) return
      contacts.delete(userId)
      notifyContacts()
    },
  }

  client?.addEventHandler?.(SDK_HANDLER_ID, sdkHandlers)

  function detachSdkListeners(): void {
    client?.removeEventHandler?.(SDK_HANDLER_ID)
  }

  // ── 辅助：构造 SDK 消息对象 ──

  function buildSdkMessage(msg: Message): SdkMessageLike {
    const cm = client?.chatManager
    const conversationType = kitConvTypeToSdk(msg.conversationType)
    const ext: Record<string, unknown> = { ...msg.ext }

    if (msg.type === MessageType.Text && cm?.createTextMessage) {
      return cm.createTextMessage({
        conversationId: msg.conversationId,
        conversationType,
        content: msg.text ?? '',
        ext,
      })
    }
    if (msg.type === MessageType.Location && cm?.createLocationMessage && msg.location) {
      return cm.createLocationMessage({
        conversationId: msg.conversationId,
        conversationType,
        latitude: msg.location.latitude,
        longitude: msg.location.longitude,
        address: msg.location.address ?? '',
        buildingName: msg.location.name ?? '',
        ext: { ...ext, coordType: LOCATION_COORD_TYPE },
      })
    }
    if (msg.type === MessageType.UserCard && cm?.createCustomMessage && msg.card) {
      return cm.createCustomMessage({
        conversationId: msg.conversationId,
        conversationType,
        event: 'userCard',
        params: {
          uid: msg.card.userId,
          nickname: msg.card.nickname ?? '',
          avatar: msg.card.avatarUrl ?? '',
        },
        ext,
      })
    }
    if (msg.type === MessageType.Image && cm?.createImageMessage) {
      const localFile = getLocalFile(msg.attachment?.localPath)
      return cm.createImageMessage({
        conversationId: msg.conversationId,
        conversationType,
        data: localFile,
        originalUrl: msg.attachment?.remoteUrl,
        filename: msg.attachment?.fileName,
        filetype: msg.attachment?.mimeType,
        fileLength: msg.attachment?.sizeBytes,
        width: msg.attachment?.width,
        height: msg.attachment?.height,
        ext,
      })
    }
    if (msg.type === MessageType.Video && cm?.createVideoMessage) {
      const localFile = getLocalFile(msg.attachment?.localPath)
      return cm.createVideoMessage({
        conversationId: msg.conversationId,
        conversationType,
        data: localFile,
        originalUrl: msg.attachment?.remoteUrl,
        filename: msg.attachment?.fileName,
        filetype: msg.attachment?.mimeType,
        fileLength: msg.attachment?.sizeBytes,
        duration: msg.attachment?.durationMs ? Math.max(1, Math.round(msg.attachment.durationMs / 1000)) : 1,
        ext,
      })
    }
    if (msg.type === MessageType.Voice && cm?.createVoiceMessage) {
      const localFile = getLocalFile(msg.attachment?.localPath)
      return cm.createVoiceMessage({
        conversationId: msg.conversationId,
        conversationType,
        data: localFile,
        originalUrl: msg.attachment?.remoteUrl,
        filename: msg.attachment?.fileName,
        filetype: msg.attachment?.mimeType,
        fileLength: msg.attachment?.sizeBytes,
        duration: msg.attachment?.durationMs ? Math.max(1, Math.round(msg.attachment.durationMs / 1000)) : 1,
        ext,
      })
    }
    if (msg.type === MessageType.File && cm?.createFileMessage) {
      const localFile = getLocalFile(msg.attachment?.localPath)
      return cm.createFileMessage({
        conversationId: msg.conversationId,
        conversationType,
        data: localFile,
        originalUrl: msg.attachment?.remoteUrl,
        filename: msg.attachment?.fileName,
        filetype: msg.attachment?.mimeType,
        fileSize: msg.attachment?.sizeBytes,
        fileLength: msg.attachment?.sizeBytes,
        ext,
      })
    }

    // 兜底构造普通结构，便于无对应工厂方法的 Mock SDK
    return {
      conversationId: msg.conversationId,
      conversationType,
      type: msg.type,
      body: { content: msg.text ?? '' },
      ext,
    }
  }

  // ── 注册全部一期数据类操作（Op） ──

  // 1. 登录与登出
  kit.registerBuiltin<AuthLoginInput, void>(Ops.authLogin, async (input) => {
    // 切换用户前先清空上一个用户的数据层
    if (loggedInUserId && loggedInUserId !== input.userId) {
      clearAll()
    }
    if (!client) {
      loggedInUserId = input.userId
      return
    }
    const provider = config.tokenProvider ?? kit.getTokenProvider()
    if (!provider) {
      throw new EmKitError('tokenProviderMissing', 'emkit: tokenProvider is required for auth.login')
    }
    const token = await provider(input.userId)
    await client.login({ userId: input.userId, token })
    loggedInUserId = input.userId
  })

  kit.registerBuiltin<void, void>(Ops.authLogout, async () => {
    try {
      await client?.logout()
    } finally {
      clearAll()
    }
  })

  // 2. 会话操作
  kit.registerBuiltin<ConversationLoadListInput, ConversationLoadListOutput>(
    Ops.conversationLoadList,
    async () => {
      if (!client) return { items: Array.from(getConversationsSnapshot()) }
      const rawList =
        (await client.refreshSessionList?.({ includeEmpty: false })) ??
        (await client.chatManager?.refreshSessionList?.({ includeEmpty: false })) ??
        client.chatManager?.getConversationList?.() ??
        []
      const items = rawList
        .filter((c) => c.conversationType !== 'chatRoom')
        .map((c) => sdkConversationToKit(c, loggedInUserId ?? client.getCurrentUserId?.()))
      return { items: sortConversations(items) }
    }
  )

  kit.registerBuiltin<ConversationDeleteInput, void>(Ops.conversationDelete, async (input) => {
    await client?.chatManager?.deleteConversation?.({
      conversationId: input.conversationId,
      conversationType: kitConvTypeToSdk(input.type),
      deleteRemoteMessages: input.deleteMessages,
    })
  })

  kit.registerBuiltin<ConversationClearMessagesInput, void>(
    Ops.conversationClearMessages,
    async (input) => {
      await client?.chatManager?.removeHistoryMessages?.({
        conversationId: input.conversationId,
        conversationType: kitConvTypeToSdk(input.type),
        beforeTimestamp: Date.now(),
      })
    }
  )

  kit.registerBuiltin<ConversationMarkReadInput, void>(Ops.conversationMarkRead, async (input) => {
    await client?.chatManager?.clearConversationUnreadMessageCount?.({
      conversationId: input.conversationId,
      conversationType: kitConvTypeToSdk(input.type),
    })
  })

  kit.registerBuiltin<ConversationSetPinnedInput, void>(Ops.conversationSetPinned, async (input) => {
    await client?.chatManager?.setConversationPinned?.({
      conversationId: input.conversationId,
      conversationType: kitConvTypeToSdk(input.type),
      pinned: input.pinned,
    })
  })

  kit.registerBuiltin<ConversationSetMutedInput, void>(Ops.conversationSetMuted, async (input) => {
    await client?.pushManager?.setConversationSilentMode?.({
      conversationId: input.conversationId,
      conversationType: kitConvTypeToSdk(input.type),
      remindType: input.muted ? 'NONE' : 'ALL',
    })
  })

  // 3. 消息操作
  kit.registerBuiltin<MessageSendInput, MessageSendOutput>(Ops.messageSend, async (input) => {
    const uid = loggedInUserId ?? client?.getCurrentUserId?.() ?? ''
    const now = Date.now()
    const localId = input.message.localId || `local_${now}_${++localMsgSeq}`
    const draft: Message = {
      ...input.message,
      messageId: localId,
      localId,
      from: input.message.from || uid,
      to: input.message.to || input.message.conversationId,
      timestamp: input.message.timestamp || now,
      localTimestamp: input.message.localTimestamp || now,
      status: MessageStatus.Sending,
      direction: MessageDirection.Send,
      ext: { ...input.message.ext },
    }

    // 执行 beforeSend 中间件管道：返回 null 则取消发送
    const prepared = await kit.runMessagesBeforeSend(draft)
    if (!prepared) {
      throw new EmCancelError('message send cancelled by beforeSend')
    }

    // 先插入 sending 状态的本地条目
    const sendingMsg: Message = {
      ...prepared,
      messageId: localId,
      localId,
      status: MessageStatus.Sending,
      direction: MessageDirection.Send,
    }
    upsertMessage(sendingMsg)

    if (!client?.chatManager?.sendMessage) {
      // 无真实 SDK（如纯内存测试）：直接标记为已发送
      const sentLocal: Message = { ...sendingMsg, status: MessageStatus.Sent }
      upsertMessage(sentLocal, localId)
      return { message: sentLocal }
    }

    // 附件类消息（图片、视频、文件、语音）在开始发送时初始化 0% 上传进度
    const trackUpload = isAttachmentMessageType(sendingMsg.type)
    if (trackUpload) {
      setUploadProgress(localId, 0)
    }

    try {
      const sdkMsg = buildSdkMessage(sendingMsg)
      // 接入 easemob-websdk 的 onFileUploadProgress 实时回传上传百分比
      const sendOptions = trackUpload
        ? {
            onFileUploadProgress: (p: { loaded?: number; total?: number; percent?: number }) => {
              const pct = calcUploadPercent(p)
              if (pct !== undefined) {
                setUploadProgress(localId, pct)
              }
            },
          }
        : undefined
      const ack = await client.chatManager.sendMessage(sdkMsg, sendOptions)
      // 严禁改写 SDK 消息 id，一律从发送确认回调结果中读取服务端 id
      const serverId = ack?.msgServerId || localId
      const ackBody = (ack?.body ?? {}) as Record<string, unknown>
      const mergedAttachment = sendingMsg.attachment
        ? {
            ...sendingMsg.attachment,
            remoteUrl:
              typeof ackBody.url === 'string'
                ? ackBody.url
                : typeof ackBody.originalUrl === 'string'
                  ? ackBody.originalUrl
                  : sendingMsg.attachment.remoteUrl,
            thumbnailUrl:
              typeof ackBody.thumb === 'string'
                ? ackBody.thumb
                : typeof ackBody.thumbnailUrl === 'string'
                  ? ackBody.thumbnailUrl
                  : sendingMsg.attachment.thumbnailUrl,
          }
        : undefined
      const confirmed: Message = {
        ...sendingMsg,
        messageId: serverId,
        localId,
        attachment: mergedAttachment,
        timestamp: typeof ack?.timestamp === 'number' ? ack.timestamp : sendingMsg.timestamp,
        status: MessageStatus.Sent,
      }
      // 上传完成并确认后清理本地上传进度条目，再写回最终已发送消息
      if (trackUpload) {
        clearUploadProgress(localId)
      }
      // 替换主键并删除本地 id 条目
      upsertMessage(confirmed, localId)
      return { message: confirmed }
    } catch (err) {
      // 发送失败时同步清理上传进度状态，避免残留上传蒙层
      if (trackUpload) {
        clearUploadProgress(localId)
      }
      const failedMsg: Message = { ...sendingMsg, status: MessageStatus.Failed }
      upsertMessage(failedMsg)
      if (isModerationRejectedError(err)) {
        const modErr = new EmKitError('contentRejected', '内容未通过审核', err)
        kit.events.emit(EventNames.feedback, {
          kind: 'error',
          code: 'contentRejected',
          message: '内容未通过审核',
        })
        throw modErr
      }
      throw err
    }
  })

  kit.registerBuiltin<MessageResendInput, MessageResendOutput>(Ops.messageResend, async (input, ctx) => {
    const existing = getMessageSnapshot(input.messageId)
    if (!existing) {
      throw new EmKitError('messageNotFound', `emkit: message "${input.messageId}" not found`)
    }
    return ctx.run(Ops.messageSend, {
      message: { ...existing, localId: existing.localId || existing.messageId },
    })
  })

  kit.registerBuiltin<MessageLoadHistoryInput, MessageLoadHistoryOutput>(
    Ops.messageLoadHistory,
    async (input) => {
      if (!client?.chatManager?.getHistoryMessages) {
        return { items: Array.from(getMessagesSnapshot(input.type, input.conversationId)) }
      }
      const page = await client.chatManager.getHistoryMessages({
        conversationId: input.conversationId,
        conversationType: kitConvTypeToSdk(input.type),
        cursor: input.beforeMessageId,
        pageSize: input.limit || 20,
        searchDirection: 'up',
      })
      const uid = loggedInUserId ?? client.getCurrentUserId?.()
      const items = sortMessages((page.items ?? []).map((raw) => sdkMessageToKit(raw, uid)))
      return { items }
    }
  )

  kit.registerBuiltin<MessageRecallInput, void>(Ops.messageRecall, async (input) => {
    const existing = getMessageSnapshot(input.messageId)
    if (existing && client?.chatManager?.recallMessage) {
      await client.chatManager.recallMessage({
        messageId: existing.messageId,
        conversationId: existing.conversationId,
        conversationType: kitConvTypeToSdk(existing.conversationType),
      })
    }
  })

  kit.registerBuiltin<MessageDeleteInput, void>(Ops.messageDelete, async (input) => {
    const existing = getMessageSnapshot(input.messageId)
    if (existing && client?.chatManager?.removeHistoryMessages) {
      await client.chatManager.removeHistoryMessages({
        conversationId: existing.conversationId,
        conversationType: kitConvTypeToSdk(existing.conversationType),
        messageIds: [existing.messageId],
      })
    }
  })

  kit.registerBuiltin<MessageSendReadAckInput, void>(Ops.messageSendReadAck, async (input) => {
    await client?.chatManager?.sendMessageReadReceipts?.({
      conversationId: input.conversationId,
      conversationType: 'singleChat',
      messageIds: [input.messageId],
    })
  })

  kit.registerBuiltin<MessageDownloadAttachmentInput, MessageDownloadAttachmentOutput>(
    Ops.messageDownloadAttachment,
    async (input) => {
      const existing = getMessageSnapshot(input.messageId)
      if (existing?.attachment?.localPath) {
        return { localPath: existing.attachment.localPath }
      }
      if (client?.chatManager?.downloadAttachment) {
        const res = await client.chatManager.downloadAttachment({ messageId: input.messageId })
        const item = Array.isArray(res) ? res[0] : res
        return { localPath: item?.localPath ?? item?.url ?? existing?.attachment?.remoteUrl ?? '' }
      }
      return { localPath: existing?.attachment?.remoteUrl ?? '' }
    }
  )

  // 4. 联系人与好友申请操作
  kit.registerBuiltin<void, ContactLoadListOutput>(Ops.contactLoadList, async () => {
    if (!client?.contactManager?.getContacts) {
      return { items: Array.from(contacts.values()) }
    }
    const raw = await client.contactManager.getContacts()
    const items: User[] = raw.map(sdkContactToKit)
    return { items }
  })

  kit.registerBuiltin<ContactSearchUserInput, ContactSearchUserOutput>(
    Ops.contactSearchUser,
    async (input) => {
      const keyword = input.keyword.trim()
      if (!keyword) return { items: [] }
      // kit 默认按 userId 精确查找（demo 可用 override 改为 server-demo 模糊搜索）
      if (client?.userInfoManager?.getUserInfoByUserId) {
        const infos = await client.userInfoManager.getUserInfoByUserId({ userIds: [keyword] })
        if (infos.length > 0) {
          return {
            items: infos.map((u) => ({
              userId: u.userId,
              nickname: u.nickname,
              avatarUrl: u.avatarUrl,
            })),
          }
        }
      }
      return { items: [{ userId: keyword }] }
    }
  )

  kit.registerBuiltin<ContactSendRequestInput, void>(Ops.contactSendRequest, async (input) => {
    // easemob-websdk 5.x addContact 使用 message 字段承载申请附言
    await client?.contactManager?.addContact?.({
      userId: input.userId,
      message: input.reason,
      reason: input.reason,
    })
  })

  kit.registerBuiltin<void, ContactLoadRequestsOutput>(Ops.contactLoadRequests, async () => {
    const items = Array.from(contactRequests.values()).sort((a, b) => b.timestamp - a.timestamp)
    return { items }
  })

  kit.registerBuiltin<ContactAcceptRequestInput, void>(Ops.contactAcceptRequest, async (input) => {
    await client?.contactManager?.acceptContactInvite?.({ userId: input.userId })
  })

  kit.registerBuiltin<ContactDeclineRequestInput, void>(Ops.contactDeclineRequest, async (input) => {
    await client?.contactManager?.declineContactInvite?.({ userId: input.userId })
  })

  kit.registerBuiltin<ContactRemoveInput, void>(Ops.contactRemove, async (input) => {
    await client?.contactManager?.deleteContact?.({ userId: input.userId })
  })

  // 5. 群组操作
  kit.registerBuiltin<GroupLoadJoinedInput, GroupLoadJoinedOutput>(Ops.groupLoadJoined, async () => {
    if (!client?.groupManager?.getJoinedGroupList) {
      return { items: Array.from(groups.values()) }
    }
    const raw = await client.groupManager.getJoinedGroupList()
    return { items: raw.map(sdkGroupToKit) }
  })

  kit.registerBuiltin<GroupFetchInfoInput, GroupFetchInfoOutput>(Ops.groupFetchInfo, async (input) => {
    if (!client?.groupManager?.getGroupInfo) {
      const existing = groups.get(input.groupId)
      return { group: existing ?? { groupId: input.groupId, memberCount: 0 } }
    }
    const raw = await client.groupManager.getGroupInfo({ groupId: input.groupId })
    return { group: sdkGroupToKit(raw) }
  })

  kit.registerBuiltin<GroupCreateInput, GroupCreateOutput>(Ops.groupCreate, async (input) => {
    if (!client?.groupManager?.createGroup) {
      return { groupId: `group_${Date.now()}` }
    }
    const res = await client.groupManager.createGroup({
      name: input.name,
      description: input.description ?? '',
      memberIds: input.memberIds,
      public: false,
      joinApprovalRequired: false,
      allowInvites: input.allowMemberInvite,
      inviteNeedConfirm: false,
    })
    return { groupId: res.groupId }
  })

  kit.registerBuiltin<GroupUpdateInfoInput, void>(Ops.groupUpdateInfo, async (input) => {
    if (input.name !== undefined || input.description !== undefined) {
      await client?.groupManager?.updateGroupInfo?.({
        groupId: input.groupId,
        groupName: input.name,
        description: input.description,
      })
    }
    if (input.announcement !== undefined) {
      await client?.groupManager?.updateGroupAnnouncement?.({
        groupId: input.groupId,
        announcement: input.announcement,
      })
    }
  })

  kit.registerBuiltin<GroupLoadMembersInput, GroupLoadMembersOutput>(
    Ops.groupLoadMembers,
    async (input) => {
      if (!client?.groupManager?.getGroupMemberList) {
        const map = groupMembers.get(input.groupId)
        return { items: map ? Array.from(map.values()) : [] }
      }
      const page = await client.groupManager.getGroupMemberList({
        groupId: input.groupId,
        cursor: input.cursor,
      })
      const items: GroupMember[] = (page.items ?? []).map((entry) => {
        if (typeof entry === 'string') {
          return { groupId: input.groupId, userId: entry, role: GroupMemberRole.Member }
        }
        const role =
          entry.role === 'owner'
            ? GroupMemberRole.Owner
            : entry.role === 'admin'
              ? GroupMemberRole.Admin
              : GroupMemberRole.Member
        return { groupId: input.groupId, userId: entry.userId, role }
      })
      return { items, nextCursor: page.cursor }
    }
  )

  kit.registerBuiltin<GroupAddMembersInput, void>(Ops.groupAddMembers, async (input) => {
    await client?.groupManager?.inviteUsersToGroup?.({
      groupId: input.groupId,
      userIds: input.userIds,
    })
  })

  kit.registerBuiltin<GroupRemoveMembersInput, void>(Ops.groupRemoveMembers, async (input) => {
    await client?.groupManager?.removeUsersFromGroup?.({
      groupId: input.groupId,
      userIds: input.userIds,
    })
  })

  kit.registerBuiltin<GroupSetAdminInput, void>(Ops.groupSetAdmin, async (input) => {
    if (input.admin) {
      await client?.groupManager?.addGroupAdmin?.({ groupId: input.groupId, userId: input.userId })
    } else {
      await client?.groupManager?.removeGroupAdmin?.({ groupId: input.groupId, userId: input.userId })
    }
  })

  kit.registerBuiltin<GroupLeaveInput, void>(Ops.groupLeave, async (input) => {
    await client?.groupManager?.leaveGroup?.({ groupId: input.groupId })
  })

  kit.registerBuiltin<GroupDestroyInput, void>(Ops.groupDestroy, async (input) => {
    await client?.groupManager?.destroyGroup?.({ groupId: input.groupId })
  })

  kit.registerBuiltin<GroupTransferOwnerInput, void>(Ops.groupTransferOwner, async (input) => {
    await client?.groupManager?.changeGroupOwner?.({
      groupId: input.groupId,
      newOwner: input.newOwnerId,
    })
  })

  // ── 通过 kit.onResult 把所有操作输出统一幂等写回数据层（兼容 intercept / override） ──

  kit.onResult(Ops.conversationLoadList.name, (_input, output) => {
    const out = output as ConversationLoadListOutput | undefined
    if (!out?.items) return
    for (const conv of out.items) upsertConversation(conv)
    notifyConversations()
  })

  kit.onResult(Ops.conversationDelete.name, (input) => {
    const inp = input as ConversationDeleteInput
    const key = convKey(inp.type, inp.conversationId)
    conversations.delete(key)
    if (inp.deleteMessages) {
      const win = messageWindows.get(key)
      if (win) {
        for (const mid of win.keys()) messageIndex.delete(mid)
        win.clear()
      }
      notifyMessages(key)
    }
    notifyConversations()
  })

  kit.onResult(Ops.conversationClearMessages.name, (input) => {
    const inp = input as ConversationClearMessagesInput
    const key = convKey(inp.type, inp.conversationId)
    const win = messageWindows.get(key)
    if (win) {
      for (const mid of win.keys()) messageIndex.delete(mid)
      win.clear()
    }
    const conv = conversations.get(key)
    if (conv) {
      conversations.set(key, { ...conv, lastMessage: undefined })
      notifyConversations()
    }
    notifyMessages(key)
  })

  kit.onResult(Ops.conversationMarkRead.name, (input) => {
    const inp = input as ConversationMarkReadInput
    const key = convKey(inp.type, inp.conversationId)
    const conv = conversations.get(key)
    if (conv) {
      conversations.set(key, { ...conv, unreadCount: 0 })
      notifyConversations()
    }
  })

  kit.onResult(Ops.conversationSetPinned.name, (input) => {
    const inp = input as ConversationSetPinnedInput
    const key = convKey(inp.type, inp.conversationId)
    const conv = conversations.get(key)
    if (conv) {
      conversations.set(key, { ...conv, isPinned: inp.pinned })
      notifyConversations()
    }
  })

  kit.onResult(Ops.conversationSetMuted.name, (input) => {
    const inp = input as ConversationSetMutedInput
    const key = convKey(inp.type, inp.conversationId)
    const conv = conversations.get(key)
    if (conv) {
      conversations.set(key, { ...conv, isMuted: inp.muted })
      notifyConversations()
    }
  })

  kit.onResult(Ops.messageSend.name, (_input, output) => {
    const out = output as MessageSendOutput | undefined
    if (out?.message) {
      upsertMessage(out.message, out.message.localId)
    }
  })

  kit.onResult(Ops.messageLoadHistory.name, (_input, output) => {
    const out = output as MessageLoadHistoryOutput | undefined
    if (!out?.items) return
    for (const msg of out.items) upsertMessage(msg)
  })

  kit.onResult(Ops.messageRecall.name, (input) => {
    const inp = input as MessageRecallInput
    removeMessageById(inp.messageId)
  })

  kit.onResult(Ops.messageDelete.name, (input) => {
    const inp = input as MessageDeleteInput
    removeMessageById(inp.messageId)
  })

  kit.onResult(Ops.contactLoadList.name, (_input, output) => {
    const out = output as ContactLoadListOutput | undefined
    if (!out?.items) return
    contacts.clear()
    for (const u of out.items) {
      contacts.set(u.userId, u)
      upsertUser(u)
    }
    notifyContacts()
  })

  kit.onResult(Ops.contactSearchUser.name, (_input, output) => {
    const out = output as ContactSearchUserOutput | undefined
    if (!out?.items) return
    for (const u of out.items) upsertUser(u)
  })

  kit.onResult(Ops.contactLoadRequests.name, (_input, output) => {
    const out = output as ContactLoadRequestsOutput | undefined
    if (!out?.items) return
    for (const req of out.items) contactRequests.set(req.userId, req)
    notifyContactRequests()
  })

  kit.onResult(Ops.contactAcceptRequest.name, (input) => {
    const inp = input as ContactAcceptRequestInput
    const existing = contactRequests.get(inp.userId)
    if (existing) {
      contactRequests.set(inp.userId, { ...existing, status: ContactRequestStatus.Accepted })
      notifyContactRequests()
    }
    const user = users.get(inp.userId) ?? { userId: inp.userId }
    contacts.set(inp.userId, user)
    notifyContacts()
  })

  kit.onResult(Ops.contactDeclineRequest.name, (input) => {
    const inp = input as ContactDeclineRequestInput
    const existing = contactRequests.get(inp.userId)
    if (existing) {
      contactRequests.set(inp.userId, { ...existing, status: ContactRequestStatus.Declined })
      notifyContactRequests()
    }
  })

  kit.onResult(Ops.contactRemove.name, (input) => {
    const inp = input as ContactRemoveInput
    contacts.delete(inp.userId)
    notifyContacts()
  })

  kit.onResult(Ops.groupLoadJoined.name, (_input, output) => {
    const out = output as GroupLoadJoinedOutput | undefined
    if (!out?.items) return
    for (const g of out.items) upsertGroup(g)
    notifyGroups()
  })

  kit.onResult(Ops.groupFetchInfo.name, (_input, output) => {
    const out = output as GroupFetchInfoOutput | undefined
    if (!out?.group) return
    upsertGroup(out.group)
    notifyGroups()
  })

  kit.onResult(Ops.groupCreate.name, (input, output) => {
    const inp = input as GroupCreateInput
    const out = output as GroupCreateOutput | undefined
    if (!out?.groupId) return
    upsertGroup({
      groupId: out.groupId,
      name: inp.name,
      description: inp.description,
      ownerId: loggedInUserId ?? undefined,
      memberCount: inp.memberIds.length + 1,
    })
    notifyGroups()
  })

  kit.onResult(Ops.groupUpdateInfo.name, (input) => {
    const inp = input as GroupUpdateInfoInput
    const existing = groups.get(inp.groupId)
    if (existing) {
      upsertGroup({
        ...existing,
        name: inp.name ?? existing.name,
        description: inp.description ?? existing.description,
        announcement: inp.announcement ?? existing.announcement,
      })
      notifyGroups()
    }
  })

  kit.onResult(Ops.groupLoadMembers.name, (input, output) => {
    const inp = input as GroupLoadMembersInput
    const out = output as GroupLoadMembersOutput | undefined
    if (!out?.items) return
    let map = groupMembers.get(inp.groupId)
    if (!map) {
      map = new Map<string, GroupMember>()
      groupMembers.set(inp.groupId, map)
    }
    for (const m of out.items) map.set(m.userId, m)
    notifyGroupMembers(inp.groupId)
  })

  kit.onResult(Ops.groupAddMembers.name, (input) => {
    const inp = input as GroupAddMembersInput
    let map = groupMembers.get(inp.groupId)
    if (!map) {
      map = new Map<string, GroupMember>()
      groupMembers.set(inp.groupId, map)
    }
    for (const uid of inp.userIds) {
      if (!map.has(uid)) {
        map.set(uid, { groupId: inp.groupId, userId: uid, role: GroupMemberRole.Member })
      }
    }
    notifyGroupMembers(inp.groupId)
  })

  kit.onResult(Ops.groupRemoveMembers.name, (input) => {
    const inp = input as GroupRemoveMembersInput
    const map = groupMembers.get(inp.groupId)
    if (map) {
      for (const uid of inp.userIds) map.delete(uid)
      notifyGroupMembers(inp.groupId)
    }
  })

  kit.onResult(Ops.groupSetAdmin.name, (input) => {
    const inp = input as GroupSetAdminInput
    const map = groupMembers.get(inp.groupId)
    const member = map?.get(inp.userId)
    if (map && member) {
      map.set(inp.userId, {
        ...member,
        role: inp.admin ? GroupMemberRole.Admin : GroupMemberRole.Member,
      })
      notifyGroupMembers(inp.groupId)
    }
  })

  kit.onResult(Ops.groupLeave.name, (input) => {
    const inp = input as GroupLeaveInput
    groups.delete(inp.groupId)
    groupMembers.delete(inp.groupId)
    notifyGroup(inp.groupId)
    notifyGroupMembers(inp.groupId)
    notifyGroups()
  })

  kit.onResult(Ops.groupDestroy.name, (input) => {
    const inp = input as GroupDestroyInput
    groups.delete(inp.groupId)
    groupMembers.delete(inp.groupId)
    notifyGroup(inp.groupId)
    notifyGroupMembers(inp.groupId)
    notifyGroups()
  })

  kit.onResult(Ops.groupTransferOwner.name, (input) => {
    const inp = input as GroupTransferOwnerInput
    const existing = groups.get(inp.groupId)
    if (existing) {
      upsertGroup({ ...existing, ownerId: inp.newOwnerId })
      notifyGroups()
    }
    const map = groupMembers.get(inp.groupId)
    if (map) {
      for (const [uid, m] of map.entries()) {
        if (m.role === GroupMemberRole.Owner) {
          map.set(uid, { ...m, role: GroupMemberRole.Member })
        }
      }
      const nextOwner = map.get(inp.newOwnerId)
      if (nextOwner) {
        map.set(inp.newOwnerId, { ...nextOwner, role: GroupMemberRole.Owner })
      }
      notifyGroupMembers(inp.groupId)
    }
  })

  // ── 挂载 KitData 订阅与快照方法到 kit ──

  function getMessageSnapshot(messageId: string): Message | undefined {
    const realId = localIdAlias.get(messageId) ?? messageId
    return messageIndex.get(realId)?.message
  }

  kit.subscribeConversations = (listener: ConversationListener) => {
    convListeners.add(listener)
    // 订阅时立即推送当前快照
    listener(getConversationsSnapshot())
    return () => {
      convListeners.delete(listener)
    }
  }
  kit.getConversationsSnapshot = getConversationsSnapshot

  kit.subscribeMessages = (
    type: ConversationType,
    conversationId: string,
    listener: MessageWindowListener
  ) => {
    const key = convKey(type, conversationId)
    let set = messageListeners.get(key)
    if (!set) {
      set = new Set<MessageWindowListener>()
      messageListeners.set(key, set)
    }
    set.add(listener)
    listener(getMessagesSnapshot(type, conversationId))
    return () => {
      set?.delete(listener)
      if (set && set.size === 0) messageListeners.delete(key)
    }
  }
  kit.getMessagesSnapshot = getMessagesSnapshot
  kit.getMessageSnapshot = getMessageSnapshot
  // 挂载附件上传进度订阅与快照读取能力
  kit.subscribeMessageUploadProgress = (messageId, listener) => {
    let set = uploadProgressListeners.get(messageId)
    if (!set) {
      set = new Set()
      uploadProgressListeners.set(messageId, set)
    }
    set.add(listener)
    // 订阅时立即同步推送当前进度快照
    listener(getUploadProgressSnapshot(messageId))
    return () => {
      set?.delete(listener)
      if (set && set.size === 0) uploadProgressListeners.delete(messageId)
    }
  }
  kit.getMessageUploadProgress = getUploadProgressSnapshot

  kit.openConversation = (type: ConversationType, conversationId: string) => {
    activeConversation = { type, conversationId }
    client?.chatManager?.setCurrentConversation?.({
      conversationId,
      conversationType: kitConvTypeToSdk(type),
    })
    // 打开聊天页时自动标记已读，并在单聊时对最新一条对方消息发送已读回执
    void kit.run(Ops.conversationMarkRead, { conversationId, type }).catch(() => {})
    if (type === ConversationType.Single) {
      const msgs = getMessagesSnapshot(type, conversationId)
      const latestPeer = [...msgs].reverse().find((m) => m.direction === MessageDirection.Receive)
      if (latestPeer) {
        void kit
          .run(Ops.messageSendReadAck, { conversationId, messageId: latestPeer.messageId })
          .catch(() => {})
      }
    }
  }

  kit.closeConversation = (type: ConversationType, conversationId: string) => {
    if (
      activeConversation &&
      activeConversation.type === type &&
      activeConversation.conversationId === conversationId
    ) {
      activeConversation = null
      client?.chatManager?.resetCurrentConversation?.()
    }
  }

  kit.subscribeUser = (userId, listener) => {
    let set = userListeners.get(userId)
    if (!set) {
      set = new Set()
      userListeners.set(userId, set)
    }
    set.add(listener)
    listener(users.get(userId))
    return () => {
      set?.delete(listener)
      if (set && set.size === 0) userListeners.delete(userId)
    }
  }
  kit.getUserSnapshot = (userId) => users.get(userId)

  kit.subscribeGroup = (groupId, listener) => {
    let set = groupListeners.get(groupId)
    if (!set) {
      set = new Set()
      groupListeners.set(groupId, set)
    }
    set.add(listener)
    listener(groups.get(groupId))
    return () => {
      set?.delete(listener)
      if (set && set.size === 0) groupListeners.delete(groupId)
    }
  }
  kit.getGroupSnapshot = (groupId) => groups.get(groupId)

  kit.subscribeGroupMembers = (groupId, listener) => {
    let set = groupMemberListeners.get(groupId)
    if (!set) {
      set = new Set()
      groupMemberListeners.set(groupId, set)
    }
    set.add(listener)
    const map = groupMembers.get(groupId)
    listener(map ? Array.from(map.values()) : [])
    return () => {
      set?.delete(listener)
      if (set && set.size === 0) groupMemberListeners.delete(groupId)
    }
  }
  kit.getGroupMembersSnapshot = (groupId) => {
    const map = groupMembers.get(groupId)
    return map ? Array.from(map.values()) : []
  }

  kit.subscribeContacts = (listener) => {
    contactListeners.add(listener)
    listener(Array.from(contacts.values()))
    return () => {
      contactListeners.delete(listener)
    }
  }
  kit.getContactsSnapshot = () => Array.from(contacts.values())

  kit.subscribeContactRequests = (listener) => {
    contactRequestListeners.add(listener)
    listener(Array.from(contactRequests.values()).sort((a, b) => b.timestamp - a.timestamp))
    return () => {
      contactRequestListeners.delete(listener)
    }
  }
  kit.getContactRequestsSnapshot = () =>
    Array.from(contactRequests.values()).sort((a, b) => b.timestamp - a.timestamp)

  kit.subscribeGroups = (listener) => {
    groupListListeners.add(listener)
    listener(Array.from(groups.values()))
    return () => {
      groupListListeners.delete(listener)
    }
  }
  kit.getGroupsSnapshot = () => Array.from(groups.values())

  return {
    detachSdkListeners,
    clearAll,
  }
}
