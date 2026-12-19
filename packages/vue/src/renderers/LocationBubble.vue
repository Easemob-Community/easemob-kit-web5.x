<template>
  <!-- 位置消息渲染器：展示位置名称、地址与坐标，点击触发 location.view 操作 -->
  <button
    type="button"
    class="emk-location-bubble"
    data-emk-msg-type="location"
    @click="onView"
  >
    <div class="emk-loc-title">{{ message.location?.name || '位置信息' }}</div>
    <div v-if="message.location?.address" class="emk-loc-addr">{{ message.location.address }}</div>
    <div v-if="message.location" class="emk-loc-coord">
      {{ message.location.latitude.toFixed(4) }}, {{ message.location.longitude.toFixed(4) }}
    </div>
  </button>
</template>

<script setup lang="ts">
// 位置消息气泡：点击调用 kit.run(Ops.locationView, ...)
import { defaultKit, Ops, type Kit, type Message } from '@emkit/core'

const props = withDefaults(
  defineProps<{
    message: Message
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

function onView(): void {
  if (!props.message.location) return
  void props.kit.run(Ops.locationView, {
    location: props.message.location,
    messageId: props.message.messageId,
  })
}
</script>

<style scoped>
.emk-location-bubble {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 190px;
  padding: 2px 0;
  border: none;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.emk-loc-title {
  font-weight: 600;
  font-size: 14px;
}
.emk-loc-addr {
  font-size: 12px;
  opacity: 0.85;
}
.emk-loc-coord {
  font-size: 11px;
  opacity: 0.65;
  font-family: monospace;
}
</style>
