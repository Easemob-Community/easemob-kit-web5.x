<template>
  <!-- 名片消息渲染器：展示联系人头像首字母、昵称与 ID，点击进入用户资料 -->
  <button
    type="button"
    class="emk-card-bubble"
    data-emk-msg-type="userCard"
    @click="onOpenCard"
  >
    <div class="emk-card-head">
      <span class="emk-card-avatar">{{ initial }}</span>
      <div class="emk-card-info">
        <div class="emk-card-name">{{ message.card?.nickname || message.card?.userId || '未知用户' }}</div>
        <div class="emk-card-id">ID: {{ message.card?.userId || '' }}</div>
      </div>
    </div>
    <div class="emk-card-footer">个人名片</div>
  </button>
</template>

<script setup lang="ts">
// 名片消息渲染器：点击后发出 contact.tap 意图进入用户资料页
import { computed } from 'vue'
import { defaultKit, Intents, type Kit, type Message } from '@emkit/core'

const props = withDefaults(
  defineProps<{
    message: Message
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

const initial = computed(() => {
  const name = props.message.card?.nickname || props.message.card?.userId || '?'
  return name.slice(0, 1).toUpperCase()
})

function onOpenCard(): void {
  const uid = props.message.card?.userId
  if (!uid) return
  void props.kit.intents.emit(Intents.contactTap, { userId: uid })
}
</script>

<style scoped>
.emk-card-bubble {
  display: flex;
  flex-direction: column;
  min-width: 196px;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  padding: 0;
}
.emk-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 8px;
}
.emk-card-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 14px;
}
.emk-card-name {
  font-size: 14px;
  font-weight: 600;
}
.emk-card-id {
  font-size: 11px;
  opacity: 0.7;
}
.emk-card-footer {
  border-top: 1px solid rgba(0, 0, 0, 0.08);
  padding-top: 4px;
  font-size: 11px;
  opacity: 0.7;
}
</style>
