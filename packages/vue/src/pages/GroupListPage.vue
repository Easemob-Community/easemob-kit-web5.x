<template>
  <!-- 目的地页面：已加入群列表 -->
  <div class="emk-page emk-group-list-page" data-emk-page="groupList">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">群聊</h2>
    </header>

    <div class="emk-list">
      <div v-if="groups.length === 0" class="emk-empty">暂未加入群聊</div>
      <button
        v-for="g in groups"
        :key="g.groupId"
        type="button"
        class="emk-group-row"
        @click="onTapGroup(g.groupId)"
      >
        <span class="emk-avatar">{{ (g.name || g.groupId).slice(0, 1).toUpperCase() }}</span>
        <div class="emk-group-info">
          <div class="emk-group-name">{{ g.name || g.groupId }}</div>
          <div class="emk-group-meta">{{ g.memberCount }} 人</div>
        </div>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 群列表页：点击群聊发出 group.tap 意图
import { onMounted } from 'vue'
import { ConversationType, defaultKit, Intents, Ops, type Kit } from '@emkit/core'
import { useGroups } from '../composables'

const props = withDefaults(
  defineProps<{
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

defineEmits<{
  (e: 'back'): void
}>()

const groups = useGroups(props.kit)

onMounted(() => {
  void props.kit.run(Ops.groupLoadJoined, {}).catch(() => {})
})

function onTapGroup(groupId: string): void {
  void props.kit.intents.emit(Intents.conversationTap, {
    conversationId: groupId,
    type: ConversationType.Group,
  })
}
</script>

<style scoped>
.emk-group-list-page {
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
.emk-group-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border: none;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.emk-avatar {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
}
.emk-group-name {
  font-size: 14px;
  font-weight: 600;
}
.emk-group-meta {
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
.emk-empty {
  padding: 32px;
  text-align: center;
  color: var(--emk-muted, #7e8c88);
}
</style>
