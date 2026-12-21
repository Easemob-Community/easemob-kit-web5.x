// @emkit/vue 组件与交互集成测试：覆盖加号分页网格、ActionSheet 插槽、KitHost 双布局、
// 流程步骤页面（含 popstate 返回）以及聊天页收发与位置气泡渲染。

import { describe, it, expect, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import {
  ActionListIds,
  ActionSheet,
  ChatPage,
  ComposerPlusActions,
  ContactsPage,
  ConversationListPage,
  ConversationType,
  createKit,
  createVueNavAdapter,
  EmAvatar,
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
  calcVoiceWidthPx,
  formatFileSize,
  formatMessageTimeGroup,
  formatVideoDuration,
  getFileBadgeInfo,
  shouldShowTimeDivider,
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

  it('时间分组格式化与 5 分钟间隔判定：覆盖今天/昨天/一周内/更早及 ChatPage 居中时间条', async () => {
    // 固定基准时间：2026-12-20 15:30:00（星期日）
    const now = new Date(2026, 11, 20, 15, 30, 0).getTime()
    // 今天 HH:mm
    const todayTs = new Date(2026, 11, 20, 9, 5, 0).getTime()
    expect(formatMessageTimeGroup(todayTs, now)).toBe('09:05')
    // 昨天 昨天 HH:mm
    const yesterdayTs = new Date(2026, 11, 19, 21, 18, 0).getTime()
    expect(formatMessageTimeGroup(yesterdayTs, now)).toBe('昨天 21:18')
    // 一周内（3 天前 2026-12-17 星期四）星期X HH:mm
    const inWeekTs = new Date(2026, 11, 17, 14, 2, 0).getTime()
    expect(formatMessageTimeGroup(inWeekTs, now)).toBe('星期四 14:02')
    // 更早（10 天前 2026-12-10）M月d日 HH:mm
    const earlierTs = new Date(2026, 11, 10, 8, 45, 0).getTime()
    expect(formatMessageTimeGroup(earlierTs, now)).toBe('12月10日 08:45')

    // 5 分钟阈值判断
    expect(shouldShowTimeDivider(todayTs)).toBe(true)
    expect(shouldShowTimeDivider(todayTs + 3 * 60 * 1000, todayTs)).toBe(false)
    expect(shouldShowTimeDivider(todayTs + 6 * 60 * 1000, todayTs)).toBe(true)

    // ChatPage 渲染 3 条消息：前两条间隔 2 分钟合并为 1 条时间头，第 3 条间隔 8 分钟再显示 1 条时间头
    const t0 = now - 20 * 60 * 1000
    kit.override(Ops.messageLoadHistory, async () => ({
      items: [
        {
          messageId: 'm_t1',
          localId: 'm_t1',
          conversationId: 'peer_time',
          conversationType: ConversationType.Single,
          from: 'peer_time',
          to: 'me',
          type: MessageType.Text,
          text: '第一条',
          timestamp: t0,
          localTimestamp: t0,
          status: MessageStatus.Received,
          direction: MessageDirection.Receive,
          ext: {},
        },
        {
          messageId: 'm_t2',
          localId: 'm_t2',
          conversationId: 'peer_time',
          conversationType: ConversationType.Single,
          from: 'me',
          to: 'peer_time',
          type: MessageType.Text,
          text: '两分钟后',
          timestamp: t0 + 2 * 60 * 1000,
          localTimestamp: t0 + 2 * 60 * 1000,
          status: MessageStatus.Sent,
          direction: MessageDirection.Send,
          ext: {},
        },
        {
          messageId: 'm_t3',
          localId: 'm_t3',
          conversationId: 'peer_time',
          conversationType: ConversationType.Single,
          from: 'peer_time',
          to: 'me',
          type: MessageType.Text,
          text: '八分钟后',
          timestamp: t0 + 10 * 60 * 1000,
          localTimestamp: t0 + 10 * 60 * 1000,
          status: MessageStatus.Received,
          direction: MessageDirection.Receive,
          ext: {},
        },
      ],
      hasMore: false,
    }))

    const chatWrapper = mount(ChatPage, {
      props: { kit, conversationId: 'peer_time', type: ConversationType.Single },
    })
    await flushPromises()
    expect(chatWrapper.findAll('[data-emk-time-divider]').length).toBe(2)
    chatWrapper.unmount()
  })

  it('微信风富媒体气泡：纯净图片全屏预览、视频时长与播放弹窗、文件卡片与语音声波动画', async () => {
    // 1. 纯净圆角图片气泡：无外框标记 + 点击弹出全屏大图预览
    const imgWrapper = mount(MessageBubble, {
      props: {
        kit,
        message: {
          messageId: 'm_img_1',
          localId: 'm_img_1',
          conversationId: 'peer_1',
          conversationType: ConversationType.Single,
          from: 'me',
          to: 'peer_1',
          type: MessageType.Image,
          attachment: {
            remoteUrl: 'https://example.com/photo.jpg',
            thumbnailUrl: 'https://example.com/photo-thumb.jpg',
            fileName: 'photo.jpg',
          },
          timestamp: Date.now(),
          localTimestamp: Date.now(),
          status: MessageStatus.Sent,
          direction: MessageDirection.Send,
          ext: {},
        },
      },
    })
    expect(imgWrapper.find('[data-emk-frameless="true"]').exists()).toBe(true)
    await imgWrapper.find('[data-emk-image-trigger]').trigger('click')
    await flushPromises()
    expect(document.body.querySelector('[data-emk-image-lightbox]')).not.toBeNull()
    ;(document.body.querySelector('[data-emk-lightbox-close]') as HTMLButtonElement | null)?.click()
    await flushPromises()
    expect(document.body.querySelector('[data-emk-image-lightbox]')).toBeNull()
    imgWrapper.unmount()

    // 2. 微信风视频气泡：M:SS 格式化时长 + 点击弹出 <video controls autoplay> 模态窗
    expect(formatVideoDuration(5000)).toBe('0:05')
    expect(formatVideoDuration(83000)).toBe('1:23')
    const vidWrapper = mount(MessageBubble, {
      props: {
        kit,
        message: {
          messageId: 'm_vid_1',
          localId: 'm_vid_1',
          conversationId: 'peer_1',
          conversationType: ConversationType.Single,
          from: 'me',
          to: 'peer_1',
          type: MessageType.Video,
          attachment: {
            remoteUrl: 'https://example.com/demo.mp4',
            thumbnailUrl: 'https://example.com/demo-cover.jpg',
            fileName: 'demo.mp4',
            durationMs: 65000,
          },
          timestamp: Date.now(),
          localTimestamp: Date.now(),
          status: MessageStatus.Sent,
          direction: MessageDirection.Send,
          ext: {},
        },
      },
    })
    expect(vidWrapper.find('[data-emk-frameless="true"]').exists()).toBe(true)
    expect(vidWrapper.find('[data-emk-video-duration]').text()).toBe('1:05')
    await vidWrapper.find('[data-emk-video-trigger]').trigger('click')
    await flushPromises()
    const videoPlayer = document.body.querySelector('[data-emk-video-player]') as HTMLVideoElement | null
    expect(videoPlayer).not.toBeNull()
    expect(videoPlayer?.hasAttribute('controls')).toBe(true)
    expect(videoPlayer?.hasAttribute('autoplay')).toBe(true)
    ;(document.body.querySelector('[data-emk-lightbox-close]') as HTMLButtonElement | null)?.click()
    await flushPromises()
    vidWrapper.unmount()

    // 3. 微信风文件卡片：大小格式化（B / KB / M）与扩展名着色
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(2048)).toBe('2.0 KB')
    expect(formatFileSize(3 * 1024 * 1024)).toBe('3.0 M')
    expect(getFileBadgeInfo('设计规范.pdf').color).toBe('#E5484D')
    expect(getFileBadgeInfo('需求文档.docx').color).toBe('#2B6DE9')
    const fileWrapper = mount(MessageBubble, {
      props: {
        kit,
        message: {
          messageId: 'm_file_1',
          localId: 'm_file_1',
          conversationId: 'peer_1',
          conversationType: ConversationType.Single,
          from: 'peer_1',
          to: 'me',
          type: MessageType.File,
          attachment: {
            remoteUrl: 'https://example.com/report.pdf',
            fileName: '2026年度技术架构评审报告.pdf',
            sizeBytes: 2.5 * 1024 * 1024,
          },
          timestamp: Date.now(),
          localTimestamp: Date.now(),
          status: MessageStatus.Received,
          direction: MessageDirection.Receive,
          ext: {},
        },
      },
    })
    expect(fileWrapper.find('[data-emk-frameless="true"]').exists()).toBe(true)
    expect(fileWrapper.find('[data-emk-file-name]').text()).toBe('2026年度技术架构评审报告.pdf')
    expect(fileWrapper.find('[data-emk-file-size]').text()).toBe('2.5 M')
    fileWrapper.unmount()

    // 4. 微信风语音条：弹性宽度 + 三道声波 SVG + 点击触发律动动画、再点击停止
    expect(calcVoiceWidthPx(3000)).toBeGreaterThanOrEqual(76)
    expect(calcVoiceWidthPx(30000)).toBeGreaterThan(calcVoiceWidthPx(3000))
    const voiceWrapper = mount(MessageBubble, {
      props: {
        kit,
        message: {
          messageId: 'm_voice_1',
          localId: 'm_voice_1',
          conversationId: 'peer_1',
          conversationType: ConversationType.Single,
          from: 'me',
          to: 'peer_1',
          type: MessageType.Voice,
          attachment: {
            durationMs: 3000,
          },
          timestamp: Date.now(),
          localTimestamp: Date.now(),
          status: MessageStatus.Sent,
          direction: MessageDirection.Send,
          ext: {},
        },
      },
    })
    const voiceBtn = voiceWrapper.find('[data-emk-voice-trigger]')
    expect(voiceBtn.find('[data-emk-voice-duration]').text()).toBe('3"')
    expect(voiceBtn.find('.emk-voice-wave--self').exists()).toBe(true)
    expect(voiceBtn.classes()).not.toContain('is-playing')
    // 点击开始播放并启动声波动画
    await voiceBtn.trigger('click')
    expect(voiceBtn.classes()).toContain('is-playing')
    // 再次点击停止动画
    await voiceBtn.trigger('click')
    expect(voiceBtn.classes()).not.toContain('is-playing')
    voiceWrapper.unmount()
  })

  it('底部输入栏统一 emoji/加号图标尺寸且不展示语音发送按钮，移动与桌面模式均采用多行底对齐 textarea', async () => {
    // 移动端模式验证
    const mobileChat = mount(ChatPage, {
      props: { kit, conversationId: 'peer_input', type: ConversationType.Single, desktop: false },
    })
    const mobileRow = mobileChat.find('[data-emk-composer-row]')
    expect(mobileRow.exists()).toBe(true)
    expect(mobileRow.find('textarea[data-emk-composer-input]').exists()).toBe(true)
    // Web 端不支持语音发送，仅保留 emoji 与加号两个统一尺寸图标按钮
    const mobileIcons = mobileRow.findAll('.emk-composer-icon-btn')
    expect(mobileIcons.length).toBe(2)
    expect(mobileRow.find('[data-emk-voice-toggle]').exists()).toBe(false)
    expect(mobileRow.find('[data-emk-emoji-toggle] .emk-composer-icon-svg').exists()).toBe(true)
    expect(mobileRow.find('[data-emk-plus-toggle] .emk-composer-icon-svg').exists()).toBe(true)

    // 点击 emoji 图标打开快捷表情并插入草稿
    await mobileRow.find('[data-emk-emoji-toggle]').trigger('click')
    expect(mobileChat.find('[data-emk-emoji-panel]').exists()).toBe(true)
    await mobileChat.find('.emk-emoji-item').trigger('click')
    expect((mobileRow.find('textarea[data-emk-composer-input]').element as HTMLTextAreaElement).value.length).toBeGreaterThan(0)
    mobileChat.unmount()

    // 桌面端模式验证
    const desktopChat = mount(ChatPage, {
      props: { kit, conversationId: 'peer_input', type: ConversationType.Single, desktop: true },
    })
    const desktopRow = desktopChat.find('[data-emk-composer-row]')
    expect(desktopRow.exists()).toBe(true)
    expect(desktopRow.find('textarea[data-emk-composer-input]').exists()).toBe(true)
    expect(desktopRow.findAll('.emk-composer-icon-btn').length).toBe(2)
    expect(desktopRow.find('[data-emk-voice-toggle]').exists()).toBe(false)
    desktopChat.unmount()
  })

  it('文件卡片区分收发方文案，且四类附件消息实时渲染发送上传进度', async () => {
    // 构造可手动推送 onFileUploadProgress 的 Mock SDK 客户端
    const progressCallbacks = new Map<string, (p: { loaded: number; total: number }) => void>()
    const resolvers = new Map<string, (ack: { msgServerId: string; timestamp: number }) => void>()
    let seq = 0

    const mockKit = createKit()
    mockKit.setup(
      {
        async login() {},
        async logout() {},
        getCurrentUserId: () => 'me',
        chatManager: {
          createImageMessage: (p) => ({ ...p, type: 'img' }),
          createVideoMessage: (p) => ({ ...p, type: 'video' }),
          createFileMessage: (p) => ({ ...p, type: 'file' }),
          createVoiceMessage: (p) => ({ ...p, type: 'audio' }),
          sendMessage: (msg, options) => {
            const key = `${msg.type}_${++seq}`
            if (options?.onFileUploadProgress) {
              progressCallbacks.set(key, options.onFileUploadProgress as (p: { loaded: number; total: number }) => void)
            }
            return new Promise((resolve) => {
              resolvers.set(key, resolve)
            })
          },
        },
      },
      { tokenProvider: async () => 'tk' }
    )
    registerVuePages(mockKit)

    // 1. 接收方文件卡片：初始显示“点击下载”，点击下载后切换为“已下载”
    const recvFileWrapper = mount(MessageBubble, {
      props: {
        kit: mockKit,
        message: {
          messageId: 'm_recv_file',
          localId: 'm_recv_file',
          conversationId: 'peer_1',
          conversationType: ConversationType.Single,
          from: 'peer_1',
          to: 'me',
          type: MessageType.File,
          attachment: {
            remoteUrl: 'blob:recv-report',
            fileName: '产品方案.pdf',
            sizeBytes: 1024 * 1024,
          },
          timestamp: Date.now(),
          localTimestamp: Date.now(),
          status: MessageStatus.Received,
          direction: MessageDirection.Receive,
          ext: {},
        },
      },
    })
    expect(recvFileWrapper.find('[data-emk-file-status]').text()).toBe('点击下载')
    await recvFileWrapper.find('[data-emk-file-trigger]').trigger('click')
    await flushPromises()
    expect(recvFileWrapper.find('[data-emk-file-status]').text()).toBe('已下载')
    recvFileWrapper.unmount()

    // 2. 发送方图片/视频/文件/语音四类附件消息实时渲染上传进度
    const chatWrapper = mount(ChatPage, {
      props: { kit: mockKit, conversationId: 'peer_up', type: ConversationType.Single },
    })

    const now = Date.now()
    const sendImg = mockKit.run(Ops.messageSend, {
      message: {
        messageId: '',
        localId: 'up_img_1',
        conversationId: 'peer_up',
        conversationType: ConversationType.Single,
        from: 'me',
        to: 'peer_up',
        type: MessageType.Image,
        attachment: { localPath: 'blob:img1', fileName: 'pic.png', sizeBytes: 1000 },
        timestamp: now,
        localTimestamp: now,
        status: MessageStatus.Sending,
        direction: MessageDirection.Send,
        ext: {},
      },
    })
    const sendVid = mockKit.run(Ops.messageSend, {
      message: {
        messageId: '',
        localId: 'up_vid_1',
        conversationId: 'peer_up',
        conversationType: ConversationType.Single,
        from: 'me',
        to: 'peer_up',
        type: MessageType.Video,
        attachment: { localPath: 'blob:vid1', fileName: 'clip.mp4', durationMs: 8000, sizeBytes: 2000 },
        timestamp: now + 1,
        localTimestamp: now + 1,
        status: MessageStatus.Sending,
        direction: MessageDirection.Send,
        ext: {},
      },
    })
    const sendFile = mockKit.run(Ops.messageSend, {
      message: {
        messageId: '',
        localId: 'up_file_1',
        conversationId: 'peer_up',
        conversationType: ConversationType.Single,
        from: 'me',
        to: 'peer_up',
        type: MessageType.File,
        attachment: { localPath: 'blob:file1', fileName: '合同.docx', sizeBytes: 4096 },
        timestamp: now + 2,
        localTimestamp: now + 2,
        status: MessageStatus.Sending,
        direction: MessageDirection.Send,
        ext: {},
      },
    })
    const sendVoice = mockKit.run(Ops.messageSend, {
      message: {
        messageId: '',
        localId: 'up_voice_1',
        conversationId: 'peer_up',
        conversationType: ConversationType.Single,
        from: 'me',
        to: 'peer_up',
        type: MessageType.Voice,
        attachment: { localPath: 'blob:voice1', durationMs: 5000, sizeBytes: 800 },
        timestamp: now + 3,
        localTimestamp: now + 3,
        status: MessageStatus.Sending,
        direction: MessageDirection.Send,
        ext: {},
      },
    })

    await flushPromises()

    // 分别推进 4 种附件消息的上传进度
    progressCallbacks.get('img_1')?.({ loaded: 42, total: 100 })
    progressCallbacks.get('video_2')?.({ loaded: 67, total: 100 })
    progressCallbacks.get('file_3')?.({ loaded: 55, total: 100 })
    progressCallbacks.get('audio_4')?.({ loaded: 80, total: 100 })
    await flushPromises()

    // 校验 4 种附件消息上传中 UI 文案与进度元素
    expect(chatWrapper.find('[data-emk-image-upload-progress]').text()).toContain('上传 42%')
    expect(chatWrapper.find('[data-emk-video-upload-progress] [data-emk-video-progress]').text()).toBe('67%')
    expect(chatWrapper.find('[data-emk-file-status]').text()).toBe('上传中 55%')
    expect(chatWrapper.find('[data-emk-file-progress]').exists()).toBe(true)
    expect(chatWrapper.find('[data-emk-voice-upload-progress]').text()).toContain('上传中 80%')

    // 全部发送完成后：文件卡片切换为“已上传”，图片/语音上传中提示消失
    resolvers.get('img_1')?.({ msgServerId: 'srv_img_1', timestamp: now })
    resolvers.get('video_2')?.({ msgServerId: 'srv_vid_1', timestamp: now + 1 })
    resolvers.get('file_3')?.({ msgServerId: 'srv_file_1', timestamp: now + 2 })
    resolvers.get('audio_4')?.({ msgServerId: 'srv_voice_1', timestamp: now + 3 })
    await Promise.all([sendImg, sendVid, sendFile, sendVoice])
    await flushPromises()

    expect(chatWrapper.find('[data-emk-image-upload-progress]').exists()).toBe(false)
    expect(chatWrapper.find('[data-emk-file-status]').text()).toBe('已上传')
    expect(chatWrapper.find('[data-emk-file-progress]').exists()).toBe(false)
    expect(chatWrapper.find('[data-emk-voice-upload-progress]').exists()).toBe(false)

    chatWrapper.unmount()
  })

  it('ContactsPage 支持中文拼音 A-Z/# 分组、右侧字母索引条拖动高亮与中央气泡提示', async () => {
    // 通过 override 注入中英文与数字混合好友数据，由数据层自动写回状态
    kit.override(Ops.contactLoadList, async () => ({
      items: [
        { userId: 'u_z', nickname: '张伟' },
        { userId: 'u_l', nickname: '林知夏' },
        { userId: 'u_c', nickname: '陈小明' },
        { userId: 'u_num', nickname: '10086客服' },
      ],
    }))

    // 挂载通讯录页（自动触发 Ops.contactLoadList）
    const wrapper = mount(ContactsPage, { props: { kit } })
    await flushPromises()

    // 校验字母分组头按 C -> L -> Z -> # 有序渲染
    const headers = wrapper.findAll('[data-emk-letter]').map((el) => el.text())
    expect(headers).toEqual(['C', 'L', 'Z', '#'])

    // 校验右侧字母索引条存在且包含全部 27 个字符（A-Z + #）
    const indexBar = wrapper.find('[data-emk-index-bar]')
    expect(indexBar.exists()).toBe(true)
    expect(indexBar.findAll('[data-index-letter]')).toHaveLength(27)

    // 初始未拖动时不显示中央字母气泡
    expect(wrapper.find('[data-emk-index-bubble]').exists()).toBe(false)

    // 在索引项 L 上按下指针：高亮 L 并显示中央气泡 L
    const itemL = wrapper.find('[data-index-letter="L"]')
    await itemL.trigger('pointerdown', { pointerId: 1 })
    expect(wrapper.find('[data-emk-index-bubble]').text()).toBe('L')
    expect(itemL.classes()).toContain('is-active')

    // 继续拖动到索引项 Z：中央气泡实时切换为 Z
    const itemZ = wrapper.find('[data-index-letter="Z"]')
    await itemZ.trigger('pointermove', { pointerId: 1 })
    expect(wrapper.find('[data-emk-index-bubble]').text()).toBe('Z')
    expect(itemZ.classes()).toContain('is-active')

    // 松开指针：中央气泡自动消失
    await indexBar.trigger('pointerup', { pointerId: 1 })
    expect(wrapper.find('[data-emk-index-bubble]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('EmAvatar 渲染真实头像并在 @error 后优雅回退为首字占位，URL 更新后重新加载', async () => {
    const wrapper = mount(EmAvatar, {
      props: {
        avatarUrl: 'https://example.com/broken.png',
        name: '林晓晴',
        id: 'u_lin',
        size: 40,
      },
    })
    // 初始存在有效 URL，渲染 <img>
    expect(wrapper.find('[data-emk-avatar-img]').exists()).toBe(true)
    expect(wrapper.find('[data-emk-avatar-fallback]').exists()).toBe(false)

    // 触发加载失败事件，优雅回退为首字占位“林”
    await wrapper.find('[data-emk-avatar-img]').trigger('error')
    expect(wrapper.find('[data-emk-avatar-img]').exists()).toBe(false)
    expect(wrapper.find('[data-emk-avatar-fallback]').text()).toBe('林')

    // 更新为新头像 URL，自动恢复 <img> 渲染
    await wrapper.setProps({ avatarUrl: 'https://example.com/valid.png' })
    expect(wrapper.find('[data-emk-avatar-img]').exists()).toBe(true)
    expect(wrapper.find('[data-emk-avatar-img]').attributes('src')).toBe('https://example.com/valid.png')
    wrapper.unmount()
  })

  it('聊天页/消息气泡/会话列表实时渲染真实头像与昵称，upsertUsers 更新后无需刷新立即同步', async () => {
    const profileKit = createKit()
    profileKit.setup(null, {
      profileProvider: async (userIds) =>
        userIds.map((uid) =>
          uid === 'peer_lin'
            ? { userId: 'peer_lin', nickname: '林晓晴', avatarUrl: 'https://example.com/lin.png' }
            : { userId: uid, nickname: '陈宇轩', avatarUrl: 'https://example.com/chen.png' }
        ),
    })
    registerVuePages(profileKit)

    // 覆盖会话与消息加载，模拟单聊会话中已有收发双方消息
    profileKit.override(Ops.conversationLoadList, async () => ({
      items: [
        {
          conversationId: 'peer_lin',
          type: ConversationType.Single,
          unreadCount: 0,
          lastMessageAt: Date.now(),
          isPinned: false,
          isMuted: false,
        },
      ],
    }))
    profileKit.override(Ops.messageLoadHistory, async () => ({
      items: [
        {
          messageId: 'm_peer_1',
          localId: 'm_peer_1',
          conversationId: 'peer_lin',
          conversationType: ConversationType.Single,
          from: 'peer_lin',
          to: 'self_chen',
          type: MessageType.Text,
          text: '你好，这是测试消息',
          timestamp: Date.now() - 1000,
          localTimestamp: Date.now() - 1000,
          status: MessageStatus.Received,
          direction: MessageDirection.Receive,
          ext: {},
        },
        {
          messageId: 'm_self_1',
          localId: 'm_self_1',
          conversationId: 'peer_lin',
          conversationType: ConversationType.Single,
          from: 'self_chen',
          to: 'peer_lin',
          type: MessageType.Text,
          text: '收到！',
          timestamp: Date.now(),
          localTimestamp: Date.now(),
          status: MessageStatus.Sent,
          direction: MessageDirection.Send,
          ext: {},
        },
      ],
      hasMore: false,
    }))

    // 挂载会话列表与聊天页
    const convWrapper = mount(ConversationListPage, { props: { kit: profileKit } })
    const chatWrapper = mount(ChatPage, {
      props: {
        kit: profileKit,
        conversationId: 'peer_lin',
        type: ConversationType.Single,
      },
    })
    await flushPromises()

    // 校验会话列表自动拉取并渲染真实头像与昵称
    expect(convWrapper.find('.emk-conv-name').text()).toContain('林晓晴')
    expect(convWrapper.find('[data-emk-avatar-img]').attributes('src')).toBe('https://example.com/lin.png')

    // 校验聊天页标题栏、消息气泡头像与发送者昵称真实生效
    expect(chatWrapper.find('.emk-chat-title').text()).toBe('林晓晴')
    const senders = chatWrapper.findAll('.emk-msg-sender').map((el) => el.text())
    expect(senders).toEqual(['林晓晴', '陈宇轩'])
    const avatarSrcs = chatWrapper.findAll('[data-emk-avatar-img]').map((el) => el.attributes('src'))
    expect(avatarSrcs).toEqual(['https://example.com/lin.png', 'https://example.com/chen.png'])

    // 模拟 Demo 修改当前登录用户资料，通过 upsertUsers 写回数据层，已打开的聊天页应立即实时刷新
    profileKit.upsertUsers([
      { userId: 'self_chen', nickname: '陈宇轩（架构师）', avatarUrl: 'https://example.com/chen_new.png' },
    ])
    await flushPromises()

    expect(chatWrapper.findAll('.emk-msg-sender').map((el) => el.text())).toEqual(['林晓晴', '陈宇轩（架构师）'])
    expect(chatWrapper.findAll('[data-emk-avatar-img]').map((el) => el.attributes('src'))).toEqual([
      'https://example.com/lin.png',
      'https://example.com/chen_new.png',
    ])

    chatWrapper.unmount()
    convWrapper.unmount()
  })
})
