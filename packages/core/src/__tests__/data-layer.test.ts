// @emkit/core 数据层单元测试：基于 Mock SDK 验证幂等写入、发送确认主键替换、审核错误区分、
// 排序规则、中间件管道、重连对账、override 写回以及登出清理边界。

import { describe, it, expect, beforeEach } from 'vitest'
import {
  createKit,
  Ops,
  EventNames,
  ConnectionState,
  ConversationType,
  MessageType,
  MessageStatus,
  MessageDirection,
  GroupMemberRole,
  ContactRequestStatus,
  EmKitError,
  type Kit,
  type Message,
  type Conversation,
  type SdkClientLike,
  type SdkEventHandlersLike,
  type SdkMessageLike,
} from '../index'

/** 构造可控的 Mock SDK 客户端，用于模拟真实环信 Web SDK 5.x 回调与行为 */
function createMockSdkClient() {
  let currentUserId: string | null = null
  let handlers: SdkEventHandlersLike | null = null
  let serverSeq = 0
  let nextSendError: unknown = null
  const renewedTokens: string[] = []
  const historyItems: SdkMessageLike[] = []
  const readReceiptCalls: Array<{ conversationId: string; messageIds: string[] }> = []

  const client: SdkClientLike = {
    async login({ userId }) {
      currentUserId = userId
    },
    async logout() {
      currentUserId = null
    },
    getCurrentUserId() {
      return currentUserId
    },
    async renewToken(token: string) {
      renewedTokens.push(token)
    },
    addEventHandler(_id, h) {
      handlers = h
    },
    removeEventHandler() {
      handlers = null
    },
    chatManager: {
      createTextMessage({ conversationId, conversationType, content, ext }) {
        return {
          msgLocalId: `sdk_local_${++serverSeq}`,
          from: currentUserId ?? '',
          to: conversationId,
          conversationId,
          conversationType,
          type: 'txt',
          body: { content },
          ext: ext ?? {},
          timestamp: Date.now(),
          direct: 'SEND',
        }
      },
      async sendMessage(msg) {
        if (nextSendError) {
          const err = nextSendError
          nextSendError = null
          throw err
        }
        return {
          ...msg,
          msgServerId: `srv_${++serverSeq}`,
          sendStatus: 'sent',
          timestamp: 1700000000000 + serverSeq * 1000,
        }
      },
      async getHistoryMessages() {
        return { items: historyItems, hasMore: false }
      },
      async sendMessageReadReceipts({ conversationId, messageIds }) {
        readReceiptCalls.push({ conversationId, messageIds })
      },
      async clearConversationUnreadMessageCount() {},
      async setConversationPinned() {},
      async deleteConversation() {},
      async removeHistoryMessages() {},
      async recallMessage() {},
    },
    contactManager: {
      async getContacts() {
        return [{ userId: 'alice', nickname: 'Alice' }]
      },
      async addContact() {},
      async deleteContact() {},
      async acceptContactInvite() {},
      async declineContactInvite() {},
    },
    groupManager: {
      async createGroup() {
        return { groupId: 'g_100' }
      },
      async getGroupInfo({ groupId }) {
        return { groupId, groupName: '研发群', owner: 'me', affiliationsCount: 2 }
      },
      async getGroupMemberList() {
        return {
          items: [
            { userId: 'me', role: 'owner' },
            { userId: 'alice', role: 'member' },
          ],
        }
      },
      async inviteUsersToGroup() {},
      async removeUsersFromGroup() {},
      async addGroupAdmin() {},
      async removeGroupAdmin() {},
      async changeGroupOwner() {},
      async leaveGroup() {},
      async destroyGroup() {},
    },
  }

  return {
    client,
    getHandlers: () => handlers,
    setNextSendError: (err: unknown) => {
      nextSendError = err
    },
    setHistoryItems: (items: SdkMessageLike[]) => {
      historyItems.length = 0
      historyItems.push(...items)
    },
    renewedTokens,
    readReceiptCalls,
  }
}

