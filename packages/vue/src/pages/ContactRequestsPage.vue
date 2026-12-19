<template>
  <!-- 目的地页面：好友申请列表 -->
  <div class="emk-page emk-requests-page" data-emk-page="contactRequests">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">新的朋友</h2>
    </header>

    <div class="emk-list">
      <div v-if="requests.length === 0" class="emk-empty">暂无好友申请</div>
      <div v-for="req in requests" :key="req.userId" class="emk-req-row">
        <div class="emk-req-info">
          <div class="emk-req-name">{{ req.nickname || req.userId }}</div>
          <div class="emk-req-reason">{{ req.reason || '请求添加你为好友' }}</div>
        </div>
        <div v-if="req.status === ContactRequestStatus.Pending" class="emk-req-actions">
          <button type="button" class="emk-btn-primary" @click="onAccept(req.userId)">同意</button>
          <button type="button" class="emk-btn-muted" @click="onDecline(req.userId)">拒绝</button>
        </div>
        <span v-else class="emk-req-status">
          {{ req.status === ContactRequestStatus.Accepted ? '已同意' : '已拒绝' }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 好友申请列表页：同意或拒绝操作调用 contact.acceptRequest / contact.declineRequest
import { ContactRequestStatus, defaultKit, Ops, type Kit } from '@emkit/core'
import { useContactRequests } from '../composables'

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

const requests = useContactRequests(props.kit)

function onAccept(userId: string): void {
  void props.kit.run(Ops.contactAcceptRequest, { userId })
}

function onDecline(userId: string): void {
  void props.kit.run(Ops.contactDeclineRequest, { userId })
}
</script>

<style scoped>
.emk-requests-page {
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
.emk-req-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-req-name {
  font-size: 14px;
  font-weight: 600;
}
.emk-req-reason {
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
.emk-req-actions {
  display: flex;
  gap: 6px;
}
.emk-btn-primary {
  padding: 5px 12px;
  border: none;
  border-radius: 6px;
  background: var(--emk-brand, #0e8a78);
  color: #fff;
  cursor: pointer;
}
.emk-btn-muted {
  padding: 5px 12px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 6px;
  background: transparent;
  cursor: pointer;
}
.emk-req-status {
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
.emk-empty {
  padding: 32px;
  text-align: center;
  color: var(--emk-muted, #7e8c88);
}
</style>
