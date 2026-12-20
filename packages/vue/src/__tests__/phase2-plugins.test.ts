// @emkit/vue 二期插槽叠加与 5 个内置消息高阶插件单元测试：
// 覆盖多插件插槽叠加渲染、引用回复、消息编辑、消息置顶、多选与合并转发、消息举报。

import { describe, it, expect, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import {
  ActionListIds,
  ChatPage,
  CombineBubble,
  CombineDetailPage,
  ConversationType,
  createKit,
  createVueBuiltinUi,
  createBuiltinPlugins,
  EventNames,
  ForwardTargetPage,
  MessageBubble,
  MessageDirection,
  MessageLongPressActions,
  MessageStatus,
  MessageType,
  Ops,
  PinnedMessagesPage,
  ReportMessagePage,
  setBuiltinPluginsProvider,
  SlotIds,
  type Kit,
  type Message,
} from '../index'

/** 构造测试用消息对象 */
function createTestMessage(overrides: Partial<Message> = {}): Message {
  const now = Date.now()
  return {
    messageId: 'm_1',
    localId: 'm_1',
    conversationId: 'alice',
    conversationType: ConversationType.Single,
    from: 'me',
    to: 'alice',
    type: MessageType.Text,
    text: '原始测试消息',
    timestamp: now,
    localTimestamp: now,
    status: MessageStatus.Sent,
    direction: MessageDirection.Send,
    ext: {},
    ...overrides,
  }
}

describe('@emkit/vue 二期多插槽与 5 个内置插件', () => {
  let kit: Kit

  beforeEach(() => {
    setBuiltinPluginsProvider(() => createBuiltinPlugins(createVueBuiltinUi()))
    kit = createKit()
    kit.setup(null)
  })

  it('多插槽叠加渲染：同一 slotId 注册多个插件组件时按序全部渲染、互不覆盖', () => {
    const PluginBadgeA = defineComponent({
      render: () => h('span', { 'data-test-slot': 'plugin-a' }, '回应插件'),
    })
    const PluginBadgeB = defineComponent({
      render: () => h('span', { 'data-test-slot': 'plugin-b' }, '翻译插件'),
    })

    kit.slots.register(SlotIds.messageBubbleBottom, () => PluginBadgeA)
    kit.slots.register(SlotIds.messageBubbleBottom, () => PluginBadgeB)

    const wrapper = mount(MessageBubble, {
      props: {
        message: createTestMessage(),
        kit,
      },
    })

    expect(wrapper.find('[data-test-slot="plugin-a"]').exists()).toBe(true)
    expect(wrapper.find('[data-test-slot="plugin-b"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('builtin.quote：点击引用在 composer.top 展示预览条，发送后写入 ext.msgQuote 并在气泡顶部渲染引用块', async () => {
    const first = await kit.run(Ops.messageSend, {
      message: createTestMessage({ messageId: '', localId: '', text: '被引用原文' }),
    })

    const wrapper = mount(ChatPage, {
      props: {
        conversationId: 'alice',
        type: ConversationType.Single,
        kit,
      },
    })
    await nextTick()

    // 触发消息菜单的「引用」动作
    const actions = kit.actions.get(ActionListIds.messageLongPress, {
      message: first.message,
      messageId: first.message.messageId,
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    const replyAction = actions.find((a) => a.id === MessageLongPressActions.reply)
    expect(replyAction).toBeDefined()
    await replyAction?.perform()
    await nextTick()

    // composer.top 展示引用预览条
    expect(wrapper.find('[data-emk-quote-bar]').exists()).toBe(true)
    expect(wrapper.find('[data-emk-quote-bar]').text()).toContain('被引用原文')

    // 输入并发送新消息
    await wrapper.find('[data-emk-composer-input]').setValue('回复你的消息')
    await wrapper.find('[data-emk-send-btn]').trigger('click')
    await nextTick()
    await nextTick()

    // 新消息写入 ext.msgQuote，气泡上方展示引用块且预览条已自动清空
    const allMsgs = kit.getMessagesSnapshot(ConversationType.Single, 'alice')
    const replyMsg = allMsgs[allMsgs.length - 1]
    expect(replyMsg.quote?.msgId).toBe(first.message.messageId)
    expect(replyMsg.ext.msgQuote).toContain('被引用原文')
    expect(wrapper.find('[data-emk-quote-bar]').exists()).toBe(false)
    expect(wrapper.find('[data-emk-quote-block]').exists()).toBe(true)

    // 点击引用块触发滚动高亮原消息
    await wrapper.find('[data-emk-quote-block]').trigger('click')
    await nextTick()
    expect(wrapper.find(`[data-message-id="${first.message.messageId}"][data-emk-highlighted="true"]`).exists()).toBe(
      true
    )

    wrapper.unmount()
  })

  it('builtin.edit：己方文本消息可编辑并在气泡状态区展示「已编辑」标注', async () => {
    const sent = await kit.run(Ops.messageSend, {
      message: createTestMessage({ messageId: '', localId: '', text: '错别字消息' }),
    })

    const wrapper = mount(ChatPage, {
      props: {
        conversationId: 'alice',
        type: ConversationType.Single,
        kit,
      },
    })
    await nextTick()

    // 触发「编辑」动作
    const actions = kit.actions.get(ActionListIds.messageLongPress, {
      message: sent.message,
      messageId: sent.message.messageId,
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    const editAction = actions.find((a) => a.id === MessageLongPressActions.edit)
    expect(editAction?.visible).toBe(true)
    await editAction?.perform()
    await nextTick()

    expect(wrapper.find('[data-emk-edit-bar]').exists()).toBe(true)
    await wrapper.find('[data-emk-edit-input]').setValue('修正后的消息')
    await wrapper.find('[data-emk-edit-save]').trigger('click')
    await nextTick()
    await nextTick()

    expect(kit.getMessageSnapshot(sent.message.messageId)?.text).toBe('修正后的消息')
    expect(wrapper.find('[data-emk-edited-badge]').text()).toBe('已编辑')
    wrapper.unmount()
  })

  it('builtin.pin：置顶消息后 chat.banner 展示置顶横幅，PinnedMessagesPage 支持取消置顶', async () => {
    const sent = await kit.run(Ops.messageSend, {
      message: createTestMessage({ messageId: '', localId: '', text: '群公告置顶内容' }),
    })

    const chatWrapper = mount(ChatPage, {
      props: {
        conversationId: 'alice',
        type: ConversationType.Single,
        kit,
      },
    })
    await nextTick()

    // 通过 builtin.pin 接管的置顶动作置顶消息
    const actions = kit.actions.get(ActionListIds.messageLongPress, {
      message: sent.message,
      messageId: sent.message.messageId,
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    const pinAction = actions.find((a) => a.id === MessageLongPressActions.pin)
    await pinAction?.perform()
    await nextTick()

    expect(chatWrapper.find('[data-emk-pinned-banner]').exists()).toBe(true)
    expect(chatWrapper.find('[data-emk-pinned-banner]').text()).toContain('群公告置顶内容')
    expect(chatWrapper.find('[data-emk-pinned-banner]').text()).toContain('共 1 条')

    // 打开 PinnedMessagesPage 并取消置顶
    const pinnedWrapper = mount(PinnedMessagesPage, {
      props: {
        conversationId: 'alice',
        type: ConversationType.Single,
        kit,
      },
    })
    await nextTick()
    expect(pinnedWrapper.findAll('[data-pinned-id]').length).toBe(1)
    await pinnedWrapper.find('[data-emk-unpin-btn]').trigger('click')
    await nextTick()
    expect(kit.getPinnedMessages('alice').length).toBe(0)

    pinnedWrapper.unmount()
    chatWrapper.unmount()
  })

  it('builtin.forward 与多选：支持进入多选态、展示底部多选栏、合并卡片渲染与详情展开', async () => {
    const m1 = await kit.run(Ops.messageSend, {
      message: createTestMessage({ messageId: '', localId: '', text: '第一条' }),
    })
    const m2 = await kit.run(Ops.messageSend, {
      message: createTestMessage({ messageId: '', localId: '', text: '第二条' }),
    })

    const chatWrapper = mount(ChatPage, {
      props: {
        conversationId: 'alice',
        type: ConversationType.Single,
        kit,
      },
    })
    await nextTick()

    // 触发多选动作
    const actions = kit.actions.get(ActionListIds.messageLongPress, {
      message: m1.message,
      messageId: m1.message.messageId,
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    await actions.find((a) => a.id === MessageLongPressActions.multiSelect)?.perform()
    await nextTick()

    expect(chatWrapper.find('[data-emk-multiselect-bar]').exists()).toBe(true)
    expect(chatWrapper.findAll('[data-emk-msg-checkbox]').length).toBe(2)

    // 合并转发并渲染 CombineBubble 与 CombineDetailPage
    const combined = await kit.run(Ops.messageForwardCombine, {
      messageIds: [m1.message.messageId, m2.message.messageId],
      targets: [{ conversationId: 'bob', type: ConversationType.Single }],
      title: '测试聊天记录',
      summary: 'me: 第一条\nme: 第二条',
    })
    const combineMsg = combined.messages[0]

    const bubbleWrapper = mount(CombineBubble, {
      props: { message: combineMsg, kit },
    })
    expect(bubbleWrapper.text()).toContain('测试聊天记录')
    expect(bubbleWrapper.text()).toContain('聊天记录')

    const detailWrapper = mount(CombineDetailPage, {
      props: { messageId: combineMsg.messageId, kit },
    })
    await flushPromises()
    expect(detailWrapper.findAll('[data-emk-combine-item]').length).toBe(2)

    // ForwardTargetPage 选择好友并返回 targets
    const targetWrapper = mount(ForwardTargetPage, {
      props: { mode: 'combine', kit },
    })
    expect(targetWrapper.find('[data-emk-page="forwardTarget"]').exists()).toBe(true)

    targetWrapper.unmount()
    detailWrapper.unmount()
    bubbleWrapper.unmount()
    chatWrapper.unmount()
  })

  it('builtin.report：ReportMessagePage 提交举报类别与说明，并验证 feedback 事件', async () => {
    const feedbacks: unknown[] = []
    kit.events.on(EventNames.feedback, (p) => feedbacks.push(p))

    const wrapper = mount(ReportMessagePage, {
      props: { messageId: 'm_99' },
    })
    await wrapper.find('[data-report-tag="欺诈钓鱼"]').trigger('click')
    await wrapper.find('[data-emk-report-reason]').setValue('可疑钓鱼链接')
    await wrapper.find('[data-emk-report-submit]').trigger('click')

    const emitted = wrapper.emitted('complete')
    expect(emitted).toBeTruthy()
    expect(emitted?.[0]?.[0]).toEqual({ tag: '欺诈钓鱼', reason: '可疑钓鱼链接' })

    await kit.run(Ops.messageReport, {
      messageId: 'm_99',
      tag: '欺诈钓鱼',
      reason: '可疑钓鱼链接',
    })
    expect(feedbacks.length).toBe(1)
    wrapper.unmount()
  })
})
