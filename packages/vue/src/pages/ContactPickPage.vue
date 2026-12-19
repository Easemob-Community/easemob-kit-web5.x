<template>
  <!-- 步骤页面：单选联系人（如发送名片） -->
  <div class="emk-page emk-step-page" data-emk-page="contactPick">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">选择联系人</h2>
    </header>

    <div class="emk-list">
      <button
        v-for="u in contacts"
        :key="u.userId"
        type="button"
        class="emk-pick-row"
        @click="$emit('complete', { userId: u.userId })"
      >
        {{ u.nickname || u.userId }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 单选联系人步骤页：点击条目立即交回 { userId }
import { onMounted } from 'vue'
import { defaultKit, Ops, type Kit } from '@emkit/core'
import { useContacts } from '../composables'

const props = withDefaults(
  defineProps<{
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

defineEmits<{
  (e: 'complete', value: { userId: string }): void
  (e: 'back'): void
}>()

const contacts = useContacts(props.kit)

onMounted(() => {
  if (contacts.value.length === 0) {
    void props.kit.run(Ops.contactLoadList, undefined as unknown as void).catch(() => {})
  }
})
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
  gap: 8px;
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
.emk-pick-row {
  width: 100%;
  padding: 12px 16px;
  border: none;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
</style>
