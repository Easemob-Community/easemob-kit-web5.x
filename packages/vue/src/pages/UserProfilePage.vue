<template>
  <!-- 目的地页面：用户资料页，动作按钮由 ActionListIds.userProfileActions 驱动 -->
  <div class="emk-page emk-profile-page" data-emk-page="userProfile">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">用户资料</h2>
    </header>

    <div class="emk-profile-card">
      <div class="emk-avatar-lg">{{ initial }}</div>
      <div class="emk-profile-name">{{ user?.nickname || userId }}</div>
      <div class="emk-profile-id">ID: {{ userId }}</div>
    </div>

    <div class="emk-profile-actions">
      <button
        v-for="act in actions"
        :key="act.id"
        type="button"
        class="emk-action-btn"
        :class="`is-${act.style || 'default'}`"
        :data-profile-action="act.id"
        @click="act.perform()"
      >
        {{ act.label }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 用户资料页：与上下文无关，既可从通讯录进入，也可在群成员点击流程中复用
import { computed } from 'vue'
import { ActionListIds, defaultKit, type Kit } from '@emkit/core'
import { useUser } from '../composables'

const props = withDefaults(
  defineProps<{
    userId: string
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

defineEmits<{
  (e: 'back'): void
}>()

const user = useUser(() => props.userId, props.kit)
const initial = computed(() => (user.value?.nickname || props.userId || '?').slice(0, 1).toUpperCase())
const actions = computed(() =>
  props.kit.actions.get(ActionListIds.userProfileActions, { userId: props.userId })
)
</script>

<style scoped>
.emk-profile-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--emk-bg, #f2f5f4);
}
.emk-page-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  background: var(--emk-surface, #ffffff);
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
  font-size: 16px;
}
.emk-profile-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 28px 16px;
  background: var(--emk-surface, #ffffff);
  margin-bottom: 12px;
}
.emk-avatar-lg {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  font-weight: 700;
}
.emk-profile-name {
  font-size: 17px;
  font-weight: 600;
}
.emk-profile-id {
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
.emk-profile-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 16px;
}
.emk-action-btn {
  padding: 11px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 10px;
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  font-size: 14px;
  cursor: pointer;
}
.emk-action-btn.is-danger {
  color: var(--emk-danger, #e5484d);
}
</style>
