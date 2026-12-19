<template>
  <!-- 目的地页面：发起聊天（搜索用户发起单聊，或发起创建群聊流程） -->
  <div class="emk-page emk-new-chat-page" data-emk-page="newChat">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">发起聊天</h2>
    </header>

    <div class="emk-search-bar">
      <input
        v-model="keyword"
        type="text"
        class="emk-search-input"
        placeholder="输入用户 ID 搜索..."
        @keydown.enter.prevent="onSearch"
      />
      <button type="button" class="emk-search-btn" @click="onSearch">搜索</button>
    </div>

    <div class="emk-action-row">
      <button type="button" class="emk-create-group-btn" @click="onCreateGroup">
        ＋ 新建群聊
      </button>
    </div>

    <div class="emk-list">
      <button
        v-for="u in results"
        :key="u.userId"
        type="button"
        class="emk-user-row"
        @click="onStartChat(u.userId)"
      >
        <span class="emk-avatar">{{ (u.nickname || u.userId).slice(0, 1).toUpperCase() }}</span>
        <div class="emk-user-meta">
          <div class="emk-user-name">{{ u.nickname || u.userId }}</div>
          <div class="emk-user-id">{{ u.userId }}</div>
        </div>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 发起聊天页：调用 contact.searchUser 搜索用户（支持宿主 override 为模糊搜索），点击发起单聊或新建群聊
import { ref } from 'vue'
import { ConversationType, defaultKit, FlowNames, Intents, Ops, type Kit, type User } from '@emkit/core'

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

const keyword = ref('')
const results = ref<User[]>([])

async function onSearch(): Promise<void> {
  const kw = keyword.value.trim()
  if (!kw) {
    results.value = []
    return
  }
  const out = await props.kit.run(Ops.contactSearchUser, { keyword: kw })
  results.value = out.items
}

function onStartChat(userId: string): void {
  void props.kit.intents.emit(Intents.conversationTap, {
    conversationId: userId,
    type: ConversationType.Single,
  })
}

function onCreateGroup(): void {
  void props.kit.runFlow(FlowNames.groupCreateFlow, {})
}
</script>

<style scoped>
.emk-new-chat-page {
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
.emk-search-bar {
  display: flex;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-search-input {
  flex: 1;
  padding: 8px 12px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 8px;
  font-size: 14px;
}
.emk-search-btn {
  padding: 8px 14px;
  border: none;
  border-radius: 8px;
  background: var(--emk-brand, #0e8a78);
  color: #fff;
  cursor: pointer;
}
.emk-action-row {
  padding: 10px 16px;
  border-bottom: 6px solid var(--emk-bg, #f2f5f4);
}
.emk-create-group-btn {
  width: 100%;
  padding: 10px;
  border: 1px dashed var(--emk-brand, #0e8a78);
  border-radius: 8px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-brand, #0e8a78);
  font-weight: 600;
  cursor: pointer;
}
.emk-user-row {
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
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
}
.emk-user-name {
  font-size: 14px;
  font-weight: 600;
}
.emk-user-id {
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
</style>
