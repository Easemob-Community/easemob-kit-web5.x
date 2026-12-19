<template>
  <!-- 步骤页面：成员多选（支持好友或群成员来源、preselected/excluded/min/max 约束） -->
  <div class="emk-page emk-step-page" data-emk-page="memberSelect">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">选择成员（{{ selected.length }}）</h2>
      <button
        type="button"
        class="emk-confirm-btn"
        :disabled="!canSubmit"
        data-emk-step-confirm
        @click="onConfirm"
      >
        完成
      </button>
    </header>

    <div class="emk-list">
      <label
        v-for="item in candidates"
        :key="item.userId"
        class="emk-check-row"
      >
        <input
          type="checkbox"
          :value="item.userId"
          :checked="selected.includes(item.userId)"
          :disabled="!selected.includes(item.userId) && selected.length >= max"
          @change="toggle(item.userId)"
        />
        <span>{{ item.label }}</span>
      </label>
    </div>
  </div>
</template>

<script setup lang="ts">
// 成员多选步骤页：只接收输入并交回 { userIds }，不自己跳转
import { computed, onMounted, ref } from 'vue'
import { CandidateSource, defaultKit, Ops, type Kit } from '@emkit/core'
import { useContacts, useGroupMembers } from '../composables'

const props = withDefaults(
  defineProps<{
    source?: CandidateSource
    groupId?: string
    preselected?: string[]
    excluded?: string[]
    min?: number
    max?: number
    kit?: Kit
  }>(),
  {
    source: CandidateSource.Contacts,
    groupId: '',
    preselected: () => [],
    excluded: () => [],
    min: 1,
    max: 50,
    kit: () => defaultKit,
  }
)

const emit = defineEmits<{
  (e: 'complete', value: { userIds: string[] }): void
  (e: 'back'): void
}>()

const contacts = useContacts(props.kit)
const groupMembers = useGroupMembers(() => props.groupId, props.kit)
const selected = ref<string[]>([...props.preselected])

onMounted(() => {
  if (props.source === CandidateSource.Contacts && contacts.value.length === 0) {
    void props.kit.run(Ops.contactLoadList, undefined as unknown as void).catch(() => {})
  }
})

const candidates = computed(() => {
  const excludedSet = new Set(props.excluded)
  if (props.source === CandidateSource.GroupMembers) {
    return groupMembers.value
      .filter((m) => !excludedSet.has(m.userId))
      .map((m) => ({ userId: m.userId, label: m.userId }))
  }
  return contacts.value
    .filter((u) => !excludedSet.has(u.userId))
    .map((u) => ({ userId: u.userId, label: u.nickname || u.userId }))
})

const canSubmit = computed(() => selected.value.length >= props.min && selected.value.length <= props.max)

function toggle(userId: string): void {
  const idx = selected.value.indexOf(userId)
  if (idx >= 0) {
    selected.value.splice(idx, 1)
  } else if (selected.value.length < props.max) {
    selected.value.push(userId)
  }
}

function onConfirm(): void {
  if (!canSubmit.value) return
  emit('complete', { userIds: [...selected.value] })
}
</script>

<style scoped>
.emk-step-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--emk-surface, #ffffff);
}
.emk-page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-back-btn {
  border: none;
  background: transparent;
  font-size: 20px;
  cursor: pointer;
}
.emk-page-title {
  margin: 0;
  font-size: 15px;
}
.emk-confirm-btn {
  padding: 5px 12px;
  border: none;
  border-radius: 6px;
  background: var(--emk-brand, #0e8a78);
  color: #fff;
  cursor: pointer;
}
.emk-confirm-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.emk-check-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  cursor: pointer;
}
</style>
