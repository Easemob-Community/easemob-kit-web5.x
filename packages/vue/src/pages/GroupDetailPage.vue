<template>
  <!-- 目的地页面：群详情页，展示群信息、成员预览与群操作菜单 -->
  <div class="emk-page emk-group-detail-page" data-emk-page="groupDetail">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">群详情</h2>
    </header>

    <section class="emk-section">
      <div class="emk-group-title">{{ group?.name || groupId }}</div>
      <div v-if="group?.description" class="emk-group-desc">{{ group.description }}</div>
      <div class="emk-group-sub">群 ID：{{ groupId }} · 成员：{{ members.length || group?.memberCount || 0 }} 人</div>
    </section>

    <section class="emk-section">
      <div class="emk-section-head">
        <span>群成员</span>
        <button type="button" class="emk-link-btn" @click="onOpenAllMembers">查看全部</button>
      </div>
      <div class="emk-member-chips">
        <button
          v-for="m in members.slice(0, 8)"
          :key="m.userId"
          type="button"
          class="emk-chip"
          @click="onTapMember(m.userId)"
        >
          {{ m.userId }}
        </button>
      </div>
    </section>

    <section class="emk-actions">
      <button
        v-for="act in actions"
        :key="act.id"
        type="button"
        class="emk-action-btn"
        :data-group-action="act.id"
        @click="act.perform()"
      >
        {{ act.label }}
      </button>
    </section>
  </div>
</template>

<script setup lang="ts">
// 群详情页：加载群信息与成员，动作项来自 ActionListIds.groupDetailActions
import { computed, onMounted } from 'vue'
import { ActionListIds, defaultKit, Intents, Ops, type Kit } from '@emkit/core'
import { useGroup, useGroupMembers } from '../composables'

const props = withDefaults(
  defineProps<{
    groupId: string
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

defineEmits<{
  (e: 'back'): void
}>()

const group = useGroup(() => props.groupId, props.kit)
const members = useGroupMembers(() => props.groupId, props.kit)
const actions = computed(() =>
  props.kit.actions.get(ActionListIds.groupDetailActions, { groupId: props.groupId })
)

onMounted(() => {
  void props.kit.run(Ops.groupFetchInfo, { groupId: props.groupId }).catch(() => {})
  void props.kit.run(Ops.groupLoadMembers, { groupId: props.groupId }).catch(() => {})
})

function onTapMember(userId: string): void {
  void props.kit.intents.emit(Intents.groupMemberTap, { groupId: props.groupId, userId })
}

function onOpenAllMembers(): void {
  void props.kit.intents.emit(Intents.groupDetailOpenMembers, { groupId: props.groupId })
}
</script>

<style scoped>
.emk-group-detail-page {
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
.emk-section {
  background: var(--emk-surface, #ffffff);
  padding: 14px 16px;
  margin-bottom: 10px;
}
.emk-group-title {
  font-size: 16px;
  font-weight: 600;
}
.emk-group-desc {
  margin-top: 4px;
  font-size: 13px;
  color: var(--emk-muted, #7e8c88);
}
.emk-group-sub {
  margin-top: 6px;
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
.emk-section-head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 600;
}
.emk-link-btn {
  border: none;
  background: transparent;
  color: var(--emk-brand, #0e8a78);
  cursor: pointer;
}
.emk-member-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.emk-chip {
  padding: 4px 10px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 999px;
  background: var(--emk-soft, #edf3f1);
  font-size: 12px;
  cursor: pointer;
}
.emk-actions {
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
</style>
