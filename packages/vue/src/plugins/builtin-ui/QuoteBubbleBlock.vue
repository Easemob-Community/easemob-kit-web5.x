<template>
  <!-- builtin.quote 气泡上方引用块（挂载到 message.bubbleTop）：点击跳转并高亮原消息 -->
  <button
    v-if="quote"
    type="button"
    class="emk-quote-block"
    data-emk-quote-block
    :data-quoted-msg-id="quote.msgId"
    @click.stop="onJump"
  >
    <span class="emk-quote-sender">{{ resolvedSenderName }}</span>
    <span class="emk-quote-preview">{{ quote.msgPreview }}</span>
  </button>
</template>

<script setup lang="ts">
// 气泡引用块：点击后触发 Intents.messageQuoteTap，由 ChatPage 平滑滚动并短暂高亮原消息
import { computed } from 'vue'
import { defaultKit, Intents, type Kit, type Message } from '@emkit/core'
import { useUser } from '../../composables'

const props = withDefaults(
  defineProps<{
    message?: Message
    kit?: Kit
  }>(),
  {
    message: undefined,
    kit: () => defaultKit,
  }
)

const quote = computed(() => props.message?.quote ?? null)
// 订阅被引用消息发送者资料，优先展示昵称
const senderUser = useUser(
  () => quote.value?.msgSender ?? '',
  () => props.kit
)
const resolvedSenderName = computed(
  () => senderUser.value?.nickname?.trim() || quote.value?.msgSender || ''
)

function onJump(): void {
  if (!props.message || !quote.value) return
  void props.kit.intents.emit(Intents.messageQuoteTap, {
    messageId: props.message.messageId,
    quotedMessageId: quote.value.msgId,
  })
}
</script>

<style scoped>
.emk-quote-block {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 260px;
  padding: 5px 9px;
  border: none;
  border-left: 3px solid var(--emk-brand, #0e8a78);
  border-radius: 6px;
  background: rgba(14, 138, 120, 0.08);
  color: var(--emk-ink, #16201e);
  font-size: 11.5px;
  text-align: left;
  cursor: pointer;
}
.emk-quote-block:hover {
  background: rgba(14, 138, 120, 0.14);
}
.emk-quote-sender {
  font-weight: 600;
  color: var(--emk-brand, #0e8a78);
  flex-shrink: 0;
}
.emk-quote-preview {
  color: var(--emk-muted, #5c6b67);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
