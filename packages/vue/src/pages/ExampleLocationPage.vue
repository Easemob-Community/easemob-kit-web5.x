<template>
  <!-- 步骤页面：示例位置页（标注“示例位置”，宿主可通过 override 或插件替换为真实地图） -->
  <div class="emk-page emk-step-page" data-emk-page="locationExample">
    <header class="emk-page-header">
      <button type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
      <h2 class="emk-page-title">选择位置（示例位置）</h2>
      <button
        type="button"
        class="emk-confirm-btn"
        data-emk-step-confirm
        @click="$emit('complete', { location })"
      >
        发送
      </button>
    </header>

    <div class="emk-loc-preview">
      <div class="emk-loc-badge">示例位置</div>
      <div class="emk-loc-name">{{ location.name }}</div>
      <div class="emk-loc-addr">{{ location.address }}</div>
      <div class="emk-loc-coord">
        GCJ-02: {{ location.latitude }}, {{ location.longitude }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 内置示例位置选点页：返回固定示例位置，用于演示内置位置插件能力
import { EXAMPLE_LOCATION, type Location } from '@emkit/core'

const props = withDefaults(
  defineProps<{
    defaultLocation?: Location
  }>(),
  {
    defaultLocation: () => ({ ...EXAMPLE_LOCATION }),
  }
)

defineEmits<{
  (e: 'complete', value: { location: Location }): void
  (e: 'back'): void
}>()

const location: Location = { ...props.defaultLocation }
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
.emk-loc-preview {
  margin: 20px 16px;
  padding: 18px;
  border: 1px dashed var(--emk-brand, #0e8a78);
  border-radius: 12px;
  background: var(--emk-soft, #edf3f1);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.emk-loc-badge {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--emk-brand, #0e8a78);
  color: #fff;
  font-size: 11px;
}
.emk-loc-name {
  font-size: 16px;
  font-weight: 600;
}
.emk-loc-addr,
.emk-loc-coord {
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
</style>
