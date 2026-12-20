// @emkit/plugin-translate 单元测试：
// 覆盖插件安装、动作扩展、translateProvider 拦截接管、译文卡片渲染与收起、以及无 SDK 翻译服务时的优雅降级提示。

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import {
  ActionListIds,
  ChatPage,
  ConversationType,
  createBuiltinPlugins,
  createKit,
  createVueBuiltinUi,
  EventNames,
  MessageDirection,
  MessageLongPressActions,
  MessageStatus,
  MessageType,
  Ops,
  setBuiltinPluginsProvider,
  type Kit,
  type Message,
  type SdkClientLike,
} from '@emkit/vue'
import { createTranslatePlugin } from '../index'

/** 构造测试用消息 */
function makeMessage(overrides: Partial<Message> = {}): Message {
  const now = Date.now()
  return {
    messageId: '',
    localId: '',
    conversationId: 'alice',
    conversationType: ConversationType.Single,
    from: 'alice',
    to: 'me',
    type: MessageType.Text,
    text: 'Hello Easemob UIKit 5.x',
    timestamp: now,
    localTimestamp: now,
    status: MessageStatus.Received,
    direction: MessageDirection.Receive,
    ext: {},
    ...overrides,
  }
}

describe('@emkit/plugin-translate 独立插件', () => {
  beforeEach(() => {
    setBuiltinPluginsProvider(() => createBuiltinPlugins(createVueBuiltinUi()))
  })

  it('使用自定义 translateProvider 接管 Ops.messageTranslate，并在气泡下方渲染与收起译文卡片', async () => {
    const provider = vi.fn(async (text: string, targetLang: string) => `[${targetLang}] 你好，环信 UIKit 5.x (${text})`)
    const kit: Kit = createKit()
    kit.setup(null, {
      plugins: [
        createTranslatePlugin({
          defaultTargetLang: 'zh-Hans',
          translateProvider: provider,
        }),
      ],
    })

    expect(kit.loadedPlugins.has('plugin.translate')).toBe(true)

    const sent = await kit.run(Ops.messageSend, {
      message: makeMessage({ direction: MessageDirection.Send, from: 'me', to: 'alice' }),
    })

    const wrapper = mount(ChatPage, {
      props: {
        conversationId: 'alice',
        type: ConversationType.Single,
        kit,
      },
    })
    await nextTick()

    // 非文本消息不显示翻译动作
    const imgActions = kit.actions.get(ActionListIds.messageLongPress, {
      message: makeMessage({ messageId: 'm_img', type: MessageType.Image }),
      messageId: 'm_img',
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    expect(imgActions.find((a) => a.id === MessageLongPressActions.translate)?.visible).toBe(false)

    // 文本消息触发「翻译」动作
    const actions = kit.actions.get(ActionListIds.messageLongPress, {
      message: sent.message,
      messageId: sent.message.messageId,
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    const translateAct = actions.find((a) => a.id === MessageLongPressActions.translate)
    expect(translateAct?.visible).toBe(true)
    expect(translateAct?.label).toBe('翻译')
    await translateAct?.perform()
    await flushPromises()
    await nextTick()

    // 验证 provider 被调用且气泡下方展示译文卡片
    expect(provider).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-emk-translation-card]').exists()).toBe(true)
    expect(wrapper.find('[data-emk-translation-text]').text()).toContain('你好，环信 UIKit 5.x')
    expect(wrapper.find('[data-emk-translation-lang]').text()).toContain('简体中文')

    // 再次查看菜单文案应切换为「隐藏译文」
    const latestMsg = kit.getMessageSnapshot(sent.message.messageId)!
    const nextActions = kit.actions.get(ActionListIds.messageLongPress, {
      message: latestMsg,
      messageId: latestMsg.messageId,
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    expect(nextActions.find((a) => a.id === MessageLongPressActions.translate)?.label).toBe('隐藏译文')

    // 点击「收起」按钮后清除译文并隐藏卡片
    await wrapper.find('[data-emk-translation-collapse]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-emk-translation-card]').exists()).toBe(false)
    expect(kit.getMessageSnapshot(sent.message.messageId)?.translation).toBeUndefined()

    wrapper.unmount()
  })

  it('未传 translateProvider 时走环信 SDK 原生翻译，未开通服务报错时优雅触发 EventNames.feedback', async () => {
    // 1. 模拟未开通翻译服务（无 translateMessage 实现）触发 feedback 事件
    const kitNoSdk: Kit = createKit()
    kitNoSdk.setup(null, {
      plugins: [createTranslatePlugin({ defaultTargetLang: 'en' })],
    })
    const feedbacks: Array<Record<string, unknown>> = []
    kitNoSdk.events.on(EventNames.feedback, (p) => feedbacks.push(p as Record<string, unknown>))

    const sent = await kitNoSdk.run(Ops.messageSend, {
      message: makeMessage({ direction: MessageDirection.Send, from: 'me', to: 'alice', text: '测试原文' }),
    })
    const actions = kitNoSdk.actions.get(ActionListIds.messageLongPress, {
      message: sent.message,
      messageId: sent.message.messageId,
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    await actions.find((a) => a.id === MessageLongPressActions.translate)?.perform()
    await flushPromises()

    expect(feedbacks.length).toBe(1)
    expect(feedbacks[0].messageKey).toBe('translation.unavailable')

    // 2. 模拟 SDK 原生 translateMessage 正常返回译文
    const mockTranslateMessage = vi.fn(async () => ({
      translations: [{ to: 'en', text: 'Test original text' }],
    }))
    const mockClient = {
      chatManager: {
        translateMessage: mockTranslateMessage,
      },
    } as unknown as SdkClientLike

    const kitWithSdk: Kit = createKit()
    kitWithSdk.setup(mockClient, {
      plugins: [createTranslatePlugin({ defaultTargetLang: 'en' })],
    })
    const sent2 = await kitWithSdk.run(Ops.messageSend, {
      message: makeMessage({ direction: MessageDirection.Send, from: 'me', to: 'alice', text: '测试原文' }),
    })
    const actions2 = kitWithSdk.actions.get(ActionListIds.messageLongPress, {
      message: sent2.message,
      messageId: sent2.message.messageId,
      conversationId: 'alice',
      type: ConversationType.Single,
    })
    await actions2.find((a) => a.id === MessageLongPressActions.translate)?.perform()
    await flushPromises()

    expect(mockTranslateMessage).toHaveBeenCalledTimes(1)
    expect(kitWithSdk.getMessageSnapshot(sent2.message.messageId)?.translation?.translatedText).toBe(
      'Test original text'
    )
  })
})
