<template>
  <div class="loc-card" @click="onOpenMap">
    <div class="loc-head">
      <div class="loc-title">{{ title }}</div>
      <div class="loc-addr">{{ address }}</div>
    </div>
    <div class="loc-map">
      <img v-if="thumbUrl && !imgFailed" :src="thumbUrl" alt="位置地图预览" @error="imgFailed = true" />
      <div v-else class="loc-fallback">📍 {{ coordText }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 自定义位置消息气泡组件（发送方与接收方统一渲染，优先展示 ext.thumbnailUrl 地图图片）
import { computed, ref } from 'vue'
import { defaultKit, Ops, type Message } from '@emkit/vue'

const props = defineProps<{ message: Message }>()
const imgFailed = ref(false)

const title = computed(() => props.message.location?.name || '示例位置')
const coordText = computed(() => {
  const loc = props.message.location
  return loc ? `${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}` : ''
})
const address = computed(() => props.message.location?.address || coordText.value)
const thumbUrl = computed(() => props.message.ext?.thumbnailUrl || '')

function onOpenMap(): void {
  if (!props.message.location) return
  void defaultKit.run(Ops.locationView, {
    location: props.message.location,
    messageId: props.message.messageId,
  })
}
</script>

<style scoped>
.loc-card {
  width: 236px;
  background: #ffffff;
  border: 1px solid #e4e9e7;
  border-radius: 12px;
  overflow: hidden;
  cursor: pointer;
  text-align: left;
  box-shadow: 0 2px 8px rgba(16, 36, 32, 0.06);
}
.loc-head {
  padding: 9px 12px 7px;
  background: #ffffff;
}
.loc-title {
  font-size: 13.5px;
  font-weight: 600;
  color: #16201e;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.loc-addr {
  margin-top: 2px;
  font-size: 11.5px;
  color: #7e8c88;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.loc-map {
  width: 100%;
  height: 112px;
  background: #edf3f1;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.loc-map img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.loc-fallback {
  font-size: 12px;
  color: #0e8a78;
}
</style>
