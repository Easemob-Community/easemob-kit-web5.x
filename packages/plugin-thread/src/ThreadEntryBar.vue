<template>
  <!-- 群消息气泡下方的话题入口条：仅当群消息携带 threadInfo 时渲染翡翠绿风格入口 -->
  <button
    v-if="threadInfo"
    type="button"
    class="emk-thread-entry"
    data-emk-thread-entry
    :data-thread-id="threadInfo.threadId"
    @click.stop="onOpenThread"
  >
    <span class="emk-thread-icon" aria-hidden="true">#</span>
    <span class="emk-thread-name">{{ threadInfo.threadName || '话题讨论' }}</span>
    <span class="emk-thread-count" data-emk-thread-count>{{ threadInfo.messageCount }} 条回复</span>
    <span class="emk-thread-arrow" aria-hidden="true">›</span>
  </button>
</template>

<script setup lang="ts">
// 群话题入口条组件：挂载在 SlotIds.messageBubbleBottom，点击发出 Intents.messageThreadTap。
import { computed } from 'vue'
import {
  ConversationType,
  defaultKit,
  Intents,
  type ChatThreadInfo,
  type Kit,
  type Message,
} from '@emkit/vue'

const props = withDefaults(
  defineProps<{
    /** 当前消息实体 */
    message: Message
    /** 当前 Kit 实例 */
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

/** 仅群聊消息且带有 threadInfo 时才展示话题入口条 */
const threadInfo = computed<ChatThreadInfo | undefined>(() => {
  if (props.message.conversationType !== ConversationType.Group) return undefined
  return props.message.threadInfo
})

/** 点击入口条：发出 message.threadTap 意图进入话题聊天页 */
function onOpenThread(): void {
  const info = threadInfo.value
  if (!info) return
  void props.kit.intents.emit(Intents.messageThreadTap, {
    groupId: info.parentId || props.message.conversationId,
    threadId: info.threadId,
    messageId: props.message.messageId,
  })
}
</script>

<style scoped>
/* 翡翠绿风格话题入口条，与 Kit 整体视觉保持一致 */
.emk-thread-entry {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  margin-top: 2px;
  padding: 5px 10px;
  border-radius: 10px;
  border: 1px solid rgba(14, 138, 120, 0.28);
  background: var(--emk-brand-soft, #e5f5f1);
  color: var(--emk-brand, #0e8a78);
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.emk-thread-entry:hover {
  background: #d6efe9;
  border-color: var(--emk-brand, #0e8a78);
}
.emk-thread-icon {
  font-weight: 700;
  font-size: 13px;
  flex-shrink: 0;
}
.emk-thread-name {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 180px;
}
.emk-thread-count {
  font-size: 11px;
  color: #0b6e60;
  white-space: nowrap;
  flex-shrink: 0;
}
.emk-thread-arrow {
  font-size: 15px;
  line-height: 1;
  flex-shrink: 0;
}
</style>
