// @emkit/plugin-thread 单元测试：
// 覆盖插件安装、群消息/群详情动作扩展、气泡下方翡翠绿话题入口条、话题列表页与话题聊天页交互。

import { describe, it, expect, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import {
  ActionListIds,
  ConversationType,
  createBuiltinPlugins,
  createKit,
  createVueBuiltinUi,
  EventNames,
  GroupDetailActionsActions,
  Intents,
  MessageBubble,
  MessageDirection,
  MessageLongPressActions,
  MessageStatus,
  MessageType,
  Ops,
  PageIds,
  setBuiltinPluginsProvider,
  type Kit,
  type Message,
} from '@emkit/vue'
import { createThreadPlugin, ThreadChatPage, ThreadListPage } from '../index'

/** 构造测试用消息 */
function makeMessage(overrides: Partial<Message> = {}): Message {
  const now = Date.now()
  return {
    messageId: 'm_g1',
    localId: 'm_g1',
    conversationId: 'group_dev',
    conversationType: ConversationType.Group,
    from: 'alice',
    to: 'group_dev',
    type: MessageType.Text,
    text: '讨论一下二期外部插件架构设计',
    timestamp: now,
    localTimestamp: now,
    status: MessageStatus.Received,
    direction: MessageDirection.Receive,
    ext: {},
    ...overrides,
  }
}

describe('@emkit/plugin-thread 独立插件', () => {
  let kit: Kit

  beforeEach(() => {
    setBuiltinPluginsProvider(() => createBuiltinPlugins(createVueBuiltinUi()))
    kit = createKit()
    kit.setup(null, {
      plugins: [createThreadPlugin()],
    })
  })

  it('正确安装插件、注册 threadList/threadChat 页面并按会话类型控制菜单可见性', () => {
    expect(kit.loadedPlugins.has('plugin.thread')).toBe(true)
    expect(kit.pages.resolve(PageIds.threadList)).toBe(ThreadListPage)
    expect(kit.pages.resolve(PageIds.threadChat)).toBe(ThreadChatPage)

    // 群聊消息展示「发起话题」
    const groupMsg = makeMessage()
    const groupActions = kit.actions.get(ActionListIds.messageLongPress, {
      message: groupMsg,
      messageId: groupMsg.messageId,
      conversationId: groupMsg.conversationId,
      type: ConversationType.Group,
    })
    const groupThreadAct = groupActions.find((a) => a.id === MessageLongPressActions.thread)
    expect(groupThreadAct?.visible).toBe(true)
    expect(groupThreadAct?.label).toBe('发起话题')

    // 单聊消息自动隐藏话题动作
    const singleMsg = makeMessage({
      conversationId: 'alice',
      conversationType: ConversationType.Single,
    })
    const singleActions = kit.actions.get(ActionListIds.messageLongPress, {
      message: singleMsg,
      messageId: singleMsg.messageId,
      conversationId: singleMsg.conversationId,
      type: ConversationType.Single,
    })
    expect(singleActions.find((a) => a.id === MessageLongPressActions.thread)?.visible).toBe(false)

    // 群详情动作列表包含「群话题」入口
    const detailActions = kit.actions.get(ActionListIds.groupDetailActions, { groupId: 'group_dev' })
    const detailThreadAct = detailActions.find((a) => a.id === GroupDetailActionsActions.thread)
    expect(detailThreadAct?.visible).toBe(true)
    expect(detailThreadAct?.label).toBe('群话题')
  })

  it('气泡下方插槽渲染翡翠绿话题入口条，点击发出 Intents.messageThreadTap', async () => {
    const tapped: unknown[] = []
    kit.intents.bind(Intents.messageThreadTap, (payload) => {
      tapped.push(payload)
    })

    const msgWithThread = makeMessage({
      threadInfo: {
        threadId: 'th_101',
        threadName: '架构评审',
        parentId: 'group_dev',
        messageId: 'm_g1',
        messageCount: 5,
        memberCount: 3,
        createdAt: Date.now(),
      },
    })

    const wrapper = mount(MessageBubble, {
      props: { message: msgWithThread, kit },
    })

    const entry = wrapper.find('[data-emk-thread-entry]')
    expect(entry.exists()).toBe(true)
    expect(entry.text()).toContain('架构评审')
    expect(entry.text()).toContain('5 条回复')

    await entry.trigger('click')
    expect(tapped).toEqual([
      {
        groupId: 'group_dev',
        threadId: 'th_101',
        messageId: 'm_g1',
      },
    ])
    wrapper.unmount()
  })

  it('ThreadListPage 展示群话题列表，ThreadChatPage 支持发送回复以及退出/解散话题', async () => {
    const created = await kit.run(Ops.threadCreate, {
      groupId: 'group_dev',
      messageId: 'm_g1',
      name: '前端联调话题',
    })
    const threadId = created.thread.threadId

    // 1. ThreadListPage 拉取并展示该话题，点击触发 messageThreadTap
    const tapped: unknown[] = []
    kit.intents.bind(Intents.messageThreadTap, (p) => tapped.push(p))

    const listWrapper = mount(ThreadListPage, {
      props: { groupId: 'group_dev', kit },
    })
    await flushPromises()
    await nextTick()

    const item = listWrapper.find(`[data-emk-thread-item="${threadId}"]`)
    expect(item.exists()).toBe(true)
    expect(item.text()).toContain('前端联调话题')
    await item.trigger('click')
    expect(tapped.length).toBe(1)
    listWrapper.unmount()

    // 2. ThreadChatPage 加载话题详情、发送回复、退出与解散
    const feedbacks: unknown[] = []
    kit.events.on(EventNames.feedback, (p) => feedbacks.push(p))

    const chatWrapper = mount(ThreadChatPage, {
      props: { groupId: 'group_dev', threadId, messageId: 'm_g1', kit },
    })
    await flushPromises()
    await nextTick()

    expect(chatWrapper.find('[data-emk-thread-title]').text()).toContain('前端联调话题')

    // 发送一条话题回复
    await chatWrapper.find('[data-emk-thread-input]').setValue('收到，我来跟进 Web 端实现')
    await chatWrapper.find('[data-emk-thread-send]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(chatWrapper.findAll('[data-emk-thread-msg]').length).toBe(1)
    expect(chatWrapper.text()).toContain('收到，我来跟进 Web 端实现')

    // 点击退出与解散按钮，触发 feedback 与 back 事件
    await chatWrapper.find('[data-emk-thread-leave]').trigger('click')
    await flushPromises()
    await chatWrapper.find('[data-emk-thread-destroy]').trigger('click')
    await flushPromises()

    expect(feedbacks.length).toBe(2)
    expect(chatWrapper.emitted('back')?.length).toBe(2)
    expect(kit.getThreads('group_dev').length).toBe(0)
    chatWrapper.unmount()
  })
})
