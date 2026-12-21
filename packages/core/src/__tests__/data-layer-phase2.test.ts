// @emkit/core 二期数据层与高阶消息 Op 单元测试：
// 覆盖编辑、置顶、转发/合并转发、举报、表情回应、翻译、群话题及 5 个内置插件。

import { describe, it, expect, beforeEach } from 'vitest'
import {
  createKit,
  Ops,
  EventNames,
  BuiltinPluginIds,
  ConversationType,
  MessageType,
  MessageStatus,
  MessageDirection,
  EmKitError,
  formatMessagePreview,
  parseQuoteFromExt,
  type Kit,
  type Message,
  type PinnedMessageInfo,
  type ChatThreadInfo,
  type SdkClientLike,
  type SdkEventHandlersLike,
  type SdkMessageLike,
} from '../index'

/** 构造支持二期全部 SDK 5.x 能力的 Mock 客户端 */
function createPhase2MockSdk() {
  let handlers: SdkEventHandlersLike | null = null
  let threadHandlers: Record<string, (e: Record<string, unknown>) => void> | null = null
  let seq = 0
  let translateError: Error | null = null
  const pinnedStore = new Map<string, Array<{ messageId: string; conversationId: string; operatorId: string; pinnedAt: number }>>()
  const combineRemoteStore = new Map<string, SdkMessageLike[]>()

  const client: SdkClientLike = {
    async login() {},
    async logout() {},
    getCurrentUserId: () => 'me',
    addEventHandler(_id, h) {
      handlers = h
    },
    removeEventHandler() {
      handlers = null
    },
    chatManager: {
      createTextMessage({ conversationId, conversationType, content, ext }) {
        return {
          msgLocalId: `loc_${++seq}`,
          from: 'me',
          to: conversationId,
          conversationId,
          conversationType,
          type: 'text',
          body: { content },
          ext: ext ?? {},
          timestamp: 1700000000000 + seq * 1000,
          direct: 'SEND',
        }
      },
      createCombineMessage({ conversationId, conversationType, title, summary, compatibleText, messageList, ext }) {
        const url = `https://mock.combine/${++seq}`
        combineRemoteStore.set(url, [...messageList])
        return {
          msgLocalId: `loc_combine_${seq}`,
          from: 'me',
          to: conversationId,
          conversationId,
          conversationType,
          type: 'combine',
          body: { title, summary, compatibleText, url, secret: 'sec_1' },
          ext: ext ?? {},
          timestamp: 1700000000000 + seq * 1000,
          direct: 'SEND',
        }
      },
      async sendMessage(msg) {
        return {
          ...msg,
          msgServerId: `srv_${++seq}`,
          sendStatus: 'sent',
          timestamp: 1700000000000 + seq * 1000,
        }
      },
      async modifyMessage({ messageId, conversationId, conversationType, message }) {
        return {
          msgServerId: messageId,
          conversationId,
          conversationType,
          type: message.type,
          body: message.body,
          ext: message.ext,
          modifiedInfo: {
            operatorId: 'me',
            operationCount: 1,
            operationTime: 1700009999000,
          },
        }
      },
      async pinMessage({ conversationId, messageId }) {
        const list = pinnedStore.get(conversationId) ?? []
        pinnedStore.set(conversationId, [
          { messageId, conversationId, operatorId: 'me', pinnedAt: 1700005555000 },
          ...list.filter((i) => i.messageId !== messageId),
        ])
      },
      async unpinMessage({ conversationId, messageId }) {
        const list = pinnedStore.get(conversationId) ?? []
        pinnedStore.set(
          conversationId,
          list.filter((i) => i.messageId !== messageId)
        )
      },
      async getPinnedMessageList({ conversationId }) {
        return { items: pinnedStore.get(conversationId) ?? [] }
      },
      async downloadAndParseCombineMessage({ url }) {
        return url ? combineRemoteStore.get(url) ?? [] : []
      },
      async addReaction() {},
      async removeReaction() {},
      async getReactionList({ messageId }) {
        const ids = Array.isArray(messageId) ? messageId : [messageId]
        return ids.map((id) => ({
          messageId: id,
          reactions: [{ reaction: '👍', count: 2, isAddedBySelf: true, userIds: ['me', 'alice'] }],
        }))
      },
      async getReactionDetail() {
        return {
          reactionUsers: [{ userId: 'me' }, { userId: 'alice' }],
          cursor: 'next_cur',
          hasMore: true,
        }
      },
      async translateMessage({ targetLanguages }) {
        if (translateError) throw translateError
        return {
          translations: [{ to: targetLanguages[0] ?? 'en', text: 'Hello World' }],
        }
      },
    },
    chatThreadManager: {
      addEventHandler(_id, h) {
        threadHandlers = h as Record<string, (e: Record<string, unknown>) => void>
      },
      removeEventHandler() {
        threadHandlers = null
      },
      async createChatThread({ parentId, name, messageId }) {
        return { chatThreadId: `th_${parentId}_${messageId}_${name.length}` }
      },
      async getChatThreadList({ parentId }) {
        return {
          items: [
            {
              chatThreadId: 'th_1',
              parentId,
              name: '架构讨论',
              messageId: 'm_1',
              messageCount: 3,
              memberCount: 2,
              createdAt: 1700001000000,
            },
          ],
          cursor: '',
        }
      },
      async getChatThreadInfo({ chatThreadId }) {
        return {
          chatThreadId,
          parentId: 'g_1',
          name: '详情话题',
          messageId: 'm_1',
          messageCount: 5,
          memberCount: 4,
          createdAt: 1700001000000,
        }
      },
      async updateChatThreadName() {},
      async leaveChatThread() {},
      async destroyChatThread() {},
    },
  }

  return {
    client,
    getHandlers: () => handlers,
    getThreadHandlers: () => threadHandlers,
    setTranslateError(err: Error | null) {
      translateError = err
    },
  }
}