function makeTextDraft(conversationId: string, text: string): Message {
  const now = Date.now()
  return {
    messageId: '',
    localId: '',
    conversationId,
    conversationType: ConversationType.Single,
    from: 'me',
    to: conversationId,
    type: MessageType.Text,
    text,
    timestamp: now,
    localTimestamp: now,
    status: MessageStatus.Sending,
    direction: MessageDirection.Send,
    ext: {},
  }
}

describe('@emkit/core 数据层', () => {
  let kit: Kit
  let mock: ReturnType<typeof createMockSdkClient>

  beforeEach(async () => {
    kit = createKit()
    mock = createMockSdkClient()
    kit.setup(mock.client, {
      tokenProvider: async (uid) => `token_for_${uid}`,
    })
    await kit.login('me')
  })

  it('发送消息：先插入 sending 本地条目，确认后删除本地条目并替换为服务端 id（不重复且保留 localId 别名）', async () => {
    const snapshots: Array<readonly Message[]> = []
    kit.subscribeMessages(ConversationType.Single, 'peer_a', (msgs) => {
      snapshots.push(msgs)
    })

    const out = await kit.run(Ops.messageSend, {
      message: makeTextDraft('peer_a', 'hello'),
    })

    expect(out.message.status).toBe(MessageStatus.Sent)
    expect(out.message.messageId).toMatch(/^srv_/)
    expect(out.message.localId).toMatch(/^local_/)

    // 最终消息窗口只有一条，且通过 serverId 和 localId 别名都能查到
    const current = kit.getMessagesSnapshot(ConversationType.Single, 'peer_a')
    expect(current.length).toBe(1)
    expect(current[0].messageId).toBe(out.message.messageId)
    expect(kit.getMessageSnapshot(out.message.localId)?.messageId).toBe(out.message.messageId)

    // 订阅历史中先经历了 sending 状态，再过渡到 sent 状态
    expect(snapshots.some((s) => s.length === 1 && s[0].status === MessageStatus.Sending)).toBe(true)
    expect(snapshots[snapshots.length - 1][0].status).toBe(MessageStatus.Sent)
  })

  it('内容审核拒绝 MODERATION_001 抛出 contentRejected 并触发 feedback 事件', async () => {
    mock.setNextSendError({ code: 'MODERATION_001', message: 'blocked by moderation' })
    const feedbacks: unknown[] = []
    kit.events.on(EventNames.feedback, (p) => feedbacks.push(p))

    await expect(
      kit.run(Ops.messageSend, { message: makeTextDraft('peer_a', '123-456') })
    ).rejects.toMatchObject({
      code: 'contentRejected',
    })

    const msgs = kit.getMessagesSnapshot(ConversationType.Single, 'peer_a')
    expect(msgs.length).toBe(1)
    expect(msgs[0].status).toBe(MessageStatus.Failed)
    expect(feedbacks.length).toBe(1)
  })

  it('历史消息乱序返回时由数据层按服务端时间戳升序排列，且按主键幂等去重', async () => {
    mock.setHistoryItems([
      {
        msgServerId: 'm_3',
        from: 'peer_a',
        to: 'me',
        conversationId: 'peer_a',
        conversationType: 'singleChat',
        type: 'txt',
        body: { content: 'third' },
        timestamp: 3000,
        direct: 'RECEIVE',
      },
      {
        msgServerId: 'm_1',
        from: 'peer_a',
        to: 'me',
        conversationId: 'peer_a',
        conversationType: 'singleChat',
        type: 'txt',
        body: { content: 'first' },
        timestamp: 1000,
        direct: 'RECEIVE',
      },
      {
        msgServerId: 'm_2',
        from: 'me',
        to: 'peer_a',
        conversationId: 'peer_a',
        conversationType: 'singleChat',
        type: 'txt',
        body: { content: 'second' },
        timestamp: 2000,
        direct: 'SEND',
      },
    ])

    await kit.run(Ops.messageLoadHistory, {
      conversationId: 'peer_a',
      type: ConversationType.Single,
      limit: 20,
    })
    // 重复拉取同一页，验证幂等去重
    await kit.run(Ops.messageLoadHistory, {
      conversationId: 'peer_a',
      type: ConversationType.Single,
      limit: 20,
    })

    const msgs = kit.getMessagesSnapshot(ConversationType.Single, 'peer_a')
    expect(msgs.map((m) => m.messageId)).toEqual(['m_1', 'm_2', 'm_3'])
  })

  it('afterReceive 中间件可过滤或改写收到的消息', async () => {
    kit.messages.afterReceive((msg) => {
      if (msg.text === 'spam') return null
      return { ...msg, text: `[已审] ${msg.text}` }
    })

    await mock.getHandlers()?.onMessage?.({
      msgServerId: 'in_1',
      from: 'peer_b',
      to: 'me',
      conversationId: 'peer_b',
      conversationType: 'singleChat',
      type: 'txt',
      body: { content: 'spam' },
      timestamp: 1000,
      direct: 'RECEIVE',
    })
    await mock.getHandlers()?.onMessage?.({
      msgServerId: 'in_2',
      from: 'peer_b',
      to: 'me',
      conversationId: 'peer_b',
      conversationType: 'singleChat',
      type: 'txt',
      body: { content: 'hello' },
      timestamp: 2000,
      direct: 'RECEIVE',
    })

    const msgs = kit.getMessagesSnapshot(ConversationType.Single, 'peer_b')
    expect(msgs.length).toBe(1)
    expect(msgs[0].text).toBe('[已审] hello')
  })

  it('会话列表按置顶优先、最后消息时间倒序排列，且支持 override 输出写回数据层', async () => {
    const customConvs: Conversation[] = [
      {
        conversationId: 'c1',
        type: ConversationType.Single,
        unreadCount: 2,
        lastMessageAt: 1000,
        isPinned: false,
        isMuted: false,
      },
      {
        conversationId: 'c2',
        type: ConversationType.Single,
        unreadCount: 0,
        lastMessageAt: 500,
        isPinned: true,
        isMuted: false,
      },
      {
        conversationId: 'c3',
        type: ConversationType.Group,
        unreadCount: 5,
        lastMessageAt: 2000,
        isPinned: false,
        isMuted: true,
      },
    ]

    kit.override(Ops.conversationLoadList, async () => ({ items: customConvs }))
    await kit.run(Ops.conversationLoadList, {})

    // c2 置顶排第一，c3 时间新排第二，c1 排第三
    expect(kit.getConversationsSnapshot().map((c) => c.conversationId)).toEqual(['c2', 'c3', 'c1'])

    // 取消置顶后重新排序
    await kit.run(Ops.conversationSetPinned, {
      conversationId: 'c2',
      type: ConversationType.Single,
      pinned: false,
    })
    expect(kit.getConversationsSnapshot().map((c) => c.conversationId)).toEqual(['c3', 'c1', 'c2'])
  })

  it('连接事件、token 自动续期、好友申请去重与群组状态同步正常工作', async () => {
    const connStates: string[] = []
    kit.events.on(EventNames.connectionChanged, (p) => {
      connStates.push((p as { state: string }).state)
    })

    mock.getHandlers()?.onConnecting?.()
    mock.getHandlers()?.onConnected?.()
    mock.getHandlers()?.onDisconnected?.()
    expect(connStates).toEqual([
      ConnectionState.Connecting,
      ConnectionState.Connected,
      ConnectionState.Disconnected,
    ])

    // token 即将过期时自动调用 tokenProvider 续期
    await mock.getHandlers()?.onTokenWillExpire?.()
    expect(mock.renewedTokens).toEqual(['token_for_me'])

    // 同一人的多次好友申请只保留最新一条（兼容 easemob-websdk 5.x 的 message 字段与 userInfo）
    mock.getHandlers()?.onContactInvited?.({ from: 'bob', message: 'first', timestamp: 100 })
    mock.getHandlers()?.onContactInvited?.({
      from: 'bob',
      message: '你好，我是 Bob',
      timestamp: 200,
      userInfo: { userId: 'bob', nickname: 'Bob 昵称' },
    })
    const reqs = kit.getContactRequestsSnapshot()
    expect(reqs.length).toBe(1)
    expect(reqs[0].reason).toBe('你好，我是 Bob')
    expect(reqs[0].nickname).toBe('Bob 昵称')
    expect(reqs[0].status).toBe(ContactRequestStatus.Pending)

    await kit.run(Ops.contactAcceptRequest, { userId: 'bob' })
    expect(kit.getContactRequestsSnapshot()[0].status).toBe(ContactRequestStatus.Accepted)
    expect(kit.getContactsSnapshot().some((c) => c.userId === 'bob')).toBe(true)

    // 群组创建、成员加载、设管理员与转让群主
    const created = await kit.run(Ops.groupCreate, {
      name: '研发群',
      memberIds: ['alice'],
      allowMemberInvite: true,
    })
    expect(created.groupId).toBe('g_100')
    await kit.run(Ops.groupLoadMembers, { groupId: 'g_100' })
    await kit.run(Ops.groupSetAdmin, { groupId: 'g_100', userId: 'alice', admin: true })
    expect(
      kit.getGroupMembersSnapshot('g_100').find((m) => m.userId === 'alice')?.role
    ).toBe(GroupMemberRole.Admin)

    await kit.run(Ops.groupTransferOwner, { groupId: 'g_100', newOwnerId: 'alice' })
    expect(kit.getGroupSnapshot('g_100')?.ownerId).toBe('alice')
  })

  it('登出清空数据层内存数据，但保留宿主注册的 kit 事件监听', async () => {
    await kit.run(Ops.messageSend, { message: makeTextDraft('peer_x', 'hi') })
    expect(kit.getMessagesSnapshot(ConversationType.Single, 'peer_x').length).toBe(1)

    let eventHits = 0
    kit.events.on(EventNames.feedback, () => {
      eventHits += 1
    })

    await kit.logout()
    expect(kit.getMessagesSnapshot(ConversationType.Single, 'peer_x').length).toBe(0)
    expect(kit.getConversationsSnapshot().length).toBe(0)

    // 登出后宿主注册的监听仍然有效
    kit.events.emit(EventNames.feedback, { message: 'still alive' })
    expect(eventHits).toBe(1)
  })

  it('附件消息发送接入 onFileUploadProgress 实时回传进度并在确认后清理', async () => {
    // 构造支持手动触发 onFileUploadProgress 的 Mock SDK
    let triggerProgress: ((p: { loaded?: number; total?: number; percent?: number }) => void) | undefined
    let resolveSend: ((m: { msgServerId: string; timestamp: number }) => void) | undefined

    const progressClient: SdkClientLike = {
      async login() {},
      async logout() {},
      getCurrentUserId: () => 'me',
      chatManager: {
        createFileMessage: (params) => ({ ...params, type: 'file' }),
        sendMessage: (_msg, options) => {
          triggerProgress = options?.onFileUploadProgress
          return new Promise((resolve) => {
            resolveSend = resolve
          })
        },
      },
    }

    const progressKit = createKit()
    progressKit.setup(progressClient, { tokenProvider: async () => 'tk' })

    // 订阅指定 localId 的实时上传进度
    const localId = 'local_file_progress_1'
    const history: Array<number | undefined> = []
    const unsub = progressKit.subscribeMessageUploadProgress(localId, (pct) => {
      history.push(pct)
    })

    const sendPromise = progressKit.run(Ops.messageSend, {
      message: {
        messageId: '',
        localId,
        conversationId: 'peer_u',
        conversationType: ConversationType.Single,
        from: 'me',
        to: 'peer_u',
        type: MessageType.File,
        attachment: {
          localPath: 'blob:demo',
          fileName: 'spec.pdf',
          sizeBytes: 1000,
        },
        timestamp: Date.now(),
        localTimestamp: Date.now(),
        status: MessageStatus.Sending,
        direction: MessageDirection.Send,
        ext: {},
      },
    })

    // 触发 SDK onFileUploadProgress（按 Math.round((loaded / total) * 100) 计算）
    await Promise.resolve()
    triggerProgress?.({ loaded: 333, total: 1000 })
    expect(progressKit.getMessageUploadProgress(localId)).toBe(33)
    triggerProgress?.({ loaded: 860, total: 1000 })
    expect(progressKit.getMessageUploadProgress(localId)).toBe(86)

    // 模拟服务端确认后，进度表自动清空
    resolveSend?.({ msgServerId: 'srv_file_1', timestamp: Date.now() })
    await sendPromise
    expect(progressKit.getMessageUploadProgress(localId)).toBeUndefined()
    expect(history).toEqual([undefined, 0, 33, 86, undefined])

    unsub()
  })

  it('upsertUsers 与 fetchUserProfiles 支持 profileProvider 优先与 SDK 回退，并联动刷新会话与订阅者', async () => {
    const providerCalls: string[][] = []
    const sdkCalls: string[][] = []

    const profileClient: SdkClientLike = {
      async login() {},
      async logout() {},
      getCurrentUserId: () => 'u_self',
      userInfoManager: {
        async getUserInfoByUserId({ userIds }) {
          sdkCalls.push(userIds)
          return userIds.map((uid) => ({
            userId: uid,
            nickname: `SDK昵称_${uid}`,
            avatarUrl: `https://example.com/${uid}.png`,
          }))
        },
      },
    }

    const pKit = createKit()
    pKit.setup(profileClient, {
      tokenProvider: async () => 'tk',
      profileProvider: async (ids) => {
        providerCalls.push(ids)
        // 宿主仅返回 u_host，其余交由 SDK 兜底
        return ids.includes('u_host')
          ? [{ userId: 'u_host', nickname: '林晓晴', avatarUrl: 'https://example.com/host.png' }]
          : []
      },
    })

    const snapshots: Array<number> = []
    const unsubAll = pKit.subscribeUsers((map) => {
      snapshots.push(map.size)
    })

    // 批量拉取 u_host 与 u_sdk：前者由 profileProvider 提供，后者由 SDK 兜底
    await pKit.fetchUserProfiles(['u_host', 'u_sdk', 'u_host'])
    expect(providerCalls).toEqual([['u_host', 'u_sdk']])
    expect(sdkCalls).toEqual([['u_sdk']])
    expect(pKit.getUserSnapshot('u_host')?.nickname).toBe('林晓晴')
    expect(pKit.getUserSnapshot('u_sdk')?.nickname).toBe('SDK昵称_u_sdk')
    expect(snapshots[snapshots.length - 1]).toBe(2)

    // 已缓存的用户不会重复触发请求
    await pKit.fetchUserProfiles(['u_host', 'u_sdk'])
    expect(providerCalls).toHaveLength(1)
    expect(sdkCalls).toHaveLength(1)

    // upsertUsers 主动覆盖个人资料，实时通知单用户与全量订阅者
    let latestSelfNick = ''
    const unsubSelf = pKit.subscribeUser('u_self', (u) => {
      latestSelfNick = u?.nickname ?? ''
    })
    pKit.upsertUsers([{ userId: 'u_self', nickname: '陈宇轩', avatarUrl: 'https://example.com/self.png' }])
    expect(latestSelfNick).toBe('陈宇轩')
    expect(pKit.getUserSnapshot('u_self')?.avatarUrl).toBe('https://example.com/self.png')

    unsubSelf()
    unsubAll()
  })
})
