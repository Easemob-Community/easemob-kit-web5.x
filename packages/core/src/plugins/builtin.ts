// 一期内置插件集合：按 AGENTS.md 约定，示例位置页、名片、文件、媒体、语音、选人、确认框等均作为内置插件注册。
// 第三方插件可通过 replaces 声明替换对应内置插件，不会触发冲突报错。

import {
  Ops,
  PageIds,
  EventNames,
  MessageType,
  MessageDirection,
  ActionListIds,
  MessageLongPressActions,
  SlotIds,
  BuiltinPluginIds,
  FlowNames,
  type Message,
  type QuoteRef,
  type MembersSelectInput,
  type MembersSelectOutput,
  type ContactPickInput,
  type ContactPickOutput,
  type MediaPickImageInput,
  type MediaPickImageOutput,
  type MediaPickVideoOutput,
  type MediaCaptureInput,
  type MediaCaptureOutput,
  type FilePickOutput,
  type LocationPickOutput,
  type LocationViewInput,
  type VoiceRecordInput,
  type VoiceRecordOutput,
  type DialogConfirmInput,
  type DialogConfirmOutput,
} from '../generated/catalog'
import { EmCancelError } from '../errors'
import { EXAMPLE_LOCATION } from '../location'
import { formatMessagePreview } from '../data-layer'
import type { Ctx, EmPlugin, SlotFn } from '../types'

/** 内置插件所需的 UI 构件槽位，由框架包（如 @emkit/vue）提供真实组件；纯 core 环境使用无头占位。 */
export interface BuiltinUiBindings {
  /** 示例位置选点页面组件 */
  locationPage?: unknown
  /** 位置消息气泡渲染器 */
  locationRenderer?: unknown
  /** 成员多选步骤页面组件 */
  memberSelectPage?: unknown
  /** 单选联系人步骤页面组件 */
  contactPickPage?: unknown
  /** 确认弹窗页面组件 */
  confirmDialogPage?: unknown
  /** 录音步骤页面组件 */
  voiceRecorderPage?: unknown
  /** 名片消息渲染器 */
  userCardRenderer?: unknown
  /** 文件消息渲染器 */
  fileRenderer?: unknown
  /** 图片消息渲染器 */
  imageRenderer?: unknown
  /** 视频消息渲染器 */
  videoRenderer?: unknown
  /** 语音消息渲染器 */
  voiceRenderer?: unknown
  /** 文本消息渲染器 */
  textRenderer?: unknown
  /** 合并转发消息渲染器 */
  combineRenderer?: unknown
  /** 合并转发聊天记录详情页 */
  combineDetailPage?: unknown
  /** 会话置顶消息列表页 */
  pinnedMessagesPage?: unknown
  /** 消息举报页 */
  reportMessagePage?: unknown
  /** 转发目标会话选择页 */
  forwardTargetPage?: unknown
  /** 输入栏上方引用预览条插槽渲染器（挂载到 composer.top） */
  quoteComposerSlot?: SlotFn
  /** 气泡上方引用块插槽渲染器（挂载到 message.bubbleTop） */
  quoteBubbleTopSlot?: SlotFn
  /** 输入栏上方编辑条/弹窗插槽渲染器（挂载到 composer.top） */
  editComposerSlot?: SlotFn
  /** 消息状态区“已编辑”标注插槽渲染器（挂载到 message.status） */
  editBadgeSlot?: SlotFn
  /** 聊天页顶部置顶横幅插槽渲染器（挂载到 chat.banner） */
  pinBannerSlot?: SlotFn
  /** 系统图片选择器（浏览器环境下使用 input[type=file] 或框架自定义实现） */
  pickImage?: (input: MediaPickImageInput, ctx: Ctx) => Promise<MediaPickImageOutput>
  /** 系统视频选择器 */
  pickVideo?: (ctx: Ctx) => Promise<MediaPickVideoOutput>
  /** 系统拍摄器 */
  captureMedia?: (input: MediaCaptureInput, ctx: Ctx) => Promise<MediaCaptureOutput>
  /** 系统文件选择器 */
  pickFile?: (ctx: Ctx) => Promise<FilePickOutput>
}

