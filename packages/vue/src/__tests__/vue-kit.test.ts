// @emkit/vue 组件与交互集成测试：覆盖加号分页网格、ActionSheet 插槽、KitHost 双布局、
// 流程步骤页面（含 popstate 返回）以及聊天页收发与位置气泡渲染。

import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import {
  ActionListIds,
  ActionSheet,
  ChatPage,
  ComposerPlusActions,
  ConversationType,
  createKit,
  createVueNavAdapter,
  EventNames,
  EXAMPLE_LOCATION,
  FlowNames,
  KitHost,
  MessageBubble,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
  PlusPanel,
  registerVuePages,
  type Kit,
} from '../index'

describe('@emkit/vue 一期组件与交互', () => {
  let kit: Kit

  beforeEach(() => {
    kit = createKit()
    kit.setup(null)
    registerVuePages(kit)
  })

  it('PlusPanel 默认 4x2 分页：9 个按钮分为 2 页，支持扩展自定义按钮、切页与后续期提示', async () => {
    const unavailable: unknown[] = []
    kit.events.on(EventNames.featureUnavailable, (p) => unavailable.push(p))

    const wrapper = mount(PlusPanel, {
      props: { kit },
      slots: {
        header: '<div class="custom-header">自定义头部</div>',
      },
    })

    // 自定义 header 插槽生效
    expect(wrapper.find('.custom-header').text()).toBe('自定义头部')
    // 第 1 页 8 个按钮，共 2 个页码圆点
    expect(wrapper.findAll('.emk-plus-item').length).toBe(8)
    const dots = wrapper.findAll('.emk-plus-dot')
    expect(dots.length).toBe(2)

    // 切到第 2 页看到第 9 个按钮（视频通话）
    await dots[1].trigger('click')
    expect(wrapper.findAll('.emk-plus-item').length).toBe(1)
    expect(wrapper.find(`[data-plus-action="${ComposerPlusActions.callVideo}"]`).exists()).toBe(true)

    // 点击后续期按钮触发 feature.unavailable
    await wrapper.find(`[data-plus-action="${ComposerPlusActions.callVideo}"]`).trigger('click')
    expect(unavailable.length).toBe(1)

    // 宿主扩展自定义按钮（红包）
    let redPacketClicked = false
    kit.actions.extend(ActionListIds.composerPlus, (list) => [
      ...list,
      {
        id: 'custom.redPacket',
        label: '红包',
        perform() {
          redPacketClicked = true
        },
      },
    ])
    const wrapper2 = mount(PlusPanel, { props: { kit } })
    await wrapper2.findAll('.emk-plus-dot')[1].trigger('click')
    await wrapper2.find('[data-plus-action="custom.redPacket"]').trigger('click')
    expect(redPacketClicked).toBe(true)
  })

  it('ActionSheet 支持 header/item/footer 插槽、过滤隐藏项并执行 action.perform()', async () => {
    let executed = false
    const wrapper = mount(ActionSheet, {
      props: {
        presenter: 'sheet',
        actions: [
          {
            id: 'a1',
            label: '置顶',
            perform() {
              executed = true
            },
          },
          {
            id: 'a2',
            label: '隐藏项',
            visible: false,
            perform() {},
          },
        ],
      },
      slots: {
        header: '<span class="slot-h">更多操作</span>',
        footer: '<span class="slot-f">底部扩展</span>',
      },
    })

    expect(wrapper.find('.slot-h').text()).toBe('更多操作')
    expect(wrapper.find('.slot-f').text()).toBe('底部扩展')
    expect(wrapper.findAll('.emk-action-item').length).toBe(1)

    await wrapper.find('[data-action-id="a1"]').trigger('click')
    expect(executed).toBe(true)
    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('KitHost 支持桌面端三栏与移动端单栏双布局，并托管 contact.addFlow 步骤页', async () => {
    // 预置一个会话
    kit.override(Ops.conversationLoadList, async () => ({
      items: [
        {
          conversationId: 'alice',
          type: ConversationType.Single,
          unreadCount: 1,
          lastMessageAt: 1000,
          isPinned: false,
          isMuted: false,
          name: 'Alice',
        },
      ],
    }))

    // 桌面端三栏布局：选中会话后展示中间聊天区与右侧资料栏
    const desktopWrapper = mount(KitHost, {
      props: { kit, layout: 'desktop' },
    })
    await flushPromises()
    expect(desktopWrapper.attributes('data-emk-layout')).toBe('desktop')
    // 桌面端应渲染左侧 56px 深色 Rail
    expect(desktopWrapper.find('[data-emk-rail]').exists()).toBe(true)
    await desktopWrapper.find('[data-conversation-id="alice"]').trigger('click')
    await flushPromises()
    // 桌面端点击会话直接更新中栏聊天区，默认折叠右侧资料栏，不弹出全屏 chat 遮盖层
    expect(desktopWrapper.find('[data-emk-frame-type="chat"]').exists()).toBe(false)
    expect(desktopWrapper.find('[data-emk-page="chat"]').exists()).toBe(true)
    expect(desktopWrapper.find('[data-emk-desktop-composer]').exists()).toBe(true)
    expect(desktopWrapper.find('[data-emk-sidebar]').exists()).toBe(false)

    // 点击“聊天信息”按钮按需展开右侧资料栏
    await desktopWrapper.find('[data-emk-sidebar-toggle]').trigger('click')
    await flushPromises()
    expect(desktopWrapper.find('[data-emk-sidebar]').exists()).toBe(true)

    // 点击左侧 Rail 顶部个人头像触发 open-profile 事件
    await desktopWrapper.find('[data-emk-open-profile]').trigger('click')
    expect(desktopWrapper.emitted('open-profile')).toBeTruthy()

    // 在 KitHost 中发起 contact.addFlow，通过真实 RequestComposePage 步骤页提交
    const sentRequests: Array<{ userId: string; reason?: string }> = []
    kit.override(Ops.contactSendRequest, async (input) => {
      sentRequests.push(input)
    })

    const flowPromise = kit.runFlow(FlowNames.contactAddFlow, { userId: 'bob' })
    await flushPromises()
    expect(desktopWrapper.find('[data-emk-page="requestCompose"]').exists()).toBe(true)

    await desktopWrapper.find('[data-emk-page="requestCompose"] textarea').setValue('你好 Bob')
    await desktopWrapper.find('[data-emk-step-confirm]').trigger('click')
    const outcome = await flowPromise
    await flushPromises()

    expect(outcome.kind).toBe('completed')
    expect(sentRequests).toEqual([{ userId: 'bob', reason: '你好 Bob' }])
    expect(desktopWrapper.find('[data-emk-page="requestCompose"]').exists()).toBe(false)
    desktopWrapper.unmount()

    // 移动端单栏模式
    const mobileWrapper = mount(KitHost, {
      props: { kit, layout: 'mobile', autoLoad: false },
    })
    expect(mobileWrapper.attributes('data-emk-layout')).toBe('mobile')
    expect(mobileWrapper.find('.emk-mobile-tabs').exists()).toBe(true)
    mobileWrapper.unmount()
  })

  it('VueNavAdapter 在栈顶有页面时将浏览器 popstate 转为 back', async () => {
    const adapter = createVueNavAdapter()
    adapter.installPopstate()

    const resultPromise = adapter.push({ type: 'requestCompose' })
    expect(adapter.state.frames.length).toBe(1)

    window.dispatchEvent(new PopStateEvent('popstate'))
    const res = await resultPromise
    expect(res).toEqual({ kind: 'back' })
    expect(adapter.state.frames.length).toBe(0)

    adapter.uninstallPopstate()
  })

  it('ChatPage 发送文本消息后实时渲染气泡，LocationBubble 点击触发 feature.custom', async () => {
    const chatWrapper = mount(ChatPage, {
      props: {
        kit,
        conversationId: 'peer_1',
        type: ConversationType.Single,
      },
    })

    await chatWrapper.find('[data-emk-composer-input]').setValue('你好 Vue UIKit')
    await chatWrapper.find('[data-emk-send-btn]').trigger('click')
    await flushPromises()

    expect(chatWrapper.text()).toContain('你好 Vue UIKit')
    chatWrapper.unmount()

    // 位置消息气泡渲染与点击
    const customEvents: unknown[] = []
    kit.events.on(EventNames.featureCustom, (p) => customEvents.push(p))

    const locWrapper = mount(MessageBubble, {
      props: {
        kit,
        message: {
          messageId: 'm_loc_1',
          localId: 'm_loc_1',
          conversationId: 'peer_1',
          conversationType: ConversationType.Single,
          from: 'me',
          to: 'peer_1',
          type: MessageType.Location,
          location: EXAMPLE_LOCATION,
          timestamp: Date.now(),
          localTimestamp: Date.now(),
          status: MessageStatus.Sent,
          direction: MessageDirection.Send,
          ext: {},
        },
      },
    })

    await locWrapper.find('[data-emk-msg-type="location"]').trigger('click')
    expect(customEvents.length).toBe(1)
  })

  it('通讯录点击加好友按钮可搜索用户并完成 contact.addFlow 申请流程', async () => {
    const sent: Array<{ userId: string; reason?: string }> = []
    kit.override(Ops.contactSendRequest, async (input) => {
      sent.push(input)
    })

    const wrapper = mount(KitHost, {
      props: { kit, layout: 'desktop', autoLoad: false },
    })
    await flushPromises()

    // 点击左侧 Rail 的通讯录图标（第 2 个按钮）
    const railBtns = wrapper.findAll('.emk-rail-btn')
    await railBtns[1].trigger('click')
    await flushPromises()

    // 点击通讯录里的“加好友”按钮
    await wrapper.find('[data-emk-add-friend]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-emk-page="newChat"]').exists()).toBe(true)

    // 搜索用户 charlie 并点击加好友
    await wrapper.find('[data-emk-search-user-input]').setValue('charlie')
    await wrapper.find('[data-emk-search-user-btn]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-emk-row-add-friend]').trigger('click')
    await flushPromises()

    // 弹出附言填写页并提交
    expect(wrapper.find('[data-emk-page="requestCompose"]').exists()).toBe(true)
    await wrapper.find('[data-emk-page="requestCompose"] textarea').setValue('交个朋友')
    await wrapper.find('[data-emk-step-confirm]').trigger('click')
    await flushPromises()

    expect(sent).toEqual([{ userId: 'charlie', reason: '交个朋友' }])
    wrapper.unmount()
  })
})
