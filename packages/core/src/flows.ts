// 一期内置流程（名字、步骤 id 与 spec/catalog.json 的 flows 一一对应）。
// 步骤声明自己会调用的操作（calledOps），kit.setup 结束时据此检查这些操作都已注册。

import {
  Ops,
  FlowNames,
  PageIds,
  CandidateSource,
  CaptureMode,
  ConversationType,
  MessageDirection,
  MessageStatus,
  MessageType,
} from './generated/catalog'
import type {
  Attachment,
  Message,
  MediaFile,
  Location,
  MembersSelectOutput,
  MediaPickImageOutput,
  MediaPickVideoOutput,
  MediaCaptureOutput,
  FilePickOutput,
  LocationPickOutput,
  VoiceRecordOutput,
  ContactPickOutput,
  DialogConfirmOutput,
  GroupCreateOutput,
  GroupFetchInfoOutput,
  GroupLoadJoinedOutput,
  GroupLoadMembersOutput,
  GroupLoadJoinedInput,
  MessageSendOutput,
  ForwardTarget,
  ThreadCreateOutput,
} from './generated/catalog'
import type { Ctx, EmFlow, EmFlowStep, StepResult, FlowOutcome } from './types'
import { StepResult as SR, createEmFlow } from './types'

type FlowData = Record<string, unknown>

/** 流程内部用于“流程结束后跳转到目的地页面”的标记键，不会写入会话数据。 */
export const NAV_AFTER_COMPLETE = '__emkitNavAfterComplete'

interface NavTarget {
  type: string
  props?: Record<string, unknown>
}

function makeStep(
  id: string,
  calledOps: readonly string[],
  run: (ctx: Ctx<FlowData>) => Promise<StepResult<FlowData>>
): EmFlowStep<FlowData> {
  return { id, calledOps, run }
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}

function navStep(id: string, target: NavTarget, props: (data: FlowData) => Record<string, unknown> = () => ({})): EmFlowStep<FlowData> {
  return makeStep(id, [], async (ctx) => {
    const value: Record<string, unknown> = {}
    value[NAV_AFTER_COMPLETE] = { type: target.type, props: { ...(target.props ?? {}), ...props(ctx.data) } } satisfies NavTarget
    return SR.ok(value)
  })
}

function confirmStep(id: string, title: string, message?: string): EmFlowStep<FlowData> {
  return makeStep(id, [Ops.dialogConfirm.name], async (ctx) => {
    const result = await ctx.run(Ops.dialogConfirm, {
      title,
      message,
      confirmText: '确定',
      destructive: true,
    })
    if (!result.confirmed) return SR.cancel()
    return SR.ok({})
  })
}

function conversationOf(data: FlowData): { conversationId: string; type: ConversationType } {
  return {
    conversationId: String(data.conversationId ?? ''),
    type: (data.type ?? ConversationType.Single) as ConversationType,
  }
}

function baseOutgoing(data: FlowData, type: MessageType): Message {
  const { conversationId, type: conversationType } = conversationOf(data)
  const now = Date.now()
  return {
    messageId: '',
    localId: '',
    conversationId,
    conversationType,
    from: '',
    to: conversationId,
    type,
    timestamp: now,
    localTimestamp: now,
    status: MessageStatus.Sending,
    direction: MessageDirection.Send,
    ext: {},
  }
}

function attachmentFromFile(file: MediaFile, includeDuration: boolean): Attachment {
  const attachment: Attachment = {
    localPath: file.localPath,
  }
  if (file.fileName !== undefined) attachment.fileName = file.fileName
  if (file.mimeType !== undefined) attachment.mimeType = file.mimeType
  if (file.sizeBytes !== undefined) attachment.sizeBytes = file.sizeBytes
  if (file.width !== undefined) attachment.width = file.width
  if (file.height !== undefined) attachment.height = file.height
  if (includeDuration && file.durationMs !== undefined) attachment.durationMs = file.durationMs
  return attachment
}

async function sendOne(ctx: Ctx<FlowData>, msg: Message): Promise<void> {
  await ctx.run(Ops.messageSend, { message: msg })
}

function imageMessage(data: FlowData, file: MediaFile, index: number): Message {
  const msg = baseOutgoing(data, MessageType.Image)
  msg.attachment = attachmentFromFile(file, false)
  // 多张图片时用 localTimestamp 保持选择顺序（数据层仍按服务端时间戳排序）
  msg.localTimestamp = msg.timestamp + index
  return msg
}

