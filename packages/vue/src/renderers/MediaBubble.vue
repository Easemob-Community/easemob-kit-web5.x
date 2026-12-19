<template>
  <!-- 多媒体与文件消息渲染器：覆盖图片、视频、语音与文件四种一期消息类型 -->
  <div class="emk-media-bubble" :data-emk-msg-type="message.type">
    <template v-if="message.type === MessageType.Image">
      <img
        v-if="mediaSrc"
        class="emk-media-img"
        :src="mediaSrc"
        :alt="message.attachment?.fileName || '图片消息'"
      />
      <div v-else class="emk-media-placeholder">[图片] {{ message.attachment?.fileName || '' }}</div>
    </template>

    <template v-else-if="message.type === MessageType.Video">
      <div class="emk-media-card">
        <span class="emk-media-tag">视频</span>
        <span class="emk-media-name">{{ message.attachment?.fileName || '视频消息' }}</span>
        <span v-if="durationText" class="emk-media-meta">{{ durationText }}</span>
      </div>
    </template>

    <template v-else-if="message.type === MessageType.Voice">
      <div class="emk-media-voice">
        <span class="emk-media-tag">语音</span>
        <span class="emk-media-meta">{{ durationText || '0"' }}</span>
      </div>
    </template>

    <template v-else>
      <div class="emk-media-card">
        <span class="emk-media-tag">文件</span>
        <span class="emk-media-name">{{ message.attachment?.fileName || '未命名文件' }}</span>
        <span v-if="sizeText" class="emk-media-meta">{{ sizeText }}</span>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
// 多媒体/文件消息渲染器，按消息类型展示预览或摘要信息
import { computed } from 'vue'
import { MessageType, type Message } from '@emkit/core'

const props = defineProps<{
  message: Message
}>()

const mediaSrc = computed(
  () => props.message.attachment?.thumbnailUrl || props.message.attachment?.remoteUrl || props.message.attachment?.localPath || ''
)

const durationText = computed(() => {
  const ms = props.message.attachment?.durationMs
  if (!ms || ms <= 0) return ''
  return `${Math.max(1, Math.round(ms / 1000))}"`
})

const sizeText = computed(() => {
  const bytes = props.message.attachment?.sizeBytes
  if (!bytes || bytes <= 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
})
</script>

<style scoped>
.emk-media-img {
  display: block;
  max-width: 220px;
  max-height: 220px;
  border-radius: var(--emk-radius-sm, 6px);
  object-fit: cover;
}
.emk-media-card,
.emk-media-voice {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.emk-media-tag {
  padding: 2px 6px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.08);
  font-size: 11px;
  font-weight: 600;
}
.emk-media-name {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-media-meta {
  opacity: 0.78;
  font-size: 12px;
}
</style>