/** 纯 core 无头环境下的默认 UI 占位实现（不依赖任何 UI 框架，便于单元测试与服务端环境）。 */
export const headlessBuiltinUi: BuiltinUiBindings = {
  locationPage: 'builtin:locationExample',
  locationRenderer: 'builtin:renderer:location',
  memberSelectPage: 'builtin:memberSelect',
  contactPickPage: 'builtin:contactPick',
  confirmDialogPage: 'builtin:confirmDialog',
  voiceRecorderPage: 'builtin:voiceRecorder',
  userCardRenderer: 'builtin:renderer:userCard',
  fileRenderer: 'builtin:renderer:file',
  imageRenderer: 'builtin:renderer:image',
  videoRenderer: 'builtin:renderer:video',
  voiceRenderer: 'builtin:renderer:voice',
  textRenderer: 'builtin:renderer:text',
  combineRenderer: 'builtin:renderer:combine',
  combineDetailPage: 'builtin:combineDetail',
  pinnedMessagesPage: 'builtin:pinnedMessages',
  reportMessagePage: 'builtin:reportMessage',
  forwardTargetPage: 'builtin:forwardTarget',
}

/** 工具函数：若配置了页面组件则注册到 pages 注册表。 */
function registerPageIfPresent(api: Parameters<EmPlugin['install']>[0], id: string, comp: unknown): void {
  // 只有传入非空组件时才注册页面，避免覆盖或写入 undefined
  if (comp !== undefined) {
    api.pages.register(id, comp)
  }
}

/** 工具函数：若配置了渲染器则注册到 messages 渲染器表。 */
function registerRendererIfPresent(api: Parameters<EmPlugin['install']>[0], type: string, renderer: unknown): void {
  // 只有传入非空渲染器时才注册，允许宿主或第三方插件按需替换
  if (renderer !== undefined) {
    api.messages.registerRenderer(type, renderer)
  }
}

/**
 * 创建内置位置插件（builtin.location）：
 * - 注册示例位置页面与位置气泡渲染器
 * - location.pick 默认打开示例位置页；未配置导航适配层时直接返回固定示例位置
 * - location.view 默认抛出 feature.custom 事件，供宿主自行接入地图查看
 */
export function createBuiltinLocationPlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  return {
    id: 'builtin.location',
    version: '0.1.0',
    install(api) {
      // 注册示例位置页和位置消息渲染器
      registerPageIfPresent(api, PageIds.locationExample, ui.locationPage)
      registerRendererIfPresent(api, MessageType.Location, ui.locationRenderer)

      // 注册 location.pick：通过导航适配层弹出示例位置页，用户返回则视为取消
      api.ops.register<void, LocationPickOutput>(Ops.locationPick, async (_input, ctx) => {
        try {
          const res = await ctx.presentForResult<LocationPickOutput>({
            type: PageIds.locationExample,
            props: { defaultLocation: EXAMPLE_LOCATION },
          })
          // 用户点了系统返回或关闭时抛出取消错误
          if (res.kind === 'back') throw new EmCancelError('location pick cancelled')
          return res.value
        } catch (err) {
          // 若未接入导航适配层，在无头模式下兜底返回示例位置
          if (err instanceof Error && err.message.includes('NavAdapter')) {
            return { location: { ...EXAMPLE_LOCATION } }
          }
          throw err
        }
      })

      // 注册 location.view：默认发出 feature.custom 事件，交由宿主打开地图或第三方 App
      api.ops.register<LocationViewInput, void>(Ops.locationView, (input) => {
        api.events.emit(EventNames.featureCustom, {
          feature: 'location.view',
          location: input.location,
          messageId: input.messageId,
        })
      })
    },
  }
}

/**
 * 创建内置联系人/成员选择与名片插件（builtin.contact）：
 * - 注册成员多选页、单选联系人页与名片渲染器
 * - 注册 members.select 与 contact.pick 操作
 */
