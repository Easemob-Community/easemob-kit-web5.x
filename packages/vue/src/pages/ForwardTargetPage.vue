<template>
  <!-- 转发目标会话选择页：支持搜索，从好友与群聊中多选转发目标，返回 { targets } -->
  <div class="emk-page emk-forward-target-page" data-emk-page="forwardTarget">
    <header class="emk-page-header">
      <button v-if="showBack" type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">{{ mode === 'combine' ? '合并转发给' : '转发给' }}</h2>
      <button
        type="button"
        class="emk-confirm-btn"
        data-emk-forward-confirm
        :disabled="selectedKeys.size === 0"
        @click="onConfirm"
      >
        发送({{ selectedKeys.size }})
      </button>
    </header>

    <div class="emk-search-bar">
      <input
        v-model="keyword"
        type="text"
        class="emk-search-input"
        placeholder="搜索好友或群聊"
        aria-label="搜索转发目标"
      />
    </div>

    <div class="emk-target-body">
      <div v-if="filteredContacts.length > 0" class="emk-target-section">
        <div class="emk-section-title">好友</div>
        <button
          v-for="u in filteredContacts"
          :key="`single:${u.userId}`"
          type="button"
          class="emk-target-row"
          :class="{ 'is-selected': selectedKeys.has(`single:${u.userId}`) }"
          :data-target-id="u.userId"
          @click="toggleTarget(ConversationType.Single, u.userId)"
        >
          <span class="emk-target-check">{{ selectedKeys.has(`single:${u.userId}`) ? '✓' : '' }}</span>
          <span class="emk-target-name">{{ u.nickname || u.userId }}</span>
          <span class="emk-target-id">{{ u.userId }}</span>
        </button>
      </div>

      <div v-if="filteredGroups.length > 0" class="emk-target-section">
        <div class="emk-section-title">群聊</div>
        <button
          v-for="g in filteredGroups"
          :key="`group:${g.groupId}`"
          type="button"
          class="emk-target-row"
          :class="{ 'is-selected': selectedKeys.has(`group:${g.groupId}`) }"
          :data-target-id="g.groupId"
          @click="toggleTarget(ConversationType.Group, g.groupId)"
        >
          <span class="emk-target-check">{{ selectedKeys.has(`group:${g.groupId}`) ? '✓' : '' }}</span>
          <span class="emk-target-name">{{ g.name || g.groupId }}</span>
          <span class="emk-target-id">群聊</span>
        </button>
      </div>

      <div v-if="filteredContacts.length === 0 && filteredGroups.length === 0" class="emk-empty">
        暂无可选会话
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 转发目标选择步骤页：遵循步骤页规范，仅接收输入并通过 complete({ targets }) 返回结果
import { computed, onMounted, ref } from 'vue'
import {
  ConversationType,
  defaultKit,
  Ops,
  type ForwardTarget,
  type Kit,
} from '@emkit/core'
import { useContacts, useGroups } from '../composables'

const props = withDefaults(
  defineProps<{
    mode?: 'single' | 'combine'
    showBack?: boolean
    kit?: Kit
  }>(),
  {
    mode: 'single',
    showBack: true,
    kit: () => defaultKit,
  }
)

const emit = defineEmits<{
  (e: 'complete', value: { targets: ForwardTarget[] }): void
  (e: 'back'): void
}>()

const contacts = useContacts(props.kit)
const groups = useGroups(props.kit)
const keyword = ref('')
const selectedKeys = ref<Set<string>>(new Set())

onMounted(() => {
  // 若本地列表为空则自动拉取好友与群组列表
  if (contacts.value.length === 0) {
    void props.kit.run(Ops.contactLoadList, undefined as unknown as void).catch(() => {})
  }
  if (groups.value.length === 0) {
    void props.kit.run(Ops.groupLoadJoined, {}).catch(() => {})
  }
})

const filteredContacts = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return contacts.value
  return contacts.value.filter(
    (u) => u.userId.toLowerCase().includes(kw) || (u.nickname ?? '').toLowerCase().includes(kw)
  )
})

const filteredGroups = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return groups.value
  return groups.value.filter(
    (g) => g.groupId.toLowerCase().includes(kw) || (g.name ?? '').toLowerCase().includes(kw)
  )
})

function toggleTarget(type: ConversationType, conversationId: string): void {
  const key = `${type}:${conversationId}`
  const next = new Set(selectedKeys.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  selectedKeys.value = next
}

function onConfirm(): void {
  const targets: ForwardTarget[] = []
  for (const key of selectedKeys.value) {
    const sep = key.indexOf(':')
    if (sep <= 0) continue
    const type = key.slice(0, sep) as ConversationType
    const conversationId = key.slice(sep + 1)
    targets.push({ conversationId, type })
  }
  emit('complete', { targets })
}
</script>

<style scoped>
.emk-forward-target-page {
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
.emk-confirm-btn {
  padding: 5px 12px;
  border: none;
  border-radius: 8px;
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.emk-confirm-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.emk-search-bar {
  padding: 8px 12px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-search-input {
  width: 100%;
  height: 34px;
  padding: 0 10px;
  border: none;
  border-radius: 8px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-ink, #16201e);
  font-size: 13px;
  outline: none;
  box-sizing: border-box;
}
.emk-target-body {
  flex: 1;
  overflow-y: auto;
  padding: 8px 12px;
}
.emk-section-title {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--emk-muted, #7e8c88);
  padding: 6px 4px;
}
.emk-target-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--emk-ink, #16201e);
  font-size: 13.5px;
  cursor: pointer;
  text-align: left;
}
.emk-target-row:hover {
  background: var(--emk-soft, #edf3f1);
}
.emk-target-row.is-selected .emk-target-check {
  border-color: var(--emk-brand, #0e8a78);
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
}
.emk-target-check {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  border: 1.5px solid var(--emk-line, #cbd5d2);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  flex-shrink: 0;
}
.emk-target-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-target-id {
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}
.emk-empty {
  padding: 40px 16px;
  text-align: center;
  color: var(--emk-muted, #7e8c88);
  font-size: 13px;
}
</style>
