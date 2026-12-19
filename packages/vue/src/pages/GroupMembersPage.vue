<template>
  <!-- 目的地页面：群成员列表页 -->
  <div class="emk-page emk-group-members-page" data-emk-page="groupMembers">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">群成员（{{ members.length }}）</h2>
    </header>

    <div class="emk-list">
      <button
        v-for="m in members"
        :key="m.userId"
        type="button"
        class="emk-member-row"
        @click="onTapMember(m.userId)"
      >
        <span class="emk-member-id">{{ m.userId }}</span>
        <span v-if="m.role !== GroupMemberRole.Member" class="emk-role-tag">
          {{ m.role === GroupMemberRole.Owner ? '群主' : '管理员' }}
        </span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 群成员列表页：点击成员发出 groupMember.tap 意图
import { onMounted } from 'vue'
import { defaultKit, GroupMemberRole, Intents, Ops, type Kit } from '@emkit/core'
import { useGroupMembers } from '../composables'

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

const members = useGroupMembers(() => props.groupId, props.kit)

onMounted(() => {
  void props.kit.run(Ops.groupLoadMembers, { groupId: props.groupId }).catch(() => {})
})

function onTapMember(userId: string): void {
  void props.kit.intents.emit(Intents.groupMemberTap, { groupId: props.groupId, userId })
}
</script>

<style scoped>
.emk-group-members-page {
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
  font-size: 16px;
}
.emk-member-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border: none;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  background: transparent;
  cursor: pointer;
}
.emk-role-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  font-size: 11px;
}
</style>
