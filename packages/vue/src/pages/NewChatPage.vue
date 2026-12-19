<template>
  <!-- 目的地页面：发起聊天 / 添加好友（搜索用户后可发起单聊或加好友，亦可新建群聊） -->
  <div class="emk-page emk-new-chat-page" data-emk-page="newChat">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">{{ mode === 'addFriend' ? '添加好友' : '发起聊天' }}</h2>
    </header>

    <div class="emk-search-bar">
      <input
        v-model="keyword"
        type="text"
        class="emk-search-input"
        placeholder="输入用户 ID 搜索..."
        data-emk-search-user-input
        @keydown.enter.prevent="onSearch"
      />
      <button type="button" class="emk-search-btn" data-emk-search-user-btn @click="onSearch">搜索</button>
    </div>

    <div v-if="mode !== 'addFriend'" class="emk-action-row">
      <button type="button" class="emk-create-group-btn" @click="onCreateGroup">
        ＋ 新建群聊
      </button>
    </div>

    <div class="emk-list">
      <div v-if="searched && results.length === 0" class="emk-empty">未找到匹配用户</div>
      <div
        v-for="u in results"
        :key="u.userId"
        class="emk-user-row"
        :data-search-user-id="u.userId"
      >
        <span class="emk-avatar">{{ (u.nickname || u.userId).slice(0, 1).toUpperCase() }}</span>
        <div class="emk-user-meta">
          <div class="emk-user-name">{{ u.nickname || u.userId }}</div>
          <div class="emk-user-id">{{ u.userId }}</div>
        </div>
        <div class="emk-user-actions">
          <button
            type="button"
            class="emk-btn-primary"
            data-emk-row-add-friend
            @click="onAddFriend(u.userId)"
          >
            加好友
          </button>
          <button
            v-if="mode !== 'addFriend'"
            type="button"
            class="emk-btn-soft"
            @click="onStartChat(u.userId)"
          >
            发消息
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 发起聊天/添加好友页：调用 contact.searchUser 搜索用户，支持一键发起好友申请（contact.addFlow）或单聊
import { ref } from 'vue'
import { ConversationType, defaultKit, FlowNames, Intents, Ops, type Kit, type User } from '@emkit/core'

const props = withDefaults(
  defineProps<{
    kit?: Kit
    mode?: 'chat' | 'addFriend'
  }>(),
  {
    kit: () => defaultKit,
    mode: 'chat',
  }
)

defineEmits<{
  (e: 'back'): void
}>()

const keyword = ref('')
const results = ref<User[]>([])
const searched = ref(false)

async function onSearch(): Promise<void> {
  const kw = keyword.value.trim()
  if (!kw) {
    results.value = []
    searched.value = false
    return
  }
  const out = await props.kit.run(Ops.contactSearchUser, { keyword: kw })
  results.value = out.items
  searched.value = true
}

function onAddFriend(userId: string): void {
  void props.kit.intents.emit(Intents.userProfileAddContact, { userId })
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
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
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
  flex-shrink: 0;
}
.emk-user-meta {
  flex: 1;
  min-width: 0;
}
.emk-user-name {
  font-size: 14px;
  font-weight: 600;
}
.emk-user-id {
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
.emk-user-actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}
.emk-btn-primary {
  padding: 5px 12px;
  border: none;
  border-radius: 7px;
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-size: 12px;
  cursor: pointer;
}
.emk-btn-soft {
  padding: 5px 12px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 7px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-ink, #16201e);
  font-size: 12px;
  cursor: pointer;
}
.emk-empty {
  padding: 28px 16px;
  text-align: center;
  font-size: 13px;
  color: var(--emk-muted, #7e8c88);
}
</style>
