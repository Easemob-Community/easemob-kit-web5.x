// @emkit/plugin-thread：独立外部群话题（Thread）插件包。
// 严格遵循 AGENTS.md 插件规范，仅通过 Kit 公开扩展点挂载，不修改 Kit 核心页面代码。

import {
  ActionListIds,
  ConversationType,
  FlowNames,
  formatMessagePreview,
  GroupDetailActionsActions,
  Intents,
  MessageLongPressActions,
  PageIds,
  SlotIds,
  type EmPlugin,
  type Message,
} from '@emkit/vue'
import ThreadEntryBar from './ThreadEntryBar.vue'
import ThreadListPage from './ThreadListPage.vue'
import ThreadChatPage from './ThreadChatPage.vue'

/** 根据原消息内容生成默认话题标题（截断至 20 字） */
function buildDefaultThreadName(message: Message): string {
  const preview = formatMessagePreview(message).trim()
  if (!preview) return '话题讨论'
  return preview.length > 20 ? `${preview.slice(0, 20)}...` : preview
}

/**
 * 创建群话题独立外部插件（id: 'plugin.thread'）：
 * - 扩展群聊消息的 ActionListIds.messageLongPress（thread 动作：发起或进入话题）
 * - 扩展 ActionListIds.groupDetailActions（thread 动作：进入群话题列表）
 * - 挂载 SlotIds.messageBubbleBottom：当群消息带有 threadInfo 时渲染翡翠绿话题入口条
 * - 注册 PageIds.threadList（ThreadListPage）与 PageIds.threadChat（ThreadChatPage）
 */
export function createThreadPlugin(): EmPlugin {
  return {
    id: 'plugin.thread',
    version: '0.2.0',
    requires: {
      kit: '>=0.2.0',
    },
    install(api) {
      // 1. 注册群话题列表页与话题聊天页
      api.pages.register(PageIds.threadList, ThreadListPage)
      api.pages.register(PageIds.threadChat, ThreadChatPage)

      // 2. 扩展群聊消息的长按菜单「话题」动作（单聊消息自动隐藏）
      api.actions.extend(ActionListIds.messageLongPress, (defaults, ctx, payload) => {
        const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
        const msg = p.message as Message | undefined
        const isGroupMsg = msg?.conversationType === ConversationType.Group
        const hasThread = Boolean(msg?.threadInfo)
        return defaults.map((act) => {
          if (act.id !== MessageLongPressActions.thread) return act
          return {
            ...act,
            label: hasThread ? '进入话题' : '发起话题',
            visible: isGroupMsg,
            perform: async () => {
              if (!msg || !isGroupMsg) return
              if (msg.threadInfo && ctx.emitIntent) {
                // 已有话题则直接发出 message.threadTap 意图进入话题聊天页
                await ctx.emitIntent(Intents.messageThreadTap, {
                  groupId: msg.threadInfo.parentId || msg.conversationId,
                  threadId: msg.threadInfo.threadId,
                  messageId: msg.messageId,
                })
                return
              }
              if (ctx.runFlow) {
                // 尚无话题则启动 thread.createFlow 创建话题并自动进入话题页
                await ctx.runFlow(FlowNames.threadCreateFlow, {
                  groupId: msg.conversationId,
                  messageId: msg.messageId,
                  name: buildDefaultThreadName(msg),
                })
              }
            },
          }
        })
      })

      // 3. 扩展群详情页的「话题」操作入口，点击进入群话题列表页
      api.actions.extend(ActionListIds.groupDetailActions, (defaults, ctx, payload) => {
        const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
        const groupId = String(p.groupId ?? '')
        return defaults.map((act) => {
          if (act.id !== GroupDetailActionsActions.thread) return act
          return {
            ...act,
            label: '群话题',
            visible: Boolean(groupId),
            perform: async () => {
              if (!groupId || !ctx.emitIntent) return
              await ctx.emitIntent(Intents.groupDetailThreadsTap, { groupId })
            },
          }
        })
      })

      // 4. 挂载消息气泡下方插槽，群消息带 threadInfo 时渲染话题入口条
      api.slots.register(SlotIds.messageBubbleBottom, (ctx) => {
        if (!ctx.message || ctx.message.conversationType !== ConversationType.Group || !ctx.message.threadInfo) {
          return null
        }
        return ThreadEntryBar
      })
    },
  }
}

export { ThreadEntryBar, ThreadListPage, ThreadChatPage }
