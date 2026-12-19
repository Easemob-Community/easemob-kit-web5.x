<template>
  <!-- 文本消息渲染器：纯文本展示，支持换行 -->
  <div class="emk-text-bubble" data-emk-msg-type="text">
    {{ message.text ?? '' }}
  </div>
</template>

<script setup lang="ts">
// 文本消息渲染器组件
import type { Message } from '@emkit/core'

defineProps<{
  message: Message
}>()
</script>

<style scoped>
.emk-text-bubble {
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.5;
  font-size: 14px;
}
</style>
