<template>
  <!-- 群话题列表页（PageIds.threadList）：拉取并展示当前群组的全部话题，点击进入话题聊天页 -->
  <div class="emk-page emk-thread-list-page" data-emk-page="threadList">
    <header class="emk-page-header">
      <button v-if="showBack" type="button" class="emk-back-btn" data-emk-thread-list-back @click="$emit('back')">
        ‹
      </button>
      <h2 class="emk-page-title">群话题（{{ threads.length }}）</h2>
      <span class="emk-header-spacer" />
    </header>

    <div class="emk-thread-list-body">
      <div v-if="loading && threads.length === 0" class="emk-thread-empty">加载群话题中...</div>
      <div v-else-if="threads.length === 0" class="emk-thread-empty" data-emk-thread-empty>
        暂无群话题，可在群消息菜单中点击「发起话题」创建
      </div>

      <button
        v-for="item in threads"
        :key="item.threadId"
        type="button"
        class="emk-thread-card"
        :data-emk-thread-item="item.threadId"
        @click="onOpenThread(item)"
      >
        <div class="emk-thread-card-head">
          <span class="emk-thread-card-title"># {{ item.threadName || '未命名话题' }}</span>
          <span class="emk-thread-card-badge">{{ item.messageCount }} 条回复</span>
        </div>
        <div v-if="item.lastMessagePreview" class="emk-thread-card-preview">
          {{ item.lastMessageFrom ? `${item.lastMessageFrom}: ` : '' }}{{ item.lastMessagePreview }}
        </div>
        <div class="emk-thread-card-meta">
          <span>成员 {{ item.memberCount }} 人</span>
          <span>{{ formatTime(item.lastMessageAt || item.createdAt) }}</span>
        </div>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 群话题列表页：挂载时调用 Ops.threadLoadList 拉取话题列表，并通过 useThreads 响应式订阅变化。
import { onMounted, ref } from 'vue'
import {
  defaultKit,
  Intents,
  Ops,
  useThreads,
  type ChatThreadInfo,
  type Kit,
} from '@emkit/vue'

const props = withDefaults(
  defineProps<{
    /** 目标群组 ID */
    groupId: string
    /** 是否展示返回按钮 */
    showBack?: boolean
    /** 当前 Kit 实例 */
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

// 加载状态指示器
const loading = ref(false)
// 订阅当前群组的话题列表快照
const threads = useThreads(
  () => props.groupId,
  () => props.kit
)

onMounted(async () => {
  if (!props.groupId) return
  loading.value = true
  try {
    await props.kit.run(Ops.threadLoadList, {
      groupId: props.groupId,
      limit: 20,
    })
  } catch {
    // 加载失败时保留已有缓存列表，不阻断页面展示
  } finally {
    loading.value = false
  }
})

/** 点击单个话题卡片：发出 message.threadTap 意图进入话题聊天页 */
function onOpenThread(item: ChatThreadInfo): void {
  void props.kit.intents.emit(Intents.messageThreadTap, {
    groupId: item.parentId || props.groupId,
    threadId: item.threadId,
    messageId: item.messageId,
  })
}

/** 格式化话题活跃时间 */
function formatTime(ts?: number): string {
  if (!ts) return ''
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}
</script>

<style scoped>
.emk-thread-list-page {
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
.emk-thread-list-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.emk-thread-empty {
  padding: 40px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--emk-muted, #7e8c88);
}
.emk-thread-card {
  width: 100%;
  text-align: left;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-bg, #f7f9f8);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.emk-thread-card:hover {
  border-color: var(--emk-brand, #0e8a78);
  background: var(--emk-brand-soft, #eef8f5);
}
.emk-thread-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.emk-thread-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-thread-card-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--emk-brand-soft, #dff2ed);
  color: var(--emk-brand, #0e8a78);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.emk-thread-card-preview {
  font-size: 12.5px;
  color: var(--emk-muted, #5c6c68);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-thread-card-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}
</style>
