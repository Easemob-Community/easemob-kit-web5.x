<template>
  <!-- 步骤页面：填写好友申请附言 -->
  <div class="emk-page emk-step-page" data-emk-page="requestCompose">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">申请添加好友</h2>
      <button
        type="button"
        class="emk-confirm-btn"
        data-emk-step-confirm
        @click="$emit('complete', { reason })"
      >
        发送
      </button>
    </header>

    <div class="emk-form-body">
      <div class="emk-label">目标用户：{{ userId }}</div>
      <textarea
        v-model="reason"
        class="emk-textarea"
        rows="4"
        placeholder="请输入验证信息..."
      />
    </div>
  </div>
</template>

<script setup lang="ts">
// 好友申请附言步骤页：接收初始 reason 并在提交时交回 { reason }
import { ref } from 'vue'

const props = withDefaults(
  defineProps<{
    userId?: string
    initialReason?: string
  }>(),
  {
    userId: '',
    initialReason: '',
  }
)

defineEmits<{
  (e: 'complete', value: { reason: string }): void
  (e: 'back'): void
}>()

const reason = ref(props.initialReason)
</script>

<style scoped>
.emk-step-page {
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
.emk-back-btn {
  border: none;
  background: transparent;
  font-size: 20px;
  cursor: pointer;
}
.emk-page-title {
  margin: 0;
  font-size: 15px;
}
.emk-confirm-btn {
  padding: 5px 12px;
  border: none;
  border-radius: 6px;
  background: var(--emk-brand, #0e8a78);
  color: #fff;
  cursor: pointer;
}
.emk-form-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.emk-label {
  font-size: 13px;
  color: var(--emk-muted, #7e8c88);
}
.emk-textarea {
  width: 100%;
  padding: 10px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 8px;
  font-size: 14px;
}
</style>
