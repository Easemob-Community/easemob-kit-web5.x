<template>
  <!-- builtin.quote 输入栏上方引用预览条（挂载到 composer.top） -->
  <div v-if="activeQuote" class="emk-quote-bar" data-emk-quote-bar>
    <div class="emk-quote-bar-main">
      <span class="emk-quote-bar-label">引用 {{ resolvedSenderName }}：</span>
      <span class="emk-quote-bar-text">{{ activeQuote.msgPreview }}</span>
    </div>
    <button
      type="button"
      class="emk-quote-bar-close"
      title="取消引用"
      aria-label="取消引用"
      data-emk-quote-cancel
      @click="onCancel"
    >
      ×
    </button>
  </div>
</template>

<script setup lang="ts">
// 引用预览条：实时监听 quote.changed 事件，展示当前会话待发送的引用消息
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { defaultKit, EventNames, type Kit, type QuoteRef } from '@emkit/core'
import { useUser } from '../../composables'

const props = withDefaults(
  defineProps<{
    conversationId?: string
    pendingQuote?: QuoteRef | null
    onClearQuote?: () => void
    kit?: Kit
  }>(),
  {
    conversationId: '',
    pendingQuote: null,
    onClearQuote: undefined,
    kit: () => defaultKit,
  }
)

const activeQuote = ref<QuoteRef | null>(props.pendingQuote ?? null)
// 订阅被引用发送者资料，引用预览条优先展示昵称
const senderUser = useUser(
  () => activeQuote.value?.msgSender ?? '',
  () => props.kit
)
const resolvedSenderName = computed(
  () => senderUser.value?.nickname?.trim() || activeQuote.value?.msgSender || ''
)
let unsubscribe: (() => void) | null = null

watch(
  () => props.pendingQuote,
  (val) => {
    activeQuote.value = val ?? null
  }
)

watch(
  () => props.conversationId,
  () => {
    activeQuote.value = props.pendingQuote ?? null
  }
)

onMounted(() => {
  unsubscribe = props.kit.events.on(EventNames.featureCustom, (raw) => {
    const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    if (data.actionId !== 'quote.changed') return
    if (String(data.conversationId ?? '') !== props.conversationId) return
    activeQuote.value = (data.quote as QuoteRef | null) ?? null
  })
})

onUnmounted(() => {
  unsubscribe?.()
  unsubscribe = null
})

function onCancel(): void {
  activeQuote.value = null
  if (props.onClearQuote) {
    props.onClearQuote()
  } else {
    props.kit.events.emit(EventNames.featureCustom, {
      actionId: 'quote.clear',
      conversationId: props.conversationId,
    })
  }
}
</script>

<style scoped>
.emk-quote-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 14px;
  background: var(--emk-soft, #edf3f1);
  border-top: 1px solid var(--emk-line, #e4e9e7);
  font-size: 12px;
  color: var(--emk-ink, #16201e);
}
.emk-quote-bar-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  border-left: 3px solid var(--emk-brand, #0e8a78);
  padding-left: 8px;
}
.emk-quote-bar-label {
  color: var(--emk-brand, #0e8a78);
  font-weight: 600;
  flex-shrink: 0;
}
.emk-quote-bar-text {
  color: var(--emk-muted, #5c6b67);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-quote-bar-close {
  border: none;
  background: transparent;
  color: var(--emk-muted, #7e8c88);
  font-size: 16px;
  cursor: pointer;
  padding: 0 4px;
}
</style>
