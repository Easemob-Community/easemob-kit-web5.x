<template>
  <!-- 步骤页面：通用确认弹窗 -->
  <div class="emk-dialog-backdrop" data-emk-page="confirmDialog">
    <div class="emk-dialog-card" role="alertdialog" aria-modal="true">
      <h3 class="emk-dialog-title">{{ title }}</h3>
      <p v-if="message" class="emk-dialog-msg">{{ message }}</p>
      <div class="emk-dialog-actions">
        <button type="button" class="emk-dialog-cancel" @click="$emit('complete', { confirmed: false })">
          取消
        </button>
        <button
          type="button"
          class="emk-dialog-confirm"
          :class="{ 'is-destructive': destructive }"
          data-emk-step-confirm
          @click="$emit('complete', { confirmed: true })"
        >
          {{ confirmText }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 通用确认弹窗步骤页：交回 { confirmed: boolean }
withDefaults(
  defineProps<{
    title?: string
    message?: string
    confirmText?: string
    destructive?: boolean
  }>(),
  {
    title: '确认操作',
    message: '',
    confirmText: '确定',
    destructive: false,
  }
)

defineEmits<{
  (e: 'complete', value: { confirmed: boolean }): void
  (e: 'back'): void
}>()
</script>

<style scoped>
.emk-dialog-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1100;
  background: rgba(16, 28, 25, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.emk-dialog-card {
  width: 100%;
  max-width: 340px;
  background: var(--emk-surface, #ffffff);
  border-radius: var(--emk-radius-lg, 16px);
  padding: 20px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.2);
}
.emk-dialog-title {
  margin: 0 0 8px;
  font-size: 16px;
}
.emk-dialog-msg {
  margin: 0 0 18px;
  font-size: 13px;
  color: var(--emk-muted, #7e8c88);
}
.emk-dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.emk-dialog-cancel,
.emk-dialog-confirm {
  padding: 8px 16px;
  border-radius: 8px;
  font-size: 14px;
  cursor: pointer;
}
.emk-dialog-cancel {
  border: 1px solid var(--emk-line, #e4e9e7);
  background: transparent;
}
.emk-dialog-confirm {
  border: none;
  background: var(--emk-brand, #0e8a78);
  color: #fff;
}
.emk-dialog-confirm.is-destructive {
  background: var(--emk-danger, #e5484d);
}
</style>