export function createBuiltinContactPlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  return {
    id: 'builtin.contact',
    version: '0.1.0',
    install(api) {
      // 注册成员选择页、联系人单选页和名片消息渲染器
      registerPageIfPresent(api, PageIds.memberSelect, ui.memberSelectPage)
      registerPageIfPresent(api, PageIds.contactPick, ui.contactPickPage)
      registerRendererIfPresent(api, MessageType.UserCard, ui.userCardRenderer)

      // 注册 members.select：打开成员选择步骤页并等待结果
      api.ops.register<MembersSelectInput, MembersSelectOutput>(Ops.membersSelect, async (input, ctx) => {
        const res = await ctx.presentForResult<MembersSelectOutput>({
          type: PageIds.memberSelect,
          props: { ...input },
        })
        if (res.kind === 'back') throw new EmCancelError('members select cancelled')
        return res.value
      })

      // 注册 contact.pick：打开单选联系人步骤页并等待结果
      api.ops.register<ContactPickInput, ContactPickOutput>(Ops.contactPick, async (input, ctx) => {
        const res = await ctx.presentForResult<ContactPickOutput>({
          type: PageIds.contactPick,
          props: { ...input },
        })
        if (res.kind === 'back') throw new EmCancelError('contact pick cancelled')
        return res.value
      })
    },
  }
}

/**
 * 创建内置媒体与文件插件（builtin.media）：
 * - 注册文本/图片/视频/文件消息渲染器
 * - 注册 media.pickImage、media.pickVideo、media.capture、file.pick 操作
 */
export function createBuiltinMediaPlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  return {
    id: 'builtin.media',
    version: '0.1.0',
    install(api) {
      // 注册常用消息类型的内置渲染器
      registerRendererIfPresent(api, MessageType.Text, ui.textRenderer)
      registerRendererIfPresent(api, MessageType.Image, ui.imageRenderer)
      registerRendererIfPresent(api, MessageType.Video, ui.videoRenderer)
      registerRendererIfPresent(api, MessageType.File, ui.fileRenderer)

      // 注册图片选择操作：优先使用框架注入的选择器，否则走系统步骤页占位
      api.ops.register<MediaPickImageInput, MediaPickImageOutput>(Ops.mediaPickImage, async (input, ctx) => {
        if (ui.pickImage) return ui.pickImage(input, ctx)
        const res = await ctx.presentForResult<MediaPickImageOutput>({
          type: 'system:pickImage',
          props: { ...input },
        })
        if (res.kind === 'back') throw new EmCancelError('pick image cancelled')
        return res.value
      })

      // 注册视频选择操作
      api.ops.register<void, MediaPickVideoOutput>(Ops.mediaPickVideo, async (_input, ctx) => {
        if (ui.pickVideo) return ui.pickVideo(ctx)
        const res = await ctx.presentForResult<MediaPickVideoOutput>({
          type: 'system:pickVideo',
        })
        if (res.kind === 'back') throw new EmCancelError('pick video cancelled')
        return res.value
      })

      // 注册拍摄操作
      api.ops.register<MediaCaptureInput, MediaCaptureOutput>(Ops.mediaCapture, async (input, ctx) => {
        if (ui.captureMedia) return ui.captureMedia(input, ctx)
        const res = await ctx.presentForResult<MediaCaptureOutput>({
          type: 'system:capture',
          props: { ...input },
        })
        if (res.kind === 'back') throw new EmCancelError('capture cancelled')
        return res.value
      })

      // 注册文件选择操作
      api.ops.register<void, FilePickOutput>(Ops.filePick, async (_input, ctx) => {
        if (ui.pickFile) return ui.pickFile(ctx)
        const res = await ctx.presentForResult<FilePickOutput>({
          type: 'system:pickFile',
        })
        if (res.kind === 'back') throw new EmCancelError('pick file cancelled')
        return res.value
      })
    },
  }
}

/**
 * 创建内置语音录制插件（builtin.voice）：
 * - 注册录音页面与语音消息渲染器
 * - 注册 voice.record 操作
 */
