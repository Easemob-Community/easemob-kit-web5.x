<template>
  <!-- 合并转发消息气泡卡片（MessageType.Combine）：展示标题、摘要预览与底部「聊天记录」标识 -->
  <button
    type="button"
    class="emk-combine-card"
    data-emk-msg-type="combine"
    @click="onOpenDetail"
  >
    <div class="emk-combine-title">{{ title }}</div>
    <div v-if="summaryLines.length > 0" class="emk-combine-summary">
      <div v-for="(line, idx) in summaryLines" :key="idx" class="emk-combine-line">
        {{ line }}
      </div>
    </div>
    <div class="emk-combine-footer">聊天记录</div>
  </button>
</template>

<script setup lang="ts">
// 合并转发消息卡片渲染器：点击后触发 Intents.messageCombineTap 打开 CombineDetailPage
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

/** 合并卡片标题，缺省为「聊天记录」 */
const title = computed(() => props.message.combine?.title || '聊天记录')

/** 按行拆分的摘要预览（最多展示 4 行） */
const summaryLines = computed(() =>
  (props.message.combine?.summary || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4)
)

/** 点击合并转发卡片，触发 message.combineTap 意图打开详情页 */
function onOpenDetail(): void {
  void props.kit.intents.emit(Intents.messageCombineTap, {
    messageId: props.message.messageId,
  })
}
</script>

<style scoped>
.emk-combine-card {
  width: 236px;
  max-width: 100%;
  padding: 11px 13px 8px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: var(--emk-radius-md, 12px);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: 0 1px 2px rgba(16, 36, 32, 0.06);
}
.emk-combine-card:hover {
  border-color: var(--emk-brand-soft, #b9ddd6);
}
.emk-combine-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-combine-summary {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--emk-muted, #7e8c88);
}
.emk-combine-line {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-combine-footer {
  margin-top: 2px;
  padding-top: 6px;
  border-top: 1px solid var(--emk-line, #edf1f0);
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}
</style>
