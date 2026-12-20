<template>
  <!-- 合并转发聊天记录详情页：拉取并展示合并消息内的子消息列表，支持嵌套合并消息继续展开 -->
  <div class="emk-page emk-combine-detail-page" data-emk-page="combineDetail">
    <header class="emk-page-header">
      <button v-if="showBack" type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">{{ pageTitle }}</h2>
      <span class="emk-header-spacer" />
    </header>

    <div class="emk-combine-detail-body">
      <div v-if="loading" class="emk-state-tip">正在加载聊天记录...</div>
      <div v-else-if="errorMsg" class="emk-state-tip is-error">{{ errorMsg }}</div>
      <div v-else-if="subMessages.length === 0" class="emk-state-tip">暂无聊天记录</div>
      <div v-else class="emk-sub-list">
        <div
          v-for="item in subMessages"
          :key="item.messageId || `${item.from}-${item.timestamp}`"
          class="emk-sub-item"
          data-emk-combine-item
        >
          <div class="emk-sub-avatar">{{ (item.from || '?').slice(0, 1).toUpperCase() }}</div>
          <div class="emk-sub-main">
            <div class="emk-sub-head">
              <span class="emk-sub-sender">{{ item.from }}</span>
              <span class="emk-sub-time">{{ formatTime(item.timestamp) }}</span>
            </div>
            <!-- 若子消息本身为合并转发消息，支持嵌套继续展开 -->
            <button
              v-if="item.type === MessageType.Combine"
              type="button"
              class="emk-sub-nested-btn"
              @click="onOpenNested(item)"
            >
              <strong>{{ item.combine?.title || '聊天记录' }}</strong>
              <span>{{ item.combine?.summary || '[聊天记录]' }}</span>
            </button>
            <div v-else class="emk-sub-content">{{ formatMessagePreview(item) }}</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 合并转发详情页：调用 Ops.messageDownloadCombine 加载子消息列表
import { computed, onMounted, ref, watch } from 'vue'
import {
  defaultKit,
  formatMessagePreview,
  Intents,
  MessageType,
  Ops,
  type Kit,
  type Message,
} from '@emkit/core'

const props = withDefaults(
  defineProps<{
    messageId: string
    showBack?: boolean
    kit?: Kit
  }>(),
  {
    showBack: true,
    kit: () => defaultKit,
  }
)

defineEmits<{
  (e: 'back'): void
}>()

const loading = ref(false)
const errorMsg = ref('')
const subMessages = ref<Message[]>([])

/** 从缓存消息读取合并标题作为页头 */
const pageTitle = computed(() => {
  const msg = props.kit.getMessageSnapshot(props.messageId)
  return msg?.combine?.title || '聊天记录'
})

/** 加载当前合并消息的子消息列表 */
async function loadChildren(): Promise<void> {
  if (!props.messageId) return
  loading.value = true
  errorMsg.value = ''
  try {
    const res = await props.kit.run(Ops.messageDownloadCombine, {
      messageId: props.messageId,
    })
    subMessages.value = res.messages ?? []
  } catch (err) {
    errorMsg.value = err instanceof Error ? err.message : '加载聊天记录失败'
  } finally {
    loading.value = false
  }
}

/** 嵌套合并转发卡片点击继续展开下一层详情 */
function onOpenNested(item: Message): void {
  if (!item.messageId) return
  void props.kit.intents.emit(Intents.messageCombineTap, { messageId: item.messageId })
}

function formatTime(ts?: number): string {
  if (!ts) return ''
  const d = new Date(ts)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${mm}-${dd} ${hh}:${mi}`
}

onMounted(loadChildren)
watch(() => props.messageId, loadChildren)
</script>

<style scoped>
.emk-combine-detail-page {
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
.emk-combine-detail-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px 14px;
}
.emk-state-tip {
  padding: 36px 16px;
  text-align: center;
  color: var(--emk-muted, #7e8c88);
  font-size: 13px;
}
.emk-state-tip.is-error {
  color: var(--emk-danger, #e5484d);
}
.emk-sub-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.emk-sub-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--emk-line, #eff3f2);
}
.emk-sub-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;
}
.emk-sub-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.emk-sub-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}
.emk-sub-sender {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
}
.emk-sub-time {
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}
.emk-sub-content {
  font-size: 13.5px;
  line-height: 1.5;
  color: var(--emk-ink, #16201e);
  word-break: break-word;
}
.emk-sub-nested-btn {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 8px;
  background: var(--emk-bg, #f4f7f6);
  text-align: left;
  cursor: pointer;
  font-size: 12.5px;
  color: var(--emk-ink, #16201e);
}
</style>