export function createBuiltinVoicePlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  return {
    id: 'builtin.voice',
    version: '0.1.0',
    install(api) {
      // 注册录音页与语音气泡渲染器
      registerPageIfPresent(api, PageIds.voiceRecorder, ui.voiceRecorderPage)
      registerRendererIfPresent(api, MessageType.Voice, ui.voiceRenderer)

      // 注册 voice.record 操作
      api.ops.register<VoiceRecordInput, VoiceRecordOutput>(Ops.voiceRecord, async (input, ctx) => {
        const res = await ctx.presentForResult<VoiceRecordOutput>({
          type: PageIds.voiceRecorder,
          props: { ...input },
        })
        if (res.kind === 'back') throw new EmCancelError('voice record cancelled')
        return res.value
      })
    },
  }
}

/**
 * 创建内置确认弹窗插件（builtin.dialog）：
 * - 注册确认弹窗步骤页
 * - 注册 dialog.confirm 操作
 */
export function createBuiltinDialogPlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  return {
    id: 'builtin.dialog',
    version: '0.1.0',
    install(api) {
      // 注册确认框步骤页
      registerPageIfPresent(api, PageIds.confirmDialog, ui.confirmDialogPage)

      // 注册 dialog.confirm：返回 back 时视为未确认（confirmed: false）
      api.ops.register<DialogConfirmInput, DialogConfirmOutput>(Ops.dialogConfirm, async (input, ctx) => {
        const res = await ctx.presentForResult<DialogConfirmOutput>({
          type: PageIds.confirmDialog,
          props: { ...input },
        })
        if (res.kind === 'back') return { confirmed: false }
        return res.value
      })
    },
  }
}

/** 工具函数：若配置了插槽渲染器则注册到 slots 注册表。 */
function registerSlotIfPresent(api: Parameters<EmPlugin['install']>[0], slotId: string, fn?: SlotFn): void {
  // 只有传入有效渲染函数时才注册，支持多插件有序叠加
  if (fn !== undefined) {
    api.slots.register(slotId, fn)
  }
}

/**
 * 创建内置引用回复插件（builtin.quote）：
 * - 接管消息菜单「引用」动作，将目标消息记为当前会话待发送的引用对象
 * - 通过 beforeSend 中间件自动写入 message.quote 与 ext.msgQuote
 * - 挂载输入栏上方引用预览条（composer.top）与气泡上方引用块（message.bubbleTop）
 */
