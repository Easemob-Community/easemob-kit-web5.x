<template>
  <!-- 通用消息气泡容器：按全局注册的渲染器渲染内容，支持右键菜单与桌面悬停操作栏 -->
  <div
    class="emk-msg-row"
    :class="{ 'is-self': isSelf }"
    :data-message-id="message.messageId"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @contextmenu.prevent="openMenu"
  >
    <div class="emk-msg-avatar">{{ senderInitial }}</div>

    <div class="emk-msg-body-wrap">
      <div class="emk-msg-meta">
        <span class="emk-msg-sender">{{ message.from }}</span>
        <span v-if="message.status === MessageStatus.Sending" class="emk-msg-status">发送中...</span>
        <button
          v-else-if="message.status === MessageStatus.Failed"
          type="button"
          class="emk-msg-retry"
          @click="onResend"
        >
          发送失败，点击重发
        </button>
      </div>

      <div class="emk-msg-bubble-line">
        <div class="emk-msg-bubble" :class="isSelf ? 'emk-msg-bubble--self' : 'emk-msg-bubble--peer'">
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

        <!-- 桌面端悬停快速操作栏 -->
        <div v-if="showHoverBar && hovered" class="emk-msg-hover-bar">
          <button type="button" class="emk-msg-more-btn" @click="openMenu">更多</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 消息气泡外壳：动态查找 kit.messages.getRenderer(message.type)
import { computed, ref } from 'vue'
import {
  ActionListIds,
  defaultKit,
  MessageDirection,
  MessageStatus,
  Ops,
  type Kit,
  type Message,
} from '@emkit/core'
import TextBubble from '../renderers/TextBubble.vue'

const props = withDefaults(
  defineProps<{
    message: Message
    kit?: Kit
    showHoverBar?: boolean
  }>(),
  {
    kit: () => defaultKit,
    showHoverBar: true,
  }
)

const hovered = ref(false)
const isSelf = computed(() => props.message.direction === MessageDirection.Send)
const senderInitial = computed(() => (props.message.from || '?').slice(0, 1).toUpperCase())
const resolvedRenderer = computed(() => props.kit.messages.getRenderer(props.message.type))

function isComponent(val: unknown): val is Record<string, unknown> {
  return Boolean(val && (typeof val === 'object' || typeof val === 'function'))
}

function openMenu(): void {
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
}
.emk-msg-row.is-self {
  flex-direction: row-reverse;
}
.emk-msg-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 13px;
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
.emk-msg-more-btn {
  border: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-muted, #7e8c88);
  border-radius: 999px;
  font-size: 11px;
  padding: 2px 8px;
  cursor: pointer;
}
</style>