function videoMessage(data: FlowData, file: MediaFile): Message {
  const msg = baseOutgoing(data, MessageType.Video)
  msg.attachment = attachmentFromFile(file, true)
  return msg
}

function fileMessage(data: FlowData, file: MediaFile): Message {
  const msg = baseOutgoing(data, MessageType.File)
  msg.attachment = attachmentFromFile(file, false)
  return msg
}

function voiceMessage(data: FlowData, file: MediaFile): Message {
  const msg = baseOutgoing(data, MessageType.Voice)
  msg.attachment = attachmentFromFile(file, true)
  return msg
}

function locationMessage(data: FlowData, location: Location): Message {
  const msg = baseOutgoing(data, MessageType.Location)
  msg.location = { ...location }
  msg.ext = { coordType: 'gcj02' }
  return msg
}

function cardMessage(data: FlowData, userId: string): Message {
  const msg = baseOutgoing(data, MessageType.UserCard)
  msg.card = { userId }
  return msg
}

function mediaTypeOf(file: MediaFile): MessageType {
  const mime = file.mimeType ?? ''
  return mime.startsWith('video/') ? MessageType.Video : MessageType.Image
}

/** 创建全部内置流程。每次调用返回新的流程实例，避免测试之间共享步骤数组。 */
export function createBuiltinFlows(): EmFlow<FlowData>[] {
  const flows: EmFlow<FlowData>[] = []

  // ── 联系人 ──────────────────────────────────────────────────────────────────

  flows.push(
    createEmFlow<FlowData>(FlowNames.contactAddFlow, [
      makeStep('compose', [], async (ctx) => {
        const result = await ctx.presentForResult<{ reason?: string }>({
          type: PageIds.requestCompose,
          props: {
            userId: str(ctx.data.userId) ?? '',
            initialReason: str(ctx.data.reason) ?? '',
            onDraftChange: (reason: string) => {
              ctx.data.reason = reason
            },
          },
        })
        if (result.kind === 'back') return SR.back()
        return SR.ok({ reason: result.value.reason ?? '' })
      }),
      makeStep('send', [Ops.contactSendRequest.name], async (ctx) => {
        const input: { userId: string; reason?: string } = { userId: String(ctx.data.userId ?? '') }
        const reason = str(ctx.data.reason)
        if (reason !== undefined && reason !== '') input.reason = reason
        await ctx.run(Ops.contactSendRequest, input)
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.contactRemoveFlow, [
      confirmStep('confirm', '删除好友', '删除后将不再互为好友'),
      makeStep('remove', [Ops.contactRemove.name], async (ctx) => {
        await ctx.run(Ops.contactRemove, { userId: String(ctx.data.userId ?? '') })
        return SR.ok({})
      }),
    ])
  )

  // ── 会话 ────────────────────────────────────────────────────────────────────

  flows.push(
    createEmFlow<FlowData>(FlowNames.conversationDeleteFlow, [
      confirmStep('confirm', '删除会话', '删除后将同时清空聊天记录'),
      makeStep('delete', [Ops.conversationDelete.name], async (ctx) => {
        const { conversationId, type } = conversationOf(ctx.data)
        await ctx.run(Ops.conversationDelete, { conversationId, type, deleteMessages: true })
        return SR.ok({})
      }),
    ])
  )

  // ── 群组 ────────────────────────────────────────────────────────────────────

  flows.push(
    createEmFlow<FlowData>(FlowNames.groupCreateFlow, [
      makeStep('selectMembers', [Ops.membersSelect.name], async (ctx) => {
        const result: MembersSelectOutput = await ctx.run(Ops.membersSelect, {
          source: CandidateSource.Contacts,
          preselected: [],
          excluded: [],
          min: 1,
          max: 200,
        })
        return SR.ok({ memberIds: result.userIds })
      }),
      makeStep('fillInfo', [Ops.groupCreate.name], async (ctx) => {
        const result = await ctx.presentForResult<{
          name?: string
          description?: string
          allowMemberInvite?: boolean
        }>({
          type: PageIds.groupInfoForm,
          props: {
            initialName: str(ctx.data.name) ?? '',
            initialDescription: str(ctx.data.description) ?? '',
            allowMemberInvite: ctx.data.allowMemberInvite !== false,
          },
        })
        if (result.kind === 'back') return SR.back()
        const value: Record<string, unknown> = {}
        if (result.value.name !== undefined) value.name = result.value.name
        if (result.value.description !== undefined) value.description = result.value.description
        if (result.value.allowMemberInvite !== undefined) value.allowMemberInvite = result.value.allowMemberInvite
        return SR.ok(value)
      }),
      makeStep('create', [Ops.groupCreate.name], async (ctx) => {
        const result: GroupCreateOutput = await ctx.run(Ops.groupCreate, {
          name: str(ctx.data.name) ?? '',
          description: str(ctx.data.description),
          memberIds: Array.isArray(ctx.data.memberIds) ? (ctx.data.memberIds as string[]) : [],
          allowMemberInvite: ctx.data.allowMemberInvite !== false,
        })
        return SR.ok({ groupId: result.groupId })
      }),
      navStep('openChat', { type: PageIds.chat }, (data) => ({
        conversationId: String(data.groupId ?? ''),
        type: ConversationType.Group,
      })),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.groupInviteFlow, [
      makeStep('selectMembers', [Ops.groupLoadMembers.name, Ops.membersSelect.name], async (ctx) => {
        const groupId = String(ctx.data.groupId ?? '')
        const excluded: string[] = []
        try {
          const members: GroupLoadMembersOutput = await ctx.run(Ops.groupLoadMembers, { groupId })
          for (const m of members.items) excluded.push(m.userId)
        } catch {
          // 加载当前成员失败时不排除，由选择页自行处理
        }
        const result: MembersSelectOutput = await ctx.run(Ops.membersSelect, {
          source: CandidateSource.Contacts,
          groupId,
          preselected: [],
          excluded,
          min: 1,
          max: 200,
        })
        return SR.ok({ userIds: result.userIds })
      }),
      makeStep('add', [Ops.groupAddMembers.name], async (ctx) => {
        const userIds = Array.isArray(ctx.data.userIds) ? (ctx.data.userIds as string[]) : []
        await ctx.run(Ops.groupAddMembers, { groupId: String(ctx.data.groupId ?? ''), userIds })
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.groupKickFlow, [
      makeStep('selectMembers', [Ops.membersSelect.name], async (ctx) => {
        const result: MembersSelectOutput = await ctx.run(Ops.membersSelect, {
          source: CandidateSource.GroupMembers,
          groupId: String(ctx.data.groupId ?? ''),
          preselected: [],
          excluded: [],
          min: 1,
          max: 200,
        })
        return SR.ok({ userIds: result.userIds })
      }),
      confirmStep('confirm', '移出群聊', '确定将选中的成员移出群聊吗？'),
      makeStep('remove', [Ops.groupRemoveMembers.name], async (ctx) => {
        const userIds = Array.isArray(ctx.data.userIds) ? (ctx.data.userIds as string[]) : []
        await ctx.run(Ops.groupRemoveMembers, { groupId: String(ctx.data.groupId ?? ''), userIds })
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.groupLeaveFlow, [
      confirmStep('confirm', '退出群聊', '退出后将不再接收该群消息'),
      makeStep('leave', [Ops.groupLeave.name], async (ctx) => {
        await ctx.run(Ops.groupLeave, { groupId: String(ctx.data.groupId ?? '') })
        return SR.ok({})
      }),
      navStep('exitToList', { type: PageIds.conversationList }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.groupDestroyFlow, [
      confirmStep('confirm', '解散群聊', '解散后所有成员将被移出群聊'),
      makeStep('destroy', [Ops.groupDestroy.name], async (ctx) => {
        await ctx.run(Ops.groupDestroy, { groupId: String(ctx.data.groupId ?? '') })
        return SR.ok({})
      }),
      navStep('exitToList', { type: PageIds.conversationList }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.groupTransferFlow, [
      makeStep('selectMember', [Ops.membersSelect.name], async (ctx) => {
        const result: MembersSelectOutput = await ctx.run(Ops.membersSelect, {
          source: CandidateSource.GroupMembers,
          groupId: String(ctx.data.groupId ?? ''),
          preselected: [],
          excluded: [],
          min: 1,
          max: 1,
        })
        return SR.ok({ newOwnerId: result.userIds[0] ?? '' })
      }),
      confirmStep('confirm', '转让群主', '转让后你将不再是群主'),
      makeStep('transfer', [Ops.groupTransferOwner.name], async (ctx) => {
        await ctx.run(Ops.groupTransferOwner, {
          groupId: String(ctx.data.groupId ?? ''),
          newOwnerId: String(ctx.data.newOwnerId ?? ''),
        })
        return SR.ok({})
      }),
    ])
  )

  // ── 发送消息类流程 ──────────────────────────────────────────────────────────

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageSendImageFlow, [
      makeStep('pick', [Ops.mediaPickImage.name], async (ctx) => {
        const result: MediaPickImageOutput = await ctx.run(Ops.mediaPickImage, { maxCount: 9 })
        return SR.ok({ files: result.files })
      }),
      makeStep('send', [Ops.messageSend.name], async (ctx) => {
        const files = Array.isArray(ctx.data.files) ? (ctx.data.files as MediaFile[]) : []
        for (let i = 0; i < files.length; i++) {
          await sendOne(ctx, imageMessage(ctx.data, files[i], i))
        }
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageSendVideoFlow, [
      makeStep('pick', [Ops.mediaPickVideo.name], async (ctx) => {
        const result: MediaPickVideoOutput = await ctx.run(Ops.mediaPickVideo, undefined as unknown as void)
        return SR.ok({ file: result.file })
      }),
      makeStep('send', [Ops.messageSend.name], async (ctx) => {
        const file = ctx.data.file as MediaFile | undefined
        if (file) await sendOne(ctx, videoMessage(ctx.data, file))
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageSendCaptureFlow, [
      makeStep('capture', [Ops.mediaCapture.name], async (ctx) => {
        const result: MediaCaptureOutput = await ctx.run(Ops.mediaCapture, { mode: CaptureMode.Photo })
        return SR.ok({ file: result.file })
      }),
      makeStep('send', [Ops.messageSend.name], async (ctx) => {
        const file = ctx.data.file as MediaFile | undefined
        if (file) {
          const type = mediaTypeOf(file)
          await sendOne(ctx, type === MessageType.Video ? videoMessage(ctx.data, file) : imageMessage(ctx.data, file, 0))
        }
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageSendFileFlow, [
      makeStep('pick', [Ops.filePick.name], async (ctx) => {
        const result: FilePickOutput = await ctx.run(Ops.filePick, undefined as unknown as void)
        return SR.ok({ file: result.file })
      }),
      makeStep('send', [Ops.messageSend.name], async (ctx) => {
        const file = ctx.data.file as MediaFile | undefined
        if (file) await sendOne(ctx, fileMessage(ctx.data, file))
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageSendLocationFlow, [
      makeStep('pick', [Ops.locationPick.name], async (ctx) => {
        const result: LocationPickOutput = await ctx.run(Ops.locationPick, undefined as unknown as void)
        return SR.ok({ location: result.location })
      }),
      makeStep('send', [Ops.messageSend.name], async (ctx) => {
        const location = ctx.data.location as Location | undefined
        if (location) await sendOne(ctx, locationMessage(ctx.data, location))
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageSendCardFlow, [
      makeStep('pick', [Ops.contactPick.name], async (ctx) => {
        const result: ContactPickOutput = await ctx.run(Ops.contactPick, { source: CandidateSource.Contacts })
        return SR.ok({ userId: result.userId })
      }),
      confirmStep('confirm', '发送名片', '确定发送该联系人名片吗？'),
      makeStep('send', [Ops.messageSend.name], async (ctx) => {
        const userId = str(ctx.data.userId)
        if (userId) await sendOne(ctx, cardMessage(ctx.data, userId))
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageSendVoiceFlow, [
      makeStep('record', [Ops.voiceRecord.name], async (ctx) => {
        const result: VoiceRecordOutput = await ctx.run(Ops.voiceRecord, { maxDurationMs: 60000 })
        return SR.ok({ file: result.file })
      }),
      makeStep('send', [Ops.messageSend.name], async (ctx) => {
        const file = ctx.data.file as MediaFile | undefined
        if (file) await sendOne(ctx, voiceMessage(ctx.data, file))
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageRecallFlow, [
      confirmStep('confirm', '撤回消息', '确定撤回这条消息吗？'),
      makeStep('recall', [Ops.messageRecall.name], async (ctx) => {
        await ctx.run(Ops.messageRecall, { messageId: String(ctx.data.messageId ?? '') })
        return SR.ok({})
      }),
    ])
  )

  // ── 二期消息高阶流程（逐条转发 / 合并转发 / 举报 / 创建话题） ────────────────

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageForwardFlow, [
      makeStep('selectTarget', [], async (ctx) => {
        // 打开转发目标选择页，由用户勾选好友或群聊作为转发目标
        const result = await ctx.presentForResult<{ targets: ForwardTarget[] }>({
          type: PageIds.forwardTarget,
          props: {
            mode: 'single',
            messageIds: Array.isArray(ctx.data.messageIds) ? ctx.data.messageIds : [],
          },
        })
        if (result.kind === 'back') return SR.back()
        return SR.ok({ targets: result.value.targets ?? [] })
      }),
      makeStep('forward', [Ops.messageForward.name], async (ctx) => {
        const messageIds = Array.isArray(ctx.data.messageIds) ? (ctx.data.messageIds as string[]) : []
        const targets = Array.isArray(ctx.data.targets) ? (ctx.data.targets as ForwardTarget[]) : []
        if (messageIds.length > 0 && targets.length > 0) {
          await ctx.run(Ops.messageForward, { messageIds, targets })
        }
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageForwardCombineFlow, [
      makeStep('selectTarget', [], async (ctx) => {
        // 打开转发目标选择页，确认合并转发的目标会话
        const result = await ctx.presentForResult<{ targets: ForwardTarget[] }>({
          type: PageIds.forwardTarget,
          props: {
            mode: 'combine',
            messageIds: Array.isArray(ctx.data.messageIds) ? ctx.data.messageIds : [],
          },
        })
        if (result.kind === 'back') return SR.back()
        return SR.ok({ targets: result.value.targets ?? [] })
      }),
      makeStep('forwardCombine', [Ops.messageForwardCombine.name], async (ctx) => {
        const messageIds = Array.isArray(ctx.data.messageIds) ? (ctx.data.messageIds as string[]) : []
        const targets = Array.isArray(ctx.data.targets) ? (ctx.data.targets as ForwardTarget[]) : []
        if (messageIds.length > 0 && targets.length > 0) {
          await ctx.run(Ops.messageForwardCombine, {
            messageIds,
            targets,
            title: str(ctx.data.title) ?? '聊天记录',
            summary: str(ctx.data.summary) ?? '',
            compatibleText: str(ctx.data.compatibleText),
          })
        }
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.messageReportFlow, [
      makeStep('fillReason', [], async (ctx) => {
        // 打开消息举报页，选择举报类别并选填补充说明
        const result = await ctx.presentForResult<{ tag: string; reason?: string }>({
          type: PageIds.reportMessage,
          props: {
            messageId: str(ctx.data.messageId) ?? '',
          },
        })
        if (result.kind === 'back') return SR.back()
        return SR.ok({ tag: result.value.tag, reason: result.value.reason })
      }),
      makeStep('report', [Ops.messageReport.name], async (ctx) => {
        await ctx.run(Ops.messageReport, {
          messageId: String(ctx.data.messageId ?? ''),
          tag: String(ctx.data.tag ?? '其他'),
          reason: str(ctx.data.reason),
        })
        return SR.ok({})
      }),
    ])
  )

  flows.push(
    createEmFlow<FlowData>(FlowNames.threadCreateFlow, [
      makeStep('create', [Ops.threadCreate.name], async (ctx) => {
        // 调用 thread.create 创建群话题，并把新 threadId 存入流程数据
        const res: ThreadCreateOutput = await ctx.run(Ops.threadCreate, {
          groupId: String(ctx.data.groupId ?? ''),
          messageId: String(ctx.data.messageId ?? ''),
          name: str(ctx.data.name) ?? '话题讨论',
        })
        return SR.ok({ threadId: res.thread.threadId })
      }),
      navStep('openThread', { type: PageIds.threadChat }, (data) => ({
        groupId: String(data.groupId ?? ''),
        threadId: String(data.threadId ?? ''),
      })),
    ])
  )

  return flows
}

/** 组装流程操作的返回输出（group.createFlow 与 thread.createFlow 返回非空输出）。 */
export function flowOutput(flowName: string, output: Record<string, unknown>): unknown {
  if (flowName === FlowNames.groupCreateFlow) {
    return { groupId: String(output.groupId ?? '') }
  }
  if (flowName === FlowNames.threadCreateFlow) {
    return { threadId: String(output.threadId ?? '') }
  }
  return undefined
}

/** 内置流程运行时的初始会话数据默认值。 */
export function flowInitialDefaults(flowName: string): Record<string, unknown> {
  if (flowName === FlowNames.groupCreateFlow) {
    return { allowMemberInvite: true, memberIds: [] }
  }
  return {}
}

