<template>
  <!-- 目的地页面：通讯录，含好友申请入口、群聊入口与好友列表 -->
  <div class="emk-page emk-contacts-page" data-emk-page="contacts">
    <header class="emk-page-header">
      <h2 class="emk-page-title">通讯录</h2>
      <button type="button" class="emk-link-btn" data-emk-add-friend @click="onAddContact">加好友</button>
    </header>

    <div class="emk-entry-group">
      <button type="button" class="emk-entry-item" @click="onOpenRequests">
        <span>新的朋友</span>
        <span v-if="pendingCount > 0" class="emk-badge">{{ pendingCount }}</span>
      </button>
      <button type="button" class="emk-entry-item" @click="onOpenGroups">
        <span>群聊</span>
      </button>
    </div>

    <div class="emk-list">
      <div v-if="contacts.length === 0" class="emk-empty">暂无好友</div>
      <button
        v-for="user in contacts"
        :key="user.userId"
        type="button"
        class="emk-contact-row"
        @click="onTapContact(user.userId)"
      >
        <span class="emk-avatar">{{ (user.nickname || user.userId).slice(0, 1).toUpperCase() }}</span>
        <span class="emk-name">{{ user.nickname || user.userId }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 通讯录页：读取好友列表与待处理好友申请数
import { computed, onMounted } from 'vue'
import { ContactRequestStatus, defaultKit, Intents, Ops, type Kit } from '@emkit/core'
import { useContactRequests, useContacts } from '../composables'

const props = withDefaults(
  defineProps<{
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

const contacts = useContacts(props.kit)
const requests = useContactRequests(props.kit)
const pendingCount = computed(
  () => requests.value.filter((r) => r.status === ContactRequestStatus.Pending).length
)

onMounted(() => {
  void props.kit.run(Ops.contactLoadList, undefined as unknown as void).catch(() => {})
})

function onTapContact(userId: string): void {
  void props.kit.intents.emit(Intents.contactTap, { userId })
}

function onOpenRequests(): void {
  void props.kit.intents.emit(Intents.contactListRequestsTap, undefined as unknown as void)
}

function onOpenGroups(): void {
  void props.kit.intents.emit(Intents.contactListGroupsTap, undefined as unknown as void)
}

function onAddContact(): void {
  void props.kit.intents.emit(Intents.contactsAddTap, undefined as unknown as void)
}
</script>

<style scoped>
.emk-contacts-page {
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
.emk-page-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}
.emk-link-btn {
  border: none;
  background: transparent;
  color: var(--emk-brand, #0e8a78);
  font-size: 13px;
  cursor: pointer;
}
.emk-entry-group {
  border-bottom: 6px solid var(--emk-bg, #f2f5f4);
}
.emk-entry-item,
.emk-contact-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  border: none;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  background: transparent;
  color: var(--emk-ink, #16201e);
  font-size: 14px;
  cursor: pointer;
  text-align: left;
}
.emk-contact-row {
  justify-content: flex-start;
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
.emk-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--emk-danger, #e5484d);
  color: #fff;
  font-size: 11px;
}
.emk-empty {
  padding: 32px;
  text-align: center;
  color: var(--emk-muted, #7e8c88);
  font-size: 13px;
}
</style>
