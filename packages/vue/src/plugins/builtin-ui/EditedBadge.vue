<template>
  <!-- builtin.edit 消息状态区“已编辑”角标（挂载到 message.status） -->
  <span v-if="message?.isEdited" class="emk-edited-badge" data-emk-edited-badge>已编辑</span>
</template>

<script setup lang="ts">
// 已编辑标注：当 message.isEdited 为 true 时展示轻量灰字标签
import type { Message } from '@emkit/core'

defineProps<{
  message?: Message
}>()
</script>

<style scoped>
.emk-edited-badge {
  font-size: 10.5px;
  color: var(--emk-muted, #7e8c88);
  padding: 0 4px;
  border-radius: 4px;
  background: rgba(126, 140, 136, 0.12);
}
</style>