/** 构造测试用文本消息 */
function makeTextMsg(conversationId: string, text: string, type = ConversationType.Single): Message {
  const now = Date.now()
  return {
    messageId: '',
    localId: '',
    conversationId,
    conversationType: type,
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

describe('@emkit/core 二期数据层与高阶 Op', () => {
  let kit: Kit
  let mock: ReturnType<typeof createPhase2MockSdk>

  beforeEach(() => {
    kit = createKit()
    mock = createPhase2MockSdk()
    kit.setup(mock.client, { tokenProvider: async () => 'tok' })
  })

  it('默认加载全部 5 个二期内置插件，且消息预览支持 [聊天记录] 与 ext.msgQuote 解析', () => {
    expect(kit.loadedPlugins.has(BuiltinPluginIds.quote)).toBe(true)
    expect(kit.loadedPlugins.has(BuiltinPluginIds.edit)).toBe(true)
    expect(kit.loadedPlugins.has(BuiltinPluginIds.pin)).toBe(true)
    expect(kit.loadedPlugins.has(BuiltinPluginIds.forward)).toBe(true)
    expect(kit.loadedPlugins.has(BuiltinPluginIds.report)).toBe(true)

    // 合并转发消息摘要固定返回 [聊天记录]
    const combineMsg: Message = {
      ...makeTextMsg('u2', ''),
      type: MessageType.Combine,
      combine: { title: '群聊记录', summary: 'a: hi' },
    }
    expect(formatMessagePreview(combineMsg)).toBe('[聊天记录]')

    // 同时支持对象与 JSON 字符串两种 msgQuote 扩展格式
    const parsedFromJson = parseQuoteFromExt({
      msgQuote: JSON.stringify({
        msgId: 'm_10',
        msgSender: 'alice',
        msgType: 'text',
        msgPreview: '原始消息',
      }),
    })
    expect(parsedFromJson).toEqual({
      msgId: 'm_10',
      msgSender: 'alice',
      msgType: MessageType.Text,
      msgPreview: '原始消息',
    })
  })

  it('消息编辑：Ops.messageEdit 更新数据层并派发 message.edited，且支持对端实时编辑同步', async () => {
    const sent = await kit.run(Ops.messageSend, { message: makeTextMsg('alice', '旧文本') })
    const editedEvents: unknown[] = []
    kit.events.on(EventNames.messageEdited, (p) => editedEvents.push(p))

    const res = await kit.run(Ops.messageEdit, {
      messageId: sent.message.messageId,
      text: '新文本',
    })
    expect(res.message.text).toBe('新文本')
    expect(res.message.isEdited).toBe(true)
    expect(kit.getMessageSnapshot(sent.message.messageId)?.text).toBe('新文本')
    expect(editedEvents.length).toBe(1)

    // 对端通过 onMessageUpdated 推送编辑事件
    mock.getHandlers()?.onMessageUpdated?.({
      messageId: sent.message.messageId,
      conversationId: 'alice',
      conversationType: 'singleChat',
      message: {
        body: { content: '二次编辑文本' },
        modifiedInfo: { operationTime: 1700012345000 },
      },
    })
    expect(kit.getMessageSnapshot(sent.message.messageId)?.text).toBe('二次编辑文本')
    expect(editedEvents.length).toBe(2)
  })

  it('消息置顶：pin / unpin / loadPinned 实时更新置顶表、消息 isPinned 与订阅回调', async () => {
    const sent = await kit.run(Ops.messageSend, { message: makeTextMsg('alice', '重要通知') })
    const snapshots: Array<readonly PinnedMessageInfo[]> = []
    const unsub = kit.subscribePinnedMessages('alice', (list) => snapshots.push(list))

    await kit.run(Ops.messagePin, { messageId: sent.message.messageId })
    expect(kit.getPinnedMessages('alice').length).toBe(1)
    expect(kit.getMessageSnapshot(sent.message.messageId)?.isPinned).toBe(true)

    await kit.run(Ops.messageUnpin, { messageId: sent.message.messageId })
    expect(kit.getPinnedMessages('alice').length).toBe(0)
    expect(kit.getMessageSnapshot(sent.message.messageId)?.isPinned).toBe(false)

    // 对端通过 onPinnedMessageChanged 推送置顶
    mock.getHandlers()?.onPinnedMessageChanged?.({
      conversationId: 'alice',
      conversationType: 'singleChat',
      messageId: sent.message.messageId,
      operation: 'pin',
      operatorId: 'alice',
      pinTime: 1700008888000,
    })
    expect(kit.getPinnedMessages('alice')[0]?.operatorId).toBe('alice')
    expect(snapshots.length).toBeGreaterThanOrEqual(4)
    unsub()
  })

  it('消息转发与合并转发：支持逐条转发、合并转发及下载解析子消息列表', async () => {
    const m1 = await kit.run(Ops.messageSend, { message: makeTextMsg('alice', '消息1') })
    const m2 = await kit.run(Ops.messageSend, { message: makeTextMsg('alice', '消息2') })

    // 逐条转发到 bob
    const fwd = await kit.run(Ops.messageForward, {
      messageIds: [m1.message.messageId, m2.message.messageId],
      targets: [{ conversationId: 'bob', type: ConversationType.Single }],
    })
    expect(fwd.messages.length).toBe(2)
    expect(kit.getMessagesSnapshot(ConversationType.Single, 'bob').length).toBe(2)

    // 合并转发到 charlie 并解析子消息
    const combined = await kit.run(Ops.messageForwardCombine, {
      messageIds: [m1.message.messageId, m2.message.messageId],
      targets: [{ conversationId: 'charlie', type: ConversationType.Single }],
      title: '与 alice 的聊天记录',
      summary: 'me: 消息1\nme: 消息2',
    })
    expect(combined.messages.length).toBe(1)
    expect(combined.messages[0].type).toBe(MessageType.Combine)

    const downloaded = await kit.run(Ops.messageDownloadCombine, {
      messageId: combined.messages[0].messageId,
    })
    expect(downloaded.messages.length).toBe(2)
    expect(downloaded.messages[0].text).toBe('消息1')
  })

  it('消息举报：默认不调用 SDK，仅派发清晰 feedback 提示宿主通过 override 对接业务 AppServer', async () => {
    // 收集默认实现派发的 feedback 事件
    const feedbacks: Array<{ kind?: string; messageKey?: string; message?: string }> = []
    kit.events.on(EventNames.feedback, (p) => {
      feedbacks.push((p ?? {}) as { kind?: string; messageKey?: string; message?: string })
    })
    // 调用默认 message.report Op，应仅派发说明环信 5.x 不支持客户端举报的提示事件
    await kit.run(Ops.messageReport, { messageId: 'm_1', tag: '垃圾广告', reason: '广告链接' })
    expect(feedbacks.length).toBe(1)
    expect(feedbacks[0]?.kind).toBe('info')
    expect(feedbacks[0]?.messageKey).toBe('message.report.unsupportedInSdk')
    expect(feedbacks[0]?.message).toContain('override(Ops.messageReport)')
    expect(feedbacks[0]?.message).toContain('AppServer')

    // 宿主通过 override(Ops.messageReport) 接管并对接业务 AppServer 后，不再触发默认提示
    const reported: unknown[] = []
    kit.override(Ops.messageReport, async (inp) => {
      reported.push(inp)
    })
    await kit.run(Ops.messageReport, { messageId: 'm_2', tag: '欺诈钓鱼' })
    expect(reported).toEqual([{ messageId: 'm_2', tag: '欺诈钓鱼' }])
    expect(feedbacks.length).toBe(1)
  })

  it('消息 Reaction 与翻译：支持添加/移除/查询/详情、译文缓存与错误透出', async () => {
    const sent = await kit.run(Ops.messageSend, { message: makeTextMsg('alice', '你好世界') })

    // Reaction 增删与查询
    await kit.run(Ops.messageReactionAdd, { messageId: sent.message.messageId, reaction: '🔥' })
    expect(kit.getMessageSnapshot(sent.message.messageId)?.reactions?.[0]?.reaction).toBe('🔥')

    await kit.run(Ops.messageReactionRemove, { messageId: sent.message.messageId, reaction: '🔥' })
    expect(kit.getMessageSnapshot(sent.message.messageId)?.reactions?.length ?? 0).toBe(0)

    const listRes = await kit.run(Ops.messageReactionList, {
      messageIds: [sent.message.messageId],
      type: ConversationType.Single,
    })
    expect(listRes.items[0]?.reaction).toBe('👍')

    const detailRes = await kit.run(Ops.messageReactionDetail, {
      messageId: sent.message.messageId,
      reaction: '👍',
      limit: 20,
    })
    expect(detailRes.userIds).toEqual(['me', 'alice'])
    expect(detailRes.nextCursor).toBe('next_cur')

    // 翻译成功并写入消息译文缓存
    const tr = await kit.run(Ops.messageTranslate, {
      messageId: sent.message.messageId,
      targetLanguages: ['en'],
    })
    expect(tr.result.translatedText).toBe('Hello World')
    expect(kit.getMessageSnapshot(sent.message.messageId)?.translation?.translatedText).toBe('Hello World')

    // 翻译失败透出 EmKitError 便于插件降级
    mock.setTranslateError(new Error('quota exceeded'))
    await expect(
      kit.run(Ops.messageTranslate, {
        messageId: sent.message.messageId,
        targetLanguages: ['ja'],
      })
    ).rejects.toBeInstanceOf(EmKitError)
  })

  it('群话题：支持 create / loadList / fetchDetail / updateName / destroy 与实时事件同步', async () => {
    const groupMsg = await kit.run(Ops.messageSend, {
      message: makeTextMsg('g_1', '根消息', ConversationType.Group),
    })
    const snapshots: Array<readonly ChatThreadInfo[]> = []
    const unsub = kit.subscribeThreads('g_1', (items) => snapshots.push(items))

    const created = await kit.run(Ops.threadCreate, {
      groupId: 'g_1',
      messageId: groupMsg.message.messageId,
      name: '需求评审',
    })
    expect(kit.getThreads('g_1').length).toBe(1)
    expect(kit.getMessageSnapshot(groupMsg.message.messageId)?.threadInfo?.threadName).toBe('需求评审')

    await kit.run(Ops.threadUpdateName, {
      threadId: created.thread.threadId,
      name: '需求评审 v2',
    })
    expect(kit.getThreads('g_1')[0]?.threadName).toBe('需求评审 v2')

    const listRes = await kit.run(Ops.threadLoadList, { groupId: 'g_1', limit: 20 })
    expect(listRes.items.length).toBe(1)

    const detailRes = await kit.run(Ops.threadFetchDetail, { threadId: created.thread.threadId })
    expect(detailRes.thread.threadId).toBe(created.thread.threadId)

    await kit.run(Ops.threadDestroy, { threadId: created.thread.threadId })
    expect(kit.getThreads('g_1').some((t) => t.threadId === created.thread.threadId)).toBe(false)
    expect(snapshots.length).toBeGreaterThanOrEqual(3)
    unsub()
  })
})
