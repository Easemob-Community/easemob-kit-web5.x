<template>
  <!-- 目的地页面：用户资料页（embedded 桌面居中详情模式对齐参考图 2，独立页模式带顶部返回栏） -->
  <div class="emk-page emk-profile-page" :class="{ 'is-embedded': embedded }" data-emk-page="userProfile">
    <header v-if="!embedded" class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">用户资料</h2>
    </header>

    <div class="emk-profile-container">
      <div class="emk-profile-hero">
        <EmAvatar
          :avatar-url="user?.avatarUrl"
          :name="user?.nickname || userId"
          :id="userId"
          :size="64"
          :radius="14"
        />
        <div class="emk-hero-text">
          <div class="emk-profile-name">{{ user?.nickname || userId }}</div>
          <div class="emk-profile-id">ID：{{ userId }}</div>
        </div>
      </div>

      <div class="emk-profile-meta-list">
        <div class="emk-meta-row">
          <span class="emk-meta-label">环信 ID</span>
          <span class="emk-meta-val">{{ userId }}</span>
        </div>
        <div class="emk-meta-row">
          <span class="emk-meta-label">昵称</span>
          <span class="emk-meta-val">{{ user?.nickname || userId }}</span>
        </div>
      </div>

      <div class="emk-profile-actions">
        <button
          v-for="act in actions"
          :key="act.id"
          type="button"
          class="emk-action-btn"
          :class="[
            `is-${act.style || 'default'}`,
            { 'is-primary': act.id === UserProfileActionsActions.sendMessage },
          ]"
          :data-profile-action="act.id"
          @click="onAction(act)"
        >
          {{ act.label }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 用户资料页：支持独立页与桌面通讯录右侧居中详情卡片两种模式
import { computed, watch } from 'vue'
import {
  ActionListIds,
  defaultKit,
  UserProfileActionsActions,
  type EmAction,
  type Kit,
} from '@emkit/core'
import { useContacts, useUser } from '../composables'
import EmAvatar from '../components/EmAvatar.vue'

const props = withDefaults(
  defineProps<{
    userId: string
    kit?: Kit
    embedded?: boolean
  }>(),
  {
    kit: () => defaultKit,
    embedded: false,
  }
)

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'send-message', userId: string): void
}>()

const user = useUser(() => props.userId, () => props.kit)
const contacts = useContacts(props.kit)
const isFriend = computed(() => contacts.value.some((c) => c.userId === props.userId))

// 打开用户资料页或切换 userId 时，自动补齐缺失的用户头像与昵称
watch(
  () => props.userId,
  (uid) => {
    if (uid) {
      void props.kit.fetchUserProfiles([uid]).catch(() => {})
    }
  },
  { immediate: true }
)
const actions = computed(() =>
  props.kit.actions
    .get(ActionListIds.userProfileActions, { userId: props.userId })
    .filter((a) => {
      // 已是好友时隐藏“加好友”，非好友时隐藏“删除好友”
      if (isFriend.value && a.id === UserProfileActionsActions.addContact) return false
      if (!isFriend.value && a.id === UserProfileActionsActions.removeContact) return false
      return true
    })
)

function onAction(act: EmAction): void {
  // 桌面嵌入详情卡片中点击“发消息”时通知 KitHost 切回消息页签并打开单聊
  if (props.embedded && act.id === UserProfileActionsActions.sendMessage) {
    emit('send-message', props.userId)
    return
  }
  void act.perform()
}
</script>

<style scoped>
.emk-profile-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--emk-bg, #f2f5f4);
}
.emk-profile-page.is-embedded {
  align-items: center;
  justify-content: flex-start;
  padding: 56px 24px 24px;
  background: var(--emk-surface, #ffffff);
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
.emk-profile-container {
  width: 100%;
  max-width: 440px;
  padding: 20px 24px;
  background: var(--emk-surface, #ffffff);
}
.emk-profile-hero {
  display: flex;
  align-items: center;
  gap: 16px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-avatar-lg,
.emk-avatar-lg-img {
  width: 64px;
  height: 64px;
  border-radius: 14px;
  flex-shrink: 0;
}
.emk-avatar-lg {
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  font-weight: 700;
}
.emk-avatar-lg-img {
  object-fit: cover;
}
.emk-hero-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.emk-profile-name {
  font-size: 18px;
  font-weight: 600;
}
.emk-profile-id {
  font-size: 12.5px;
  color: var(--emk-muted, #7e8c88);
}
.emk-profile-meta-list {
  padding: 16px 0;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.emk-meta-row {
  display: flex;
  align-items: center;
  font-size: 13px;
}
.emk-meta-label {
  width: 76px;
  color: var(--emk-muted, #7e8c88);
  flex-shrink: 0;
}
.emk-meta-val {
  color: var(--emk-ink, #16201e);
}
.emk-profile-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
  padding-top: 24px;
}
.emk-action-btn {
  min-width: 104px;
  padding: 9px 16px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 8px;
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  font-size: 13px;
  cursor: pointer;
}
.emk-action-btn.is-primary {
  border-color: var(--emk-brand, #0e8a78);
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-weight: 600;
}
.emk-action-btn.is-danger {
  color: var(--emk-danger, #e5484d);
}
</style>
