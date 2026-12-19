// 一期内置插件集合：按 AGENTS.md 约定，示例位置页、名片、文件、媒体、语音、选人、确认框等均作为内置插件注册。
// 第三方插件可通过 replaces 声明替换对应内置插件，不会触发冲突报错。

import {
  Ops,
  PageIds,
  EventNames,
  MessageType,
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
import type { Ctx, EmPlugin } from '../types'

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

/** 创建全部一期内置插件列表，由 kit.setup 在加载宿主插件前按顺序自动安装。 */
export function createBuiltinPlugins(ui: BuiltinUiBindings = headlessBuiltinUi): EmPlugin[] {
  return [
    createBuiltinLocationPlugin(ui),
    createBuiltinContactPlugin(ui),
    createBuiltinMediaPlugin(ui),
    createBuiltinVoicePlugin(ui),
    createBuiltinDialogPlugin(ui),
  ]
}