export function createBuiltinQuotePlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  // 按会话维护待发送的引用元数据（登出时清空）
  const pendingQuotes = new Map<string, QuoteRef>()

  return {
    id: BuiltinPluginIds.quote,
    version: '0.2.0',
    install(api) {
      // 监听清除/手动设置引用草稿的自定义事件
      api.events.on(EventNames.featureCustom, (payload) => {
        const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
        if (p.actionId === 'quote.clear') {
          const cid = String(p.conversationId ?? '')
          if (cid && pendingQuotes.delete(cid)) {
            api.events.emit(EventNames.featureCustom, {
              actionId: 'quote.changed',
              conversationId: cid,
              quote: null,
            })
          }
        } else if (p.actionId === 'quote.set') {
          const cid = String(p.conversationId ?? '')
          const quote = p.quote as QuoteRef | undefined
          if (cid && quote) {
            pendingQuotes.set(cid, quote)
            api.events.emit(EventNames.featureCustom, {
              actionId: 'quote.changed',
              conversationId: cid,
              quote,
            })
          }
        }
      })

      // 接管消息长按/悬停菜单中的「引用」动作
      api.actions.extend(ActionListIds.messageLongPress, (defaults, _ctx, payload) => {
        const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
        const msg = p.message as Message | undefined
        return defaults.map((act) => {
          if (act.id !== MessageLongPressActions.reply) return act
          return {
            ...act,
            label: '引用',
            perform: () => {
              if (!msg) return
              const quote: QuoteRef = {
                msgId: msg.messageId,
                msgSender: msg.from,
                msgType: msg.type,
                msgPreview: formatMessagePreview(msg),
              }
              pendingQuotes.set(msg.conversationId, quote)
              api.events.emit(EventNames.featureCustom, {
                actionId: 'quote.changed',
                conversationId: msg.conversationId,
                quote,
              })
            },
          }
        })
      })

      // 发送前中间件：若当前会话存在待发送引用，则写入 message.quote 与 ext.msgQuote
      api.messages.beforeSend((message) => {
        const pending = pendingQuotes.get(message.conversationId)
        if (!pending) return message
        pendingQuotes.delete(message.conversationId)
        api.events.emit(EventNames.featureCustom, {
          actionId: 'quote.changed',
          conversationId: message.conversationId,
          quote: null,
        })
        return {
          ...message,
          quote: pending,
          ext: {
            ...message.ext,
            msgQuote: JSON.stringify(pending),
          },
        }
      })

      // 挂载输入栏引用预览条与气泡上方引用块插槽
      if (ui.quoteComposerSlot) {
        const innerSlot = ui.quoteComposerSlot
        api.slots.register(SlotIds.composerTop, (ctx, model, fallback) => {
          const convId = String(ctx.props?.conversationId ?? '')
          return innerSlot(
            {
              ...ctx,
              props: {
                ...(ctx.props ?? {}),
                pendingQuote: convId ? pendingQuotes.get(convId) ?? null : null,
                onClearQuote: () => {
                  if (!convId) return
                  pendingQuotes.delete(convId)
                  api.events.emit(EventNames.featureCustom, {
                    actionId: 'quote.changed',
                    conversationId: convId,
                    quote: null,
                  })
                },
              },
            },
            model,
            fallback
          )
        })
      }
      registerSlotIfPresent(api, SlotIds.messageBubbleTop, ui.quoteBubbleTopSlot)
    },
    onLogout() {
      pendingQuotes.clear()
    },
  }
}

/**
 * 创建内置消息编辑插件（builtin.edit）：
 * - 接管消息菜单「编辑」动作（仅对己方发送的文本消息可见）
 * - 点击后在输入栏上方展开编辑条并提交 Ops.messageEdit
 * - 挂载消息状态区「已编辑」标注插槽（message.status）
 */
export function createBuiltinEditPlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  return {
    id: BuiltinPluginIds.edit,
    version: '0.2.0',
    install(api) {
      api.actions.extend(ActionListIds.messageLongPress, (defaults, _ctx, payload) => {
        const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
        const msg = p.message as Message | undefined
        const canEdit = Boolean(
          msg && msg.direction === MessageDirection.Send && msg.type === MessageType.Text
        )
        return defaults.map((act) => {
          if (act.id !== MessageLongPressActions.edit) return act
          return {
            ...act,
            label: '编辑',
            visible: canEdit,
            perform: () => {
              if (!msg || !canEdit) return
              api.events.emit(EventNames.featureCustom, {
                actionId: 'edit.start',
                conversationId: msg.conversationId,
                message: msg,
              })
            },
          }
        })
      })

      // 挂载输入栏编辑条与气泡状态区“已编辑”角标插槽
      registerSlotIfPresent(api, SlotIds.composerTop, ui.editComposerSlot)
      registerSlotIfPresent(api, SlotIds.messageStatus, ui.editBadgeSlot)
    },
  }
}

/**
 * 创建内置消息置顶插件（builtin.pin）：
 * - 注册置顶消息列表页（PageIds.pinnedMessages）
 * - 接管消息菜单「置顶 / 取消置顶」动作，调用 Ops.messagePin / Ops.messageUnpin
 * - 挂载聊天页顶部置顶横幅插槽（chat.banner）
 */
