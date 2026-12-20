// @emkit/plugin-reaction：独立外部表情回应（Reaction）插件包。
// 严格遵循 AGENTS.md 插件规范，仅通过 Kit 公开扩展点挂载，不修改 Kit 核心页面代码。

import {
  ActionListIds,
  EventNames,
  MessageLongPressActions,
  SlotIds,
  type EmPlugin,
  type Message,
} from '@emkit/vue'
import ReactionBar from './ReactionBar.vue'

/** 默认快捷表情列表 */
export const DEFAULT_QUICK_EMOJIS: readonly string[] = ['👍', '❤️', '😂', '😮', '😢', '🙏']

/** 表情回应插件配置项 */
export interface ReactionPluginOptions {
  /** 自定义快捷表情列表，默认 ['👍', '❤️', '😂', '😮', '😢', '🙏'] */
  quickEmojis?: string[]
}

/**
 * 创建消息表情回应独立外部插件（id: 'plugin.reaction'）：
 * - 扩展 ActionListIds.messageLongPress 中的 reaction 动作，点击弹出快捷表情选择器
 * - 挂载 SlotIds.messageBubbleBottom，展示表情回应胶囊条、快捷切换与回应成员详情弹窗
 */
export function createReactionPlugin(options: ReactionPluginOptions = {}): EmPlugin {
  // 若宿主传入非空快捷表情数组则使用宿主配置，否则回退默认列表
  const quickEmojis =
    options.quickEmojis && options.quickEmojis.length > 0
      ? [...options.quickEmojis]
      : [...DEFAULT_QUICK_EMOJIS]

  return {
    id: 'plugin.reaction',
    version: '0.2.0',
    requires: {
      kit: '>=0.2.0',
    },
    install(api) {
      // 1. 扩展消息长按/悬停菜单中的「表情回应」动作
      api.actions.extend(ActionListIds.messageLongPress, (defaults, _ctx, payload) => {
        const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
        const msg = p.message as Message | undefined
        const messageId = String(p.messageId ?? msg?.messageId ?? '')
        const conversationId = String(p.conversationId ?? msg?.conversationId ?? '')
        return defaults.map((act) => {
          if (act.id !== MessageLongPressActions.reaction) return act
          return {
            ...act,
            label: '表情回应',
            visible: Boolean(messageId),
            perform: () => {
              if (!messageId) return
              // 通知对应消息下方的 ReactionBar 展开快捷表情选择器
              api.events.emit(EventNames.featureCustom, {
                actionId: 'reaction.openPicker',
                messageId,
                conversationId,
              })
            },
          }
        })
      })

      // 2. 挂载消息气泡下方插槽，渲染表情回应胶囊条与快捷选择器
      api.slots.register(SlotIds.messageBubbleBottom, (ctx) => {
        if (!ctx.message) return null
        return {
          component: ReactionBar,
          props: {
            quickEmojis,
          },
        }
      })
    },
  }
}

export { ReactionBar }
