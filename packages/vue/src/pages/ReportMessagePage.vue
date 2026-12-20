<template>
  <!-- 消息举报步骤页：选择举报类别并选填补充说明，确认后返回 { tag, reason } -->
  <div class="emk-page emk-report-page" data-emk-page="reportMessage">
    <header class="emk-page-header">
      <button v-if="showBack" type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">举报消息</h2>
      <span class="emk-header-spacer" />
    </header>

    <div class="emk-report-body">
      <div class="emk-report-label">请选择举报类别</div>
      <div class="emk-tag-list">
        <button
          v-for="item in REPORT_TAGS"
          :key="item"
          type="button"
          class="emk-tag-btn"
          :class="{ 'is-active': selectedTag === item }"
          :data-report-tag="item"
          @click="selectedTag = item"
        >
          {{ item }}
        </button>
      </div>

      <div class="emk-report-label">补充说明（选填）</div>
      <textarea
        v-model="reason"
        class="emk-report-textarea"
        rows="4"
        maxlength="200"
        placeholder="请简要描述举报原因..."
        data-emk-report-reason
      />

      <button
        type="button"
        class="emk-report-submit"
        data-emk-report-submit
        :disabled="!selectedTag"
        @click="onSubmit"
      >
        提交举报
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 消息举报步骤页：遵循步骤页规范，仅产出 { tag, reason }
import { ref } from 'vue'

/** 默认举报类别列表 */
const REPORT_TAGS = ['垃圾广告', '违法违规', '辱骂骚扰', '涉黄低俗', '欺诈钓鱼', '其他'] as const

withDefaults(
  defineProps<{
    messageId?: string
    showBack?: boolean
  }>(),
  {
    messageId: '',
    showBack: true,
  }
)

const emit = defineEmits<{
  (e: 'complete', value: { tag: string; reason?: string }): void
  (e: 'back'): void
}>()

const selectedTag = ref<string>(REPORT_TAGS[0])
const reason = ref('')

function onSubmit(): void {
  if (!selectedTag.value) return
  const trimmed = reason.value.trim()
  emit('complete', {
    tag: selectedTag.value,
    reason: trimmed || undefined,
  })
}
</script>

<style scoped>
.emk-report-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--emk-surface, #ffffff);
}
.emk-page-header {
  height: 50px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-back-btn {
  border: none;
  background: transparent;
  font-size: 22px;
  color: var(--emk-ink, #16201e);
  cursor: pointer;
}
.emk-page-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
}
.emk-header-spacer {
  width: 24px;
}
.emk-report-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.emk-report-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--emk-muted, #7e8c88);
}
.emk-tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.emk-tag-btn {
  padding: 7px 14px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 999px;
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  font-size: 13px;
  cursor: pointer;
}
.emk-tag-btn.is-active {
  border-color: var(--emk-brand, #0e8a78);
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  font-weight: 600;
}
.emk-report-textarea {
  width: 100%;
  padding: 10px 12px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 10px;
  background: var(--emk-bg, #f6f8f7);
  color: var(--emk-ink, #16201e);
  font-family: inherit;
  font-size: 13.5px;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}
.emk-report-submit {
  margin-top: 6px;
  height: 40px;
  border: none;
  border-radius: 10px;
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.emk-report-submit:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