export function createBuiltinPinPlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  return {
    id: BuiltinPluginIds.pin,
    version: '0.2.0',
    install(api) {
      registerPageIfPresent(api, PageIds.pinnedMessages, ui.pinnedMessagesPage)

      api.actions.extend(ActionListIds.messageLongPress, (defaults, ctx, payload) => {
        const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
        const msg = p.message as Message | undefined
        const messageId = String(p.messageId ?? msg?.messageId ?? '')
        const isPinned = Boolean(msg?.isPinned)
        return defaults.map((act) => {
          if (act.id !== MessageLongPressActions.pin) return act
          return {
            ...act,
            label: isPinned ? '取消置顶' : '置顶',
            perform: async () => {
              if (!messageId || !ctx.run) return
              if (isPinned) {
                await ctx.run(Ops.messageUnpin, { messageId })
              } else {
                await ctx.run(Ops.messagePin, { messageId })
              }
            },
          }
        })
      })

      registerSlotIfPresent(api, SlotIds.chatBanner, ui.pinBannerSlot)
    },
  }
}

/**
 * 创建内置消息转发与多选插件（builtin.forward）：
 * - 注册合并转发消息渲染器（MessageType.Combine）与聊天记录详情页（PageIds.combineDetail）
 * - 注册转发目标会话选择页（PageIds.forwardTarget）
 * - 接管消息菜单「转发」与「多选」动作
 */
export function createBuiltinForwardPlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  return {
    id: BuiltinPluginIds.forward,
    version: '0.2.0',
    install(api) {
      registerRendererIfPresent(api, MessageType.Combine, ui.combineRenderer)
      registerPageIfPresent(api, PageIds.combineDetail, ui.combineDetailPage)
      registerPageIfPresent(api, PageIds.forwardTarget, ui.forwardTargetPage)

      api.actions.extend(ActionListIds.messageLongPress, (defaults, ctx, payload) => {
        const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
        const msg = p.message as Message | undefined
        const messageId = String(p.messageId ?? msg?.messageId ?? '')
        const conversationId = String(p.conversationId ?? msg?.conversationId ?? '')
        return defaults.map((act) => {
          if (act.id === MessageLongPressActions.forward) {
            return {
              ...act,
              label: '转发',
              perform: async () => {
                if (!messageId || !ctx.runFlow) return
                await ctx.runFlow(FlowNames.messageForwardFlow, {
                  messageIds: [messageId],
                })
              },
            }
          }
          if (act.id === MessageLongPressActions.multiSelect) {
            return {
              ...act,
              label: '多选',
              perform: () => {
                api.events.emit(EventNames.featureCustom, {
                  actionId: 'multiSelect.start',
                  conversationId,
                  messageId,
                })
              },
            }
          }
          return act
        })
      })
    },
  }
}

/**
 * 创建内置消息举报插件（builtin.report）：
 * - 注册消息举报页（PageIds.reportMessage）
 * - 接管消息菜单「举报」动作，启动 message.reportFlow 流程
 */
export function createBuiltinReportPlugin(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin {
  return {
    id: BuiltinPluginIds.report,
    version: '0.2.0',
    install(api) {
      registerPageIfPresent(api, PageIds.reportMessage, ui.reportMessagePage)

      api.actions.extend(ActionListIds.messageLongPress, (defaults, ctx, payload) => {
        const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
        const msg = p.message as Message | undefined
        const messageId = String(p.messageId ?? msg?.messageId ?? '')
        return defaults.map((act) => {
          if (act.id !== MessageLongPressActions.report) return act
          return {
            ...act,
            label: '举报',
            perform: async () => {
              if (!messageId || !ctx.runFlow) return
              await ctx.runFlow(FlowNames.messageReportFlow, { messageId })
            },
          }
        })
      })
    },
  }
}

/** 创建全部内置插件列表（含一期 5 个与二期 5 个），由 kit.setup 在加载宿主插件前按顺序自动安装。 */
export function createBuiltinPlugins(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin[] {
  return [
    createBuiltinLocationPlugin(ui),
    createBuiltinContactPlugin(ui),
    createBuiltinMediaPlugin(ui),
    createBuiltinVoicePlugin(ui),
    createBuiltinDialogPlugin(ui),
    createBuiltinQuotePlugin(ui),
    createBuiltinEditPlugin(ui),
    createBuiltinPinPlugin(ui),
    createBuiltinForwardPlugin(ui),
    createBuiltinReportPlugin(ui),
  ]
}
