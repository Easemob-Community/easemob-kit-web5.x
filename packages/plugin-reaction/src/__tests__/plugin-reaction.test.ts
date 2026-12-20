// @emkit/plugin-reaction 单元测试：
// 覆盖插件安装、消息长按菜单扩展、气泡下方胶囊条渲染、快捷表情切换与回应成员详情弹窗。

import { describe, it, expect, beforeEach } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import {
  ActionListIds,
  ChatPage,
  ConversationType,
  createBuiltinPlugins,
  createKit,
  createVueBuiltinUi,
  MessageDirection,
  MessageLongPressActions,
  MessageStatus,
  MessageType,
  Ops,
  setBuiltinPluginsProvider,
  type Kit,
  type Message,
} from '@emkit/vue'
import { createReactionPlugin } from '../index'

/** 构造测试用文本消息 */
function makeTextMessage(overrides: Partial<Message> = {}): Message {
  const now = Date.now()
  return {
    messageId: '',
    localId: '',
    conversationId: 'alice',
    conversationType: ConversationType.Single,
    from: 'me',
    to: 'alice',
    type: MessageType.Text,
    text: '测试表情回应消息',
    timestamp: now,
    localTimestamp: now,
    status: MessageStatus.Sent,
    direction: MessageDirection.Send,
    ext: {},
    ...overrides,
  }
}

describe('@emkit/plugin-reaction 独立插件', () => {
  let kit: Kit

  beforeEach(() => {
    setBuiltinPluginsProvider(() => createBuiltinPlugins(createVueBuiltinUi()))
    kit = createKit()
    kit.setup(null, {
      plugins: [createReactionPlugin({ quickEmojis: ['👍', '❤️', '🔥'] })],
    })
  })

  it('正确安装插件并扩展 message.longPress 的 reaction 动作', () => {
    expect(kit.loadedPlugins.has('plugin.reaction')).toBe(true)
    const msg = makeTextMessage({ messageId: 'm_r1', localId: 'm_r1' })
    const actions = kit.actions.get(ActionListIds.messageLongPress, {
      message: msg,
      messageId: msg.messageId,
      conversationId: msg.conversationId,
      type: msg.conversationType,
    })
    const reactionAct = actions.find((a) => a.id === MessageLongPressActions.reaction)
    expect(reactionAct).toBeDefined()
    expect(reactionAct?.label).toBe('表情回应')
    expect(reactionAct?.visible).toBe(true)
  })

  it('点击菜单动作弹出快捷表情选择器，点击添加/取消回应并展示胶囊高亮与详情弹窗', async () => {
    const sent = await kit.run(Ops.messageSend, { message: makeTextMessage() })

    const wrapper = mount(ChatPage, {
      props: {
        conversationId: 'alice',
        type: ConversationType.Single,
        kit,
      },
    })
    await nextTick()

    // 1. 触发消息菜单的「表情回应」动作，展开快捷表情选择器
    const actions = kit.actions.get(ActionListIds.messageLongPress, {
      message: sent.message,
      messageId: sent.message.messageId,
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    await actions.find((a) => a.id === MessageLongPressActions.reaction)?.perform()
    await nextTick()

    expect(wrapper.find('[data-emk-reaction-picker]').exists()).toBe(true)
    expect(wrapper.findAll('[data-emk-reaction-emoji]').length).toBe(3)

    // 2. 点击「👍」添加表情回应，渲染己方高亮胶囊
    await wrapper.find('[data-emk-reaction-emoji="👍"]').trigger('click')
    await flushPromises()
    await nextTick()

    const pill = wrapper.find('[data-emk-reaction-pill="👍"]')
    expect(pill.exists()).toBe(true)
    expect(pill.attributes('data-emk-reaction-self')).toBe('true')
    expect(pill.text()).toContain('1')

    // 3. 点击「详情」按钮打开回应成员详情弹窗，调用 Ops.messageReactionDetail
    await wrapper.find('[data-emk-reaction-detail-trigger]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(wrapper.find('[data-emk-reaction-detail-modal]').exists()).toBe(true)
    expect(wrapper.findAll('[data-emk-reaction-user]').length).toBeGreaterThan(0)
    await wrapper.find('[data-emk-reaction-detail-close]').trigger('click')
    await nextTick()

    // 4. 再次点击「👍」胶囊取消回应，胶囊条消失
    await wrapper.find('[data-emk-reaction-pill="👍"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(wrapper.find('[data-emk-reaction-pill="👍"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
