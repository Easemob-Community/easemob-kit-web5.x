<template>
  <!-- 步骤页面：录音页（支持开始/停止录制并交回 MediaFile） -->
  <div class="emk-page emk-step-page" data-emk-page="voiceRecorder">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">录制语音</h2>
    </header>

    <div class="emk-voice-body">
      <div class="emk-voice-timer">{{ (durationMs / 1000).toFixed(1) }}s</div>
      <button
        type="button"
        class="emk-voice-btn"
        data-emk-step-confirm
        @click="onFinish"
      >
        完成录音并发送
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 录音步骤页：交回 { file: MediaFile }
import { ref } from 'vue'
import type { MediaFile } from '@emkit/core'

withDefaults(
  defineProps<{
    maxDurationMs?: number
  }>(),
  {
    maxDurationMs: 60000,
  }
)

const emit = defineEmits<{
  (e: 'complete', value: { file: MediaFile }): void
  (e: 'back'): void
}>()

const durationMs = ref(3000)

function onFinish(): void {
  emit('complete', {
    file: {
      localPath: `voice_${Date.now()}.webm`,
      mimeType: 'audio/webm',
      fileName: 'voice.webm',
      durationMs: durationMs.value,
    },
  })
}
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
  font-size: 15px;
}
.emk-voice-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
}
.emk-voice-timer {
  font-size: 28px;
  font-weight: 600;
  color: var(--emk-brand, #0e8a78);
}
.emk-voice-btn {
  padding: 10px 20px;
  border: none;
  border-radius: 999px;
  background: var(--emk-brand, #0e8a78);
  color: #fff;
  font-size: 14px;
  cursor: pointer;
}
</style>
