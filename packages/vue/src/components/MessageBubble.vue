<template>
  <!-- 通用消息气泡容器：按全局注册的渲染器渲染内容，支持多插槽叠加、多选复选框、跳转高亮与悬停操作栏 -->
  <div
    class="emk-msg-row"
    :class="{
      'is-self': isSelf,
      'is-highlighted': highlighted,
      'is-multiselect': multiSelect,
      'is-selected': selected,
    }"
    :data-message-id="message.messageId"
    :data-emk-highlighted="highlighted ? 'true' : undefined"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @click="onRowClick"
    @contextmenu.prevent="openMenu"
  >
    <!-- 多选态左侧复选框 -->
    <label v-if="multiSelect" class="emk-msg-checkbox" data-emk-msg-checkbox @click.stop>
      <input
        type="checkbox"
        :checked="selected"
        aria-label="选择消息"
        @change="$emit('toggle-select', message.messageId)"
      />
      <span class="emk-msg-checkbox-box" :class="{ 'is-checked': selected }">✓</span>
    </label>

    <EmAvatar
      class="emk-msg-avatar"
      :avatar-url="resolvedAvatarUrl"
      :name="resolvedSenderName"
      :id="message.from"
      :size="36"
      :radius="8"
    />

    <div class="emk-msg-body-wrap">
      <div class="emk-msg-meta">
        <span class="emk-msg-sender">{{ resolvedSenderName }}</span>
        <span v-if="message.status === MessageStatus.Sending" class="emk-msg-status">发送中...</span>
        <button
          v-else-if="message.status === MessageStatus.Failed"
          type="button"
          class="emk-msg-retry"
          @click.stop="onResend"
        >
          发送失败，点击重发
        </button>
        <!-- 消息状态区插槽（如 builtin.edit 的「已编辑」标注，多插件有序叠加） -->
        <SlotOutlet
          :slot-id="SlotIds.messageStatus"
          :kit="kit"
          :message="message"
          :model="message"
        />
      </div>

      <!-- 气泡上方插槽（如 builtin.quote 的引用块，多插件有序叠加） -->
      <div class="emk-msg-slot-top" data-emk-slot="message.bubbleTop">
        <SlotOutlet
          :slot-id="SlotIds.messageBubbleTop"
          :kit="kit"
          :message="message"
          :model="message"
        />
      </div>

      <div class="emk-msg-bubble-line">
        <div
          class="emk-msg-bubble"
          :class="[
            isFrameless ? 'emk-msg-bubble--frameless' : isSelf ? 'emk-msg-bubble--self' : 'emk-msg-bubble--peer',
          ]"
          :data-emk-frameless="isFrameless ? 'true' : undefined"
        >
          <slot :message="message">
            <component
              :is="resolvedRenderer"
              v-if="isComponent(resolvedRenderer)"
              :message="message"
              :kit="kit"
            />
            <TextBubble v-else :message="message" />
          </slot>
        </div>

        <!-- 桌面端悬停快速操作栏（多选态隐藏） -->
        <div v-if="showHoverBar && hovered && !multiSelect" class="emk-msg-hover-bar" @click.stop>
          <button
            v-for="act in quickHoverActions"
            :key="act.id"
            type="button"
            class="emk-msg-quick-btn"
            :data-emk-hover-action="act.id"
            @click="act.perform()"
          >
            {{ act.label }}
          </button>
          <button type="button" class="emk-msg-more-btn" data-emk-msg-more @click="openMenu">更多</button>
        </div>
      </div>

      <!-- 气泡下方插槽（如表情回应、翻译结果、话题摘要等，多插件有序叠加不覆盖） -->
      <div class="emk-msg-slot-bottom" data-emk-slot="message.bubbleBottom">
        <SlotOutlet
          :slot-id="SlotIds.messageBubbleBottom"
          :kit="kit"
          :message="message"
          :model="message"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 消息气泡外壳：动态查找 kit.messages.getRenderer(message.type)，并挂载通用消息级插槽
import { computed, ref } from 'vue'
import {
  ActionListIds,
  defaultKit,
  MessageDirection,
  MessageLongPressActions,
  MessageStatus,
  MessageType,
  Ops,
  SlotIds,
  type EmAction,
  type Kit,
  type Message,
  type User,
} from '@emkit/core'
import { useUser } from '../composables'
import EmAvatar from './EmAvatar.vue'
import TextBubble from '../renderers/TextBubble.vue'
import SlotOutlet from './SlotOutlet.vue'

const props = withDefaults(
  defineProps<{
    message: Message
    kit?: Kit
    /** 可选外部传入的发送者资料（未传时自动订阅数据层对应用户） */
    senderProfile?: User
    showHoverBar?: boolean
    /** 是否处于多选模式 */
    multiSelect?: boolean
    /** 多选模式下当前消息是否已被选中 */
    selected?: boolean
    /** 是否处于点击跳转后的短暂高亮态 */
    highlighted?: boolean
  }>(),
  {
    kit: () => defaultKit,
    senderProfile: undefined,
    showHoverBar: true,
    multiSelect: false,
    selected: false,
    highlighted: false,
  }
)

const emit = defineEmits<{
  (e: 'toggle-select', messageId: string): void
}>()

