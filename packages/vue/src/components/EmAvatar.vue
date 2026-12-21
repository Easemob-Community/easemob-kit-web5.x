<template>
  <!-- 统一头像组件：有有效 avatarUrl 时渲染圆角图片，加载失败（@error）或为空时优雅回退为彩色首字占位 -->
  <span
    class="emk-avatar-box"
    :class="{ 'is-group': variant === 'group' }"
    :style="boxStyle"
    :title="displayName"
    data-emk-avatar
  >
    <img
      v-if="showImage"
      class="emk-avatar-img"
      :src="normalizedUrl"
      :alt="displayName"
      :style="radiusStyle"
      data-emk-avatar-img
      @error="onImageError"
    />
    <span
      v-else
      class="emk-avatar-fallback"
      :style="fallbackStyle"
      data-emk-avatar-fallback
    >
      {{ initialChar }}
    </span>
  </span>
</template>

<script setup lang="ts">
// 统一头像组件 EmAvatar：支持头像 URL 实时切换、加载失败自动回退彩色首字占位
import { computed, ref, watch } from 'vue'

// 稳定柔和的占位底色板（按用户 ID / 名称哈希取色，保证同一用户在各页面底色一致）
const AVATAR_PALETTE = [
  '#0E8A78',
  '#2563EB',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#059669',
  '#0284C7',
  '#EA580C',
] as const

const props = withDefaults(
  defineProps<{
    /** 头像图片 URL（为空或加载失败时自动回退为首字占位） */
    avatarUrl?: string
    /** 展示名称（昵称或群名称，用于首字提取与无障碍 alt） */
    name?: string
    /** 业务 ID（userId 或 groupId，作为名称为空时的兜底与颜色哈希种子） */
    id?: string
    /** 头像宽高（像素） */
    size?: number
    /** 圆角大小（数字按 px 处理，字符串如 '50%' 原样使用） */
    radius?: number | string
    /** 头像类型：user 使用哈希配色，group 默认使用品牌主色 */
    variant?: 'user' | 'group'
  }>(),
  {
    avatarUrl: '',
    name: '',
    id: '',
    size: 36,
    radius: 8,
    variant: 'user',
  }
)

// 标记当前图片是否加载失败（URL 变更时自动重置，便于修改头像后立即重新加载）
const imgFailed = ref(false)

// 规范化去除首尾空白后的头像 URL
const normalizedUrl = computed(() => (props.avatarUrl ?? '').trim())

// 监听头像地址变化，重新允许图片加载
watch(normalizedUrl, () => {
  imgFailed.value = false
})

// 是否渲染真实图片元素
const showImage = computed(() => Boolean(normalizedUrl.value) && !imgFailed.value)

// 展示名称（优先 name，其次 id，最后 '?'）
const displayName = computed(() => (props.name || props.id || '?').trim() || '?')

// 提取用于占位的首字（英文转大写，中文取首字）
const initialChar = computed(() => displayName.value.slice(0, 1).toUpperCase())

// 计算格式化后的圆角值
const formattedRadius = computed(() =>
  typeof props.radius === 'number' ? `${props.radius}px` : props.radius
)

// 外层容器尺寸与圆角样式
const boxStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  borderRadius: formattedRadius.value,
}))

// 图片自身圆角样式
const radiusStyle = computed(() => ({
  borderRadius: formattedRadius.value,
}))

/** 根据字符串计算确定性哈希索引，映射至稳定配色板 */
function pickPaletteColor(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length]
}

// 首字占位底色与字体大小样式
const fallbackStyle = computed(() => {
  const fontSize = Math.max(11, Math.round(props.size * 0.38))
  const background =
    props.variant === 'group'
      ? 'var(--emk-brand, #0e8a78)'
      : pickPaletteColor(props.id || displayName.value)
  return {
    borderRadius: formattedRadius.value,
    fontSize: `${fontSize}px`,
    background,
  }
})

/** 图片加载失败时优雅回退到首字占位 */
function onImageError(): void {
  imgFailed.value = true
}
</script>

<style scoped>
.emk-avatar-box {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  user-select: none;
  vertical-align: middle;
}
.emk-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.emk-avatar-fallback {
  width: 100%;
  height: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-weight: 600;
  line-height: 1;
}
</style>
