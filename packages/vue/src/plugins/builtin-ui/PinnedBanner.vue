<template>
  <!-- builtin.pin 聊天页顶部置顶横幅（挂载到 chat.banner）：展示最新置顶摘要 + 总数，点击打开置顶消息列表页 -->
  <button
    v-if="pinnedList.length > 0"
    type="button"
    class="emk-pinned-banner"
    data-emk-pinned-banner
    @click="onOpenList"
  >
    <span class="emk-pinned-icon">📌</span>
    <span class="emk-pinned-text">{{ latestPreview }}</span>
    <span class="emk-pinned-count">共 {{ pinnedList.length }} 条 ›</span>
  </button>
</template>

<script setup lang="ts">
// 置顶横幅：订阅当前会话置顶列表，点击触发 Intents.chatPinnedBannerTap
import { computed } from 'vue'
import {
  ConversationType,
  defaultKit,
  formatMessagePreview,
  Intents,
  type Kit,
} from '@emkit/core'
import { usePinnedMessages, useUsers } from '../../composables'

const props = withDefaults(
  defineProps<{
    conversationId?: string
    type?: ConversationType
    kit?: Kit
  }>(),
  {
    conversationId: '',
    type: ConversationType.Single,
    kit: () => defaultKit,
  }
)

const pinnedList = usePinnedMessages(
  () => props.conversationId,
  () => props.kit
)
// 订阅全量用户资料表，置顶横幅实时显示发送者昵称
const users = useUsers(() => props.kit)

/** 最新一条置顶消息的内容摘要 */
const latestPreview = computed(() => {
  const latest = pinnedList.value[0]
  if (!latest) return ''
  const msg = props.kit.getMessageSnapshot(latest.messageId)
  if (!msg) return `置顶消息 #${latest.messageId}`
  const text = formatMessagePreview(msg)
  const senderName = msg.from ? users.value.get(msg.from)?.nickname?.trim() || msg.from : ''
  return senderName ? `${senderName}: ${text}` : text
})

function onOpenList(): void {
  if (!props.conversationId) return
  void props.kit.intents.emit(Intents.chatPinnedBannerTap, {
    conversationId: props.conversationId,
    type: props.type,
  })
}
</script>

<style scoped>
.emk-pinned-banner {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border: none;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}
.emk-pinned-banner:hover {
  background: var(--emk-soft, #edf3f1);
}
.emk-pinned-icon {
  flex-shrink: 0;
  font-size: 13px;
}
.emk-pinned-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-pinned-count {
  flex-shrink: 0;
  font-size: 11.5px;
  color: var(--emk-brand, #0e8a78);
  font-weight: 500;
}
</style>
