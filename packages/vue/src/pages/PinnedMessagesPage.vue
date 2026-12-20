<template>
  <!-- 会话置顶消息列表页：展示当前会话全部置顶消息，支持点击跳转高亮原消息或取消置顶 -->
  <div class="emk-page emk-pinned-page" data-emk-page="pinnedMessages">
    <header class="emk-page-header">
      <button v-if="showBack" type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">置顶消息（{{ pinnedItems.length }}）</h2>
      <span class="emk-header-spacer" />
    </header>

    <div class="emk-pinned-body">
      <div v-if="pinnedItems.length === 0" class="emk-empty">暂无置顶消息</div>

      <div
        v-for="item in pinnedItems"
        :key="item.messageId"
        class="emk-pinned-item"
        :data-pinned-id="item.messageId"
      >
        <button type="button" class="emk-pinned-main" @click="onJump(item.messageId)">
          <div class="emk-pinned-preview">{{ previewOf(item.messageId) }}</div>
          <div class="emk-pinned-meta">
            <span>由 {{ item.operatorId || '成员' }} 置顶</span>
            <span>{{ formatTime(item.pinnedAt) }}</span>
          </div>
        </button>
        <button
          type="button"
          class="emk-unpin-btn"
          data-emk-unpin-btn
          @click="onUnpin(item.messageId)"
        >
          取消置顶
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 置顶消息列表页：订阅 usePinnedMessages，点击条目跳转原消息并关闭当前页
import { onMounted } from 'vue'
import {
  ConversationType,
  defaultKit,
  EventNames,
  formatMessagePreview,
  Ops,
  type Kit,
} from '@emkit/core'
import { usePinnedMessages } from '../composables'

const props = withDefaults(
  defineProps<{
    conversationId: string
    type?: ConversationType
    showBack?: boolean
    kit?: Kit
  }>(),
  {
    type: ConversationType.Single,
    showBack: true,
    kit: () => defaultKit,
  }
)

const emit = defineEmits<{
  (e: 'back'): void
}>()

const pinnedItems = usePinnedMessages(
  () => props.conversationId,
  () => props.kit
)

onMounted(() => {
  if (props.conversationId) {
    void props.kit
      .run(Ops.messageLoadPinned, {
        conversationId: props.conversationId,
        type: props.type,
      })
      .catch(() => {})
  }
})

/** 获取置顶消息的摘要文案 */
function previewOf(messageId: string): string {
  const msg = props.kit.getMessageSnapshot(messageId)
  if (!msg) return `消息 #${messageId}`
  const text = formatMessagePreview(msg)
  return msg.from ? `${msg.from}: ${text}` : text
}

/** 点击置顶消息：关闭置顶列表页并通知聊天页滚动高亮目标消息 */
function onJump(messageId: string): void {
  props.kit.events.emit(EventNames.featureCustom, {
    actionId: 'chat.scrollToMessage',
    messageId,
  })
  emit('back')
}

/** 取消置顶单条消息 */
async function onUnpin(messageId: string): Promise<void> {
  try {
    await props.kit.run(Ops.messageUnpin, { messageId })
  } catch (err) {
    // 捕获取消置顶失败异常，通过 feedback 事件通知宿主，避免未捕获异常
    const raw = err instanceof Error ? err.message : String(err ?? '')
    props.kit.events.emit(EventNames.feedback, {
      kind: 'error',
      messageKey: 'message.unpinFailed',
      message: raw ? `取消置顶失败：${raw}` : '取消置顶失败，请稍后重试',
    })
  }
}

function formatTime(ts: number): string {
  if (!ts) return ''
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}
</script>

<style scoped>
.emk-pinned-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--emk-surface, #ffffff);
}
.emk-page-header {
  height: 50px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-back-btn {
  border: none;
  background: transparent;
  font-size: 22px;
  color: var(--emk-ink, #16201e);
  cursor: pointer;
}
.emk-page-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
}
.emk-header-spacer {
  width: 24px;
}
.emk-pinned-body {
  flex: 1;
  overflow-y: auto;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.emk-empty {
  padding: 40px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--emk-muted, #7e8c88);
}
.emk-pinned-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 10px;
  background: var(--emk-bg, #f7f9f8);
}
.emk-pinned-main {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  padding: 0;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.emk-pinned-preview {
  font-size: 13.5px;
  color: var(--emk-ink, #16201e);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-pinned-meta {
  display: flex;
  gap: 10px;
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}
.emk-unpin-btn {
  padding: 5px 10px;
  border: 1px solid var(--emk-line, #d7e0dd);
  border-radius: 7px;
  background: var(--emk-surface, #ffffff);
  color: var(--emk-danger, #e5484d);
  font-size: 12px;
  cursor: pointer;
  flex-shrink: 0;
}
</style>