// 悬停状态（用于桌面端展示快捷操作栏）
const hovered = ref(false)
// 是否为当前登录用户发出的消息
const isSelf = computed(() => props.message.direction === MessageDirection.Send)
// 图片、视频、文件、合并转发采用无外框卡片样式，去除多余气泡底色与内边距
const isFrameless = computed(
  () =>
    props.message.type === MessageType.Image ||
    props.message.type === MessageType.Video ||
    props.message.type === MessageType.File ||
    props.message.type === MessageType.Combine
)
// 响应式订阅发送者用户资料，确保改昵称/头像后气泡即时刷新
const subscribedSender = useUser(
  () => props.message.from,
  () => props.kit
)
// 合并外部传入资料与数据层订阅资料（外部未传时使用数据层实时快照）
const activeSenderProfile = computed<User | undefined>(
  () => props.senderProfile ?? subscribedSender.value
)
// 发送者展示名称：优先昵称，回退原始 userId
const resolvedSenderName = computed(
  () => activeSenderProfile.value?.nickname?.trim() || props.message.from || ''
)
// 发送者真实头像 URL
const resolvedAvatarUrl = computed(() => activeSenderProfile.value?.avatarUrl?.trim() || '')
// 解析当前消息类型对应的渲染器组件
const resolvedRenderer = computed(() => props.kit.messages.getRenderer(props.message.type))

/** 桌面端悬停栏展示的高频快捷按钮（引用、转发） */
const quickHoverActions = computed<EmAction[]>(() => {
  if (!hovered.value || props.multiSelect) return []
  const all = props.kit.actions.get(ActionListIds.messageLongPress, {
    message: props.message,
    messageId: props.message.messageId,
    conversationId: props.message.conversationId,
    type: props.message.conversationType,
  })
  const quickIds = new Set<string>([MessageLongPressActions.reply, MessageLongPressActions.forward])
  return all.filter((a) => a.visible !== false && quickIds.has(a.id))
})

function isComponent(val: unknown): val is Record<string, unknown> {
  return Boolean(val && (typeof val === 'object' || typeof val === 'function'))
}

/** 多选模式下点击整行切换勾选态 */
function onRowClick(): void {
  if (props.multiSelect) {
    emit('toggle-select', props.message.messageId)
  }
}

/** 打开消息完整动作菜单（右键或点击「更多」） */
function openMenu(): void {
  if (props.multiSelect) return
  props.kit.presentActions(ActionListIds.messageLongPress, {
    message: props.message,
    messageId: props.message.messageId,
    conversationId: props.message.conversationId,
    type: props.message.conversationType,
  })
}

function onResend(): void {
  void props.kit.run(Ops.messageResend, { messageId: props.message.messageId })
}
</script>

<style scoped>
.emk-msg-row {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 6px 14px;
  border-radius: 10px;
  transition: background-color 0.25s ease;
}
.emk-msg-row.is-self {
  flex-direction: row-reverse;
}
.emk-msg-row.is-multiselect {
  cursor: pointer;
}
.emk-msg-row.is-selected {
  background: rgba(14, 138, 120, 0.08);
}
/* 跳转定位高亮脉冲动画 */
.emk-msg-row.is-highlighted {
  background: rgba(14, 138, 120, 0.18);
}
.emk-msg-checkbox {
  display: inline-flex;
  align-items: center;
  margin-top: 8px;
  cursor: pointer;
  flex-shrink: 0;
}
.emk-msg-checkbox input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}
.emk-msg-checkbox-box {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1.5px solid var(--emk-line, #cbd5d2);
  background: var(--emk-surface, #ffffff);
  color: transparent;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}
.emk-msg-checkbox-box.is-checked {
  border-color: var(--emk-brand, #0e8a78);
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
}
.emk-msg-avatar {
  flex-shrink: 0;
}
.emk-msg-body-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 72%;
}
.emk-msg-row.is-self .emk-msg-body-wrap {
  align-items: flex-end;
}
.emk-msg-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}
.emk-msg-retry {
  border: none;
  background: transparent;
  color: var(--emk-danger, #e5484d);
  font-size: 11px;
  cursor: pointer;
  padding: 0;
}
.emk-msg-slot-top:empty,
.emk-msg-slot-bottom:empty {
  display: none;
}
.emk-msg-slot-top,
.emk-msg-slot-bottom {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.emk-msg-bubble-line {
  display: flex;
  align-items: center;
  gap: 6px;
}
.emk-msg-row.is-self .emk-msg-bubble-line {
  flex-direction: row-reverse;
}
.emk-msg-bubble {
  padding: 10px 12px;
  border-radius: var(--emk-radius-md, 12px);
  box-shadow: 0 1px 2px rgba(16, 36, 32, 0.06);
}
.emk-msg-bubble--self {
  background: var(--emk-bubble-self, #0e8a78);
  color: var(--emk-bubble-self-ink, #ffffff);
}
.emk-msg-bubble--peer {
  background: var(--emk-bubble-peer, #ffffff);
  color: var(--emk-bubble-peer-ink, #16201e);
}
/* 图片 / 视频 / 文件 / 合并转发无外框模式：移除外层底色、内边距与多余阴影 */
.emk-msg-bubble--frameless {
  padding: 0;
  background: transparent;
  box-shadow: none;
  border-radius: 0;
}
.emk-msg-hover-bar {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.emk-msg-quick-btn,
.emk-msg-more-btn {
  border: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-muted, #7e8c88);
  border-radius: 999px;
  font-size: 11px;
  padding: 2px 8px;
  cursor: pointer;
  white-space: nowrap;
}
.emk-msg-quick-btn:hover,
.emk-msg-more-btn:hover {
  color: var(--emk-brand, #0e8a78);
  border-color: var(--emk-brand-soft, #d9ece8);
}
</style>
