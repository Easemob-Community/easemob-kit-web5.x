<template>
  <!-- 步骤页面：填写群名称与群简介 -->
  <div class="emk-page emk-step-page" data-emk-page="groupInfoForm">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">填写群信息</h2>
      <button
        type="button"
        class="emk-confirm-btn"
        :disabled="!name.trim()"
        data-emk-step-confirm
        @click="$emit('complete', { name: name.trim(), description: description.trim() || undefined })"
      >
        创建
      </button>
    </header>

    <div class="emk-form-body">
      <input
        v-model="name"
        type="text"
        class="emk-input"
        placeholder="请输入群名称（必填）"
      />
      <textarea
        v-model="description"
        class="emk-textarea"
        rows="3"
        placeholder="群简介（选填）"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
// 群信息填写步骤页：交回 { name, description }
import { ref } from 'vue'

const props = withDefaults(
  defineProps<{
    initialName?: string
    initialDescription?: string
  }>(),
  {
    initialName: '',
    initialDescription: '',
  }
)

defineEmits<{
  (e: 'complete', value: { name: string; description?: string }): void
  (e: 'back'): void
}>()

const name = ref(props.initialName)
const description = ref(props.initialDescription)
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
.emk-confirm-btn:disabled {
  opacity: 0.45;
}
.emk-form-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.emk-input,
.emk-textarea {
  width: 100%;
  padding: 10px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 8px;
  font-size: 14px;
}
</style>
