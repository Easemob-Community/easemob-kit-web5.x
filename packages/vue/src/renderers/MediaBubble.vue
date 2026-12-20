<template>
  <!-- 多媒体与文件消息渲染器：对齐 iOS v0.2.3 微信风图片、视频、文件卡片、声波律动语音条与全附件实时上传进度 -->
  <div class="emk-media-bubble" :data-emk-msg-type="message.type">
    <!-- 1. 纯净圆角图片气泡：无外层底色边框，发送上传中叠加蒙层进度，点击弹出全屏大图预览 -->
    <template v-if="message.type === MessageType.Image">
      <button
        v-if="imageThumbSrc"
        type="button"
        class="emk-img-trigger"
        :class="{ 'is-uploading': isUploading }"
        data-emk-image-trigger
        :aria-label="message.attachment?.fileName || '查看大图'"
        @click="openImagePreview"
      >
        <img
          class="emk-media-img"
          :src="imageThumbSrc"
          :alt="message.attachment?.fileName || '图片消息'"
        />
        <!-- 发送上传中半透明蒙层与实时百分比 -->
        <div v-if="isUploading" class="emk-img-upload-mask" data-emk-image-upload-progress>
          <span class="emk-upload-spinner" aria-hidden="true" />
          <span class="emk-img-upload-text">上传 {{ uploadProgress }}%</span>
        </div>
      </button>
      <div v-else class="emk-media-placeholder" :data-emk-image-upload-progress="isUploading ? '' : undefined">
        {{ isUploading ? `上传 ${uploadProgress}%` : `[图片] ${message.attachment?.fileName || ''}` }}
      </div>
    </template>

    <!-- 2. 微信风视频气泡：圆角封面图 + 底部渐变 + 右下角 M:SS + 中央半透明播放/上传/下载环形进度按钮 -->
    <template v-else-if="message.type === MessageType.Video">
      <button
        type="button"
        class="emk-video-card"
        data-emk-video-trigger
        :aria-label="message.attachment?.fileName || '播放视频'"
        @click="onVideoClick"
      >
        <!-- 封面缩略图：优先 thumbnailUrl，否则使用视频首帧预览或深色占位 -->
        <img
          v-if="videoThumbSrc"
          class="emk-video-cover"
          :src="videoThumbSrc"
          :alt="message.attachment?.fileName || '视频封面'"
        />
        <video
          v-else-if="videoOriginSrc"
          class="emk-video-cover"
          :src="videoOriginSrc"
          preload="metadata"
          muted
          playsinline
        />
        <div v-else class="emk-video-fallback">
          <span class="emk-video-fallback-title">{{ message.attachment?.fileName || '视频消息' }}</span>
        </div>

        <!-- 底部渐变蒙层，确保右下角时长可读 -->
        <div class="emk-video-gradient" aria-hidden="true" />

        <!-- 中央圆形半透明边框按钮：发送上传中或接收下载中显示环形进度，其他态显示播放三角 -->
        <div
          class="emk-video-center-btn"
          :class="{ 'is-loading': videoShowingProgress }"
          data-emk-video-btn
          :data-emk-video-upload-progress="isUploading ? '' : undefined"
        >
          <template v-if="videoShowingProgress">
            <svg class="emk-video-ring" viewBox="0 0 44 44" aria-hidden="true">
              <circle class="emk-video-ring-track" cx="22" cy="22" r="18" />
              <circle
                class="emk-video-ring-fill"
                cx="22"
                cy="22"
                r="18"
                :stroke-dasharray="RING_CIRCUMFERENCE"
                :stroke-dashoffset="videoProgressOffset"
              />
            </svg>
            <span class="emk-video-progress-text" data-emk-video-progress>{{ videoDisplayProgress }}%</span>
          </template>
          <svg v-else class="emk-video-play-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 7.2v9.6c0 .7.76 1.14 1.37.78l8.1-4.8a.9.9 0 0 0 0-1.56l-8.1-4.8A.9.9 0 0 0 9 7.2z" fill="currentColor" />
          </svg>
        </div>

        <!-- 右下角格式化时长 M:SS -->
        <span class="emk-video-duration" data-emk-video-duration>{{ videoDurationText }}</span>
      </button>
    </template>

    <!-- 3. 微信风语音条：弹性宽度 + 三道 SVG 声波弧线（按收发方向镜像）+ 秒数 + 上传进度与真实 audio 播放律动 -->
    <template v-else-if="message.type === MessageType.Voice">
      <button
        type="button"
        class="emk-voice-bar"
        :class="{ 'is-self': isSelf, 'is-playing': isVoicePlaying, 'is-uploading': isUploading }"
        :style="{ minWidth: `${voiceWidthPx}px` }"
        data-emk-voice-trigger
        :aria-label="isUploading ? `语音上传中 ${uploadProgress}%` : `语音消息 ${voiceDurationText}`"
        @click="toggleVoicePlay"
      >
        <!-- 发送上传中展示实时上传百分比，避免误触发播放 -->
        <span v-if="isUploading" class="emk-voice-upload-text" data-emk-voice-upload-progress>
          上传中 {{ uploadProgress }}%
        </span>
        <template v-else>
          <!-- 对方消息：声波在左朝右扩散，秒数在右 -->
          <svg
            v-if="!isSelf"
            class="emk-voice-wave emk-voice-wave--peer"
            viewBox="0 0 20 20"
            aria-hidden="true"
          >
            <circle class="emk-wave-arc emk-wave-arc-1" cx="4" cy="10" r="1.5" fill="currentColor" />
            <path class="emk-wave-arc emk-wave-arc-2" d="M7.8 6.8a4.6 4.6 0 0 1 0 6.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            <path class="emk-wave-arc emk-wave-arc-3" d="M11.2 4.2a8.2 8.2 0 0 1 0 11.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          </svg>

          <span class="emk-voice-duration" data-emk-voice-duration>{{ voiceDurationText }}</span>

          <!-- 己方消息：秒数在左，声波在右朝左扩散 -->
          <svg
            v-if="isSelf"
            class="emk-voice-wave emk-voice-wave--self"
            viewBox="0 0 20 20"
            aria-hidden="true"
          >
            <circle class="emk-wave-arc emk-wave-arc-1" cx="16" cy="10" r="1.5" fill="currentColor" />
            <path class="emk-wave-arc emk-wave-arc-2" d="M12.2 6.8a4.6 4.6 0 0 0 0 6.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            <path class="emk-wave-arc emk-wave-arc-3" d="M8.8 4.2a8.2 8.2 0 0 0 0 11.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
          </svg>
        </template>
      </button>

      <!-- 隐藏 audio 元素用于真实播放语音 -->
      <audio
        ref="audioRef"
        class="emk-voice-audio"
        :src="voiceAudioSrc || undefined"
        preload="none"
        @ended="onVoiceEnded"
        @pause="onVoiceEnded"
        @error="onVoiceEnded"
      />
    </template>

    <!-- 4. 微信风文件卡片：236px 纯白圆角卡片，区分收发方状态文案并展示上传/下载进度条 -->
    <template v-else>
      <button
        type="button"
        class="emk-file-card"
        :class="{ 'is-transferring': fileShowingProgress }"
        data-emk-file-trigger
        :title="message.attachment?.fileName || '未命名文件'"
        @click="onFileClick"
      >
        <div class="emk-file-main">
          <div class="emk-file-info">
            <div class="emk-file-name" data-emk-file-name>{{ message.attachment?.fileName || '未命名文件' }}</div>
            <div class="emk-file-meta">
              <span v-if="fileSizeText" class="emk-file-size" data-emk-file-size>{{ fileSizeText }}</span>
              <span v-if="fileSizeText" class="emk-file-meta-sep" aria-hidden="true">·</span>
              <span
                class="emk-file-status"
                :class="{
                  'is-active': fileShowingProgress,
                  'is-failed': isSelf && message.status === MessageStatus.Failed,
                }"
                data-emk-file-status
              >
                {{ fileStatusText }}
              </span>
            </div>
          </div>

          <!-- 右侧按扩展名着色的折角文档 SVG 图标 -->
          <div class="emk-file-icon-wrap" aria-hidden="true">
            <svg class="emk-file-icon" viewBox="0 0 40 46">
              <path
                d="M4 4a4 4 0 0 1 4-4h19l13 13v29a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V4z"
                :fill="fileBadge.color"
              />
              <path d="M27 0l13 13h-9a4 4 0 0 1-4-4V0z" :fill="fileBadge.foldColor" />
              <text
                x="20"
                y="33"
                text-anchor="middle"
                fill="#FFFFFF"
                font-size="9.5"
                font-weight="700"
                font-family="-apple-system, BlinkMacSystemFont, sans-serif"
              >
                {{ fileBadge.ext }}
              </text>
            </svg>
          </div>
        </div>

        <!-- 文件上传中 / 下载中底部实时进度条 -->
        <div v-if="fileShowingProgress" class="emk-file-progress-track" data-emk-file-progress>
          <div class="emk-file-progress-fill" :style="{ width: `${fileActiveProgress}%` }" />
        </div>
      </button>
    </template>

    <!-- 全屏大图预览模态窗 -->
    <Teleport to="body">
      <div
        v-if="imagePreviewOpen"
        class="emk-media-lightbox"
        data-emk-image-lightbox
        role="dialog"
        aria-modal="true"
        aria-label="图片预览"
        @click.self="closeImagePreview"
      >
        <button
          type="button"
          class="emk-lightbox-close"
          data-emk-lightbox-close
          aria-label="关闭预览"
          @click="closeImagePreview"
        >
          ✕
        </button>
        <img
          class="emk-lightbox-img"
          :src="imageFullSrc"
          :alt="message.attachment?.fileName || '原图预览'"
        />
      </div>
    </Teleport>

    <!-- 视频播放模态窗（<video controls autoplay>） -->
    <Teleport to="body">
      <div
        v-if="videoModalOpen"
        class="emk-media-lightbox"
        data-emk-video-lightbox
        role="dialog"
        aria-modal="true"
        aria-label="视频播放"
        @click.self="closeVideoModal"
      >
        <button
          type="button"
          class="emk-lightbox-close"
          data-emk-lightbox-close
          aria-label="关闭视频"
          @click="closeVideoModal"
        >
          ✕
        </button>
        <video
          class="emk-lightbox-video"
          data-emk-video-player
          :src="playableVideoSrc"
          :poster="videoThumbSrc || undefined"
          controls
          autoplay
          playsinline
        />
      </div>
    </Teleport>
  </div>
</template>

<script lang="ts">
// 模块级互斥语音控制器：确保同一时间仅有一条语音在播放与展示声波动画
let activeVoiceStopper: (() => void) | null = null
</script>

<script setup lang="ts">
// 多媒体与文件消息渲染器：实现图片全屏预览、视频三态加载与播放弹窗、文件收发区分文案与下载、语音播放与声波动画，以及全附件实时上传进度
import { computed, onUnmounted, ref, watch } from 'vue'
import { defaultKit, MessageDirection, MessageStatus, MessageType, type Kit, type Message } from '@emkit/core'
import { useMessageUploadProgress } from '../composables'
import {
  calcVoiceWidthPx,
  formatFileSize,
  formatVideoDuration,
  formatVoiceDuration,
  getFileBadgeInfo,
} from '../utils/message-format'

const props = withDefaults(
  defineProps<{
    message: Message
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

// 环形进度条周长（半径 r = 18）
const RING_CIRCUMFERENCE = 2 * Math.PI * 18

// 当前消息是否为己方发出
const isSelf = computed(() => props.message.direction === MessageDirection.Send)

// 订阅当前附件消息的实时上传进度（优先 localId，回退 messageId）
const rawUploadProgress = useMessageUploadProgress(
  () => props.message.localId || props.message.messageId,
  () => props.kit
)
// 当前消息是否处于发送方上传中状态
const isUploading = computed(
  () => isSelf.value && props.message.status === MessageStatus.Sending
)
// 展示用的 0~100 上传百分比（无实时推送时兜底为 0）
const uploadProgress = computed(() => {
  const val = rawUploadProgress.value ?? 0
  return Math.min(100, Math.max(0, Math.round(val)))
})

// ── 图片预览状态 ──────────────────────────────────────────────────────────────
// 气泡缩略图优先取 thumbnailUrl，再回退 remoteUrl / localPath
const imageThumbSrc = computed(
  () =>
    props.message.attachment?.thumbnailUrl ||
    props.message.attachment?.remoteUrl ||
    props.message.attachment?.localPath ||
    ''
)
// 大图预览优先展示原图 remoteUrl / localPath，缺失时回退缩略图
const imageFullSrc = computed(
  () =>
    props.message.attachment?.remoteUrl ||
    props.message.attachment?.localPath ||
    props.message.attachment?.thumbnailUrl ||
    ''
)
const imagePreviewOpen = ref(false)

/** 打开全屏图片预览（上传中暂不响应预览） */
function openImagePreview(): void {
  if (isUploading.value) return
  if (!imageFullSrc.value) return
  imagePreviewOpen.value = true
}

/** 关闭全屏图片预览 */
function closeImagePreview(): void {
  imagePreviewOpen.value = false
}

// ── 视频下载/加载与模态播放状态 ───────────────────────────────────────────────
// 视频封面缩略图地址
const videoThumbSrc = computed(() => props.message.attachment?.thumbnailUrl || '')
// 视频原始播放地址
const videoOriginSrc = computed(
  () => props.message.attachment?.remoteUrl || props.message.attachment?.localPath || ''
)
// 格式化后的视频时长 M:SS
const videoDurationText = computed(() => formatVideoDuration(props.message.attachment?.durationMs))
// 接收方预加载完成后的本地 ObjectURL（如通过 fetch 流式下载成功）
const videoBlobUrl = ref('')
// 视频是否已完成加载（发送方默认视为已就绪）
const videoLoaded = ref(false)
// 接收方是否正在下载/加载视频
const videoLoading = ref(false)
// 接收方下载/加载进度百分比（0~100）
const videoProgress = ref(0)
// 视频播放模态窗显隐状态
const videoModalOpen = ref(false)

// 模态窗实际绑定的视频地址（优先已下载的 blobUrl，其次原始地址）
const playableVideoSrc = computed(() => videoBlobUrl.value || videoOriginSrc.value)
// 视频中央按钮是否处于进度态（发送方上传中 或 接收方下载中）
const videoShowingProgress = computed(() => isUploading.value || videoLoading.value)
// 视频环形进度展示的百分比
const videoDisplayProgress = computed(() => (isUploading.value ? uploadProgress.value : videoProgress.value))

// 环形进度条偏移量（进度越高，dashoffset 越小）
const videoProgressOffset = computed(() => {
  const clamped = Math.min(100, Math.max(0, videoDisplayProgress.value))
  return RING_CIRCUMFERENCE * (1 - clamped / 100)
})

/**
 * 接收方点击视频时尝试流式拉取以展示下载/加载进度；
 * 若遇到跨域限制或测试环境无 fetch，则优雅降级直接使用原地址播放。
 */
async function loadVideoWithProgress(url: string): Promise<void> {
  videoLoading.value = true
  videoProgress.value = 8
  try {
    // 非 http(s) 地址（如 blob:/data:）无需重新拉取
    if (!/^https?:\/\//i.test(url) || typeof fetch !== 'function') {
      videoProgress.value = 100
      videoLoaded.value = true
      return
    }
    const resp = await fetch(url)
    if (!resp.ok) {
      throw new Error(`video fetch failed: ${resp.status}`)
    }
    const total = Number(resp.headers.get('content-length') || 0)
    // 支持 ReadableStream 时实时计算下载百分比
    if (resp.body && typeof resp.body.getReader === 'function') {
      const reader = resp.body.getReader()
      const chunks: BlobPart[] = []
      let received = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) {
          chunks.push(value)
          received += value.byteLength
          if (total > 0) {
            videoProgress.value = Math.min(99, Math.max(10, Math.round((received / total) * 100)))
          } else {
            // 服务端未返回 Content-Length 时平滑推进进度提示
            videoProgress.value = Math.min(95, videoProgress.value + 12)
          }
        }
      }
      const blob = new Blob(chunks, { type: props.message.attachment?.mimeType || 'video/mp4' })
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        if (videoBlobUrl.value) URL.revokeObjectURL(videoBlobUrl.value)
        videoBlobUrl.value = URL.createObjectURL(blob)
      }
    }
    videoProgress.value = 100
    videoLoaded.value = true
  } catch {
    // 跨域或网络拦截时降级直接交给 <video> 标签流式加载
    videoProgress.value = 100
    videoLoaded.value = true
  } finally {
    videoLoading.value = false
  }
}

/** 点击视频气泡：上传中忽略，发送方或已加载直接弹窗播放，接收方首次点击先加载再播放 */
async function onVideoClick(): Promise<void> {
  if (isUploading.value || videoLoading.value) return
  const src = videoOriginSrc.value
  if (!src) return
  if (!isSelf.value && !videoLoaded.value) {
    await loadVideoWithProgress(src)
  }
  videoModalOpen.value = true
}

/** 关闭视频播放模态窗 */
function closeVideoModal(): void {
  videoModalOpen.value = false
}

// ── 语音播放与声波律动状态 ────────────────────────────────────────────────────
const audioRef = ref<HTMLAudioElement | null>(null)
const isVoicePlaying = ref(false)
// 语音音频地址
const voiceAudioSrc = computed(
  () => props.message.attachment?.remoteUrl || props.message.attachment?.localPath || ''
)
// 语音秒数文本（如 3"）
const voiceDurationText = computed(() => formatVoiceDuration(props.message.attachment?.durationMs))
// 语音弹性宽度（px）
const voiceWidthPx = computed(() => calcVoiceWidthPx(props.message.attachment?.durationMs))

/** 停止当前语音播放并重置动画状态 */
function stopVoicePlay(): void {
  isVoicePlaying.value = false
  const el = audioRef.value
  if (el) {
    try {
      el.pause()
      el.currentTime = 0
    } catch {
      // 忽略测试环境未实现媒体控制时的异常
    }
  }
  if (activeVoiceStopper === stopVoicePlay) {
    activeVoiceStopper = null
  }
}

/** 音频自然播完、暂停或出错时停止声波律动动画 */
function onVoiceEnded(): void {
  isVoicePlaying.value = false
  if (activeVoiceStopper === stopVoicePlay) {
    activeVoiceStopper = null
  }
}

/** 点击语音条：上传中忽略，否则切换播放与停止，并确保全局仅有一条语音在播 */
function toggleVoicePlay(): void {
  if (isUploading.value) return
  if (isVoicePlaying.value) {
    stopVoicePlay()
    return
  }
  // 先停止其他正在播放的语音消息
  if (activeVoiceStopper && activeVoiceStopper !== stopVoicePlay) {
    activeVoiceStopper()
  }
  activeVoiceStopper = stopVoicePlay
  isVoicePlaying.value = true

  const el = audioRef.value
  if (el && voiceAudioSrc.value) {
    try {
      el.currentTime = 0
      const playPromise = el.play()
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // 浏览器策略阻止自动播放或音频不可用时安全复位动画
          onVoiceEnded()
        })
      }
    } catch {
      // 兜底：避免无媒体实现环境抛出同步异常
    }
  }
}

// ── 文件卡片信息与收发状态 / 下载进度 ─────────────────────────────────────────
const fileSizeText = computed(() => formatFileSize(props.message.attachment?.sizeBytes))
const fileBadge = computed(() => getFileBadgeInfo(props.message.attachment?.fileName))
const fileUrl = computed(
  () => props.message.attachment?.remoteUrl || props.message.attachment?.localPath || ''
)
// 接收方文件下载状态与进度百分比
const fileDownloading = ref(false)
const fileDownloaded = ref(false)
const fileDownloadProgress = ref(0)
// 接收方流式下载后缓存的本地 Blob URL
const fileBlobUrl = ref('')

// 文件卡片是否处于传输进度展示态（发送方上传中 或 接收方下载中）
const fileShowingProgress = computed(() => isUploading.value || fileDownloading.value)
// 文件底部进度条百分比
const fileActiveProgress = computed(() => (isUploading.value ? uploadProgress.value : fileDownloadProgress.value))

/**
 * 文件卡片区分收发方状态文案（对齐 iOS v0.2.3）：
 * - 发送方：上传中 xx% / 上传失败 / 已上传
 * - 接收方：点击下载 / 下载中 xx% / 已下载
 */
const fileStatusText = computed(() => {
  if (isSelf.value) {
    if (isUploading.value) return `上传中 ${uploadProgress.value}%`
    if (props.message.status === MessageStatus.Failed) return '上传失败'
    return '已上传'
  }
  if (fileDownloading.value) return `下载中 ${fileDownloadProgress.value}%`
  if (fileDownloaded.value) return '已下载'
  return '点击下载'
})

/** 通过临时 <a> 触发浏览器保存或新标签页打开文件 */
function triggerAnchorDownload(href: string): void {
  if (!href || typeof document === 'undefined') return
  const link = document.createElement('a')
  link.href = href
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  if (props.message.attachment?.fileName) {
    link.download = props.message.attachment.fileName
  }
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

/** 点击文件卡片：发送方上传中忽略；接收方支持带进度的流式下载并更新状态为“已下载” */
async function onFileClick(): Promise<void> {
  if (isUploading.value || fileDownloading.value) return
  const url = fileUrl.value
  if (!url || typeof document === 'undefined') return

  // 发送方或已下载过的接收方直接打开/保存
  if (isSelf.value || fileDownloaded.value) {
    triggerAnchorDownload(fileBlobUrl.value || url)
    return
  }

  // 接收方首次点击：尝试流式拉取以实时更新“下载中 xx%”
  fileDownloading.value = true
  fileDownloadProgress.value = 8
  try {
    if (!/^https?:\/\//i.test(url) || typeof fetch !== 'function') {
      fileDownloadProgress.value = 100
      fileDownloaded.value = true
      triggerAnchorDownload(url)
      return
    }
    const resp = await fetch(url)
    if (!resp.ok) {
      throw new Error(`file fetch failed: ${resp.status}`)
    }
    const total = Number(resp.headers.get('content-length') || props.message.attachment?.sizeBytes || 0)
    if (resp.body && typeof resp.body.getReader === 'function') {
      const reader = resp.body.getReader()
      const chunks: BlobPart[] = []
      let received = 0
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value) {
          chunks.push(value)
          received += value.byteLength
          if (total > 0) {
            fileDownloadProgress.value = Math.min(99, Math.max(10, Math.round((received / total) * 100)))
          } else {
            fileDownloadProgress.value = Math.min(95, fileDownloadProgress.value + 15)
          }
        }
      }
      const blob = new Blob(chunks, {
        type: props.message.attachment?.mimeType || 'application/octet-stream',
      })
      if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        if (fileBlobUrl.value) URL.revokeObjectURL(fileBlobUrl.value)
        fileBlobUrl.value = URL.createObjectURL(blob)
      }
    }
    fileDownloadProgress.value = 100
    fileDownloaded.value = true
    triggerAnchorDownload(fileBlobUrl.value || url)
  } catch {
    // 跨域或网络拦截时降级直接触发 <a> 下载并标记为已下载
    fileDownloadProgress.value = 100
    fileDownloaded.value = true
    triggerAnchorDownload(url)
  } finally {
    fileDownloading.value = false
  }
}

// ── Esc 快捷键关闭预览模态窗 ──────────────────────────────────────────────────
function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return
  if (imagePreviewOpen.value) closeImagePreview()
  if (videoModalOpen.value) closeVideoModal()
}

// 仅在弹窗打开时挂载键盘监听，避免无谓的全局事件残留
watch(
  () => imagePreviewOpen.value || videoModalOpen.value,
  (open) => {
    if (typeof window === 'undefined') return
    if (open) {
      window.addEventListener('keydown', onKeydown)
    } else {
      window.removeEventListener('keydown', onKeydown)
    }
  }
)

// 组件卸载时释放音频播放、键盘监听与本地 ObjectURL
onUnmounted(() => {
  stopVoicePlay()
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKeydown)
  }
  if (videoBlobUrl.value && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(videoBlobUrl.value)
    videoBlobUrl.value = ''
  }
  if (fileBlobUrl.value && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(fileBlobUrl.value)
    fileBlobUrl.value = ''
  }
})
</script>

<style scoped>
.emk-media-bubble {
  display: inline-flex;
  align-items: center;
}

/* ── 1. 纯净圆角图片气泡 ── */
.emk-img-trigger {
  position: relative;
  display: block;
  padding: 0;
  border: none;
  background: transparent;
  border-radius: 10px;
  overflow: hidden;
  cursor: zoom-in;
  box-shadow: 0 1px 3px rgba(16, 36, 32, 0.1);
}
.emk-img-trigger.is-uploading {
  cursor: default;
}
.emk-img-upload-mask {
  position: absolute;
  inset: 0;
  background: rgba(12, 18, 16, 0.52);
  color: #ffffff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  pointer-events: none;
}
.emk-upload-spinner {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid rgba(255, 255, 255, 0.32);
  border-top-color: #ffffff;
  animation: emk-spin 0.8s linear infinite;
}
.emk-img-upload-text {
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}
@keyframes emk-spin {
  to {
    transform: rotate(360deg);
  }
}
.emk-media-img {
  display: block;
  max-width: 220px;
  max-height: 240px;
  min-width: 64px;
  min-height: 64px;
  border-radius: 10px;
  object-fit: cover;
}
.emk-media-placeholder {
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--emk-surface, #ffffff);
  color: var(--emk-muted, #7e8c88);
  font-size: 13px;
}

/* ── 2. 微信风视频气泡 ── */
.emk-video-card {
  position: relative;
  display: block;
  width: 204px;
  height: 136px;
  padding: 0;
  border: none;
  border-radius: 10px;
  overflow: hidden;
  background: #141c1a;
  cursor: pointer;
  box-shadow: 0 1px 4px rgba(16, 36, 32, 0.16);
}
.emk-video-cover {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.emk-video-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  background: linear-gradient(135deg, #1d2c29 0%, #0f1715 100%);
  color: rgba(255, 255, 255, 0.72);
  font-size: 12px;
  box-sizing: border-box;
}
.emk-video-fallback-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-video-gradient {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 44px;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.62), rgba(0, 0, 0, 0));
  pointer-events: none;
}
.emk-video-center-btn {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.36);
  border: 1.5px solid rgba(255, 255, 255, 0.86);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.15s ease, background 0.15s ease;
}
.emk-video-card:hover .emk-video-center-btn {
  background: rgba(0, 0, 0, 0.5);
  transform: translate(-50%, -50%) scale(1.04);
}
.emk-video-play-icon {
  width: 22px;
  height: 22px;
}
.emk-video-ring {
  position: absolute;
  inset: -2px;
  width: calc(100% + 4px);
  height: calc(100% + 4px);
  transform: rotate(-90deg);
}
.emk-video-ring-track {
  fill: none;
  stroke: rgba(255, 255, 255, 0.25);
  stroke-width: 2.5;
}
.emk-video-ring-fill {
  fill: none;
  stroke: #ffffff;
  stroke-width: 2.5;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.15s linear;
}
.emk-video-progress-text {
  position: relative;
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.emk-video-duration {
  position: absolute;
  right: 8px;
  bottom: 6px;
  color: #ffffff;
  font-size: 11px;
  font-weight: 500;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.5);
  pointer-events: none;
}

/* ── 3. 微信风语音条与三道声波逐级律动动画 ── */
.emk-voice-bar {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border: none;
  background: transparent;
  color: inherit;
  padding: 0;
  font-size: 13px;
  line-height: 1.2;
  cursor: pointer;
}
.emk-voice-bar.is-self {
  justify-content: flex-end;
}
.emk-voice-bar:not(.is-self) {
  justify-content: flex-start;
}
.emk-voice-duration {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  user-select: none;
}
.emk-voice-upload-text {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  opacity: 0.92;
  user-select: none;
}
.emk-voice-wave {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
}
.emk-voice-audio {
  display: none;
}
/* 播放态：三道声波弧线逐级点亮律动 */
.emk-voice-bar.is-playing .emk-wave-arc-1 {
  animation: emk-voice-wave 1.1s infinite ease-in-out;
  animation-delay: 0s;
}
.emk-voice-bar.is-playing .emk-wave-arc-2 {
  animation: emk-voice-wave 1.1s infinite ease-in-out;
  animation-delay: 0.22s;
}
.emk-voice-bar.is-playing .emk-wave-arc-3 {
  animation: emk-voice-wave 1.1s infinite ease-in-out;
  animation-delay: 0.44s;
}
@keyframes emk-voice-wave {
  0%,
  100% {
    opacity: 0.22;
  }
  40%,
  70% {
    opacity: 1;
  }
}

/* ── 4. 微信风文件卡片（236px 纯白圆角卡片，含收发状态与进度条） ── */
.emk-file-card {
  position: relative;
  width: 236px;
  display: flex;
  flex-direction: column;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--emk-line, #e4e9e7);
  background: #ffffff;
  color: #16201e;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  box-shadow: 0 1px 3px rgba(16, 36, 32, 0.06);
  box-sizing: border-box;
  transition: background 0.15s ease, box-shadow 0.15s ease;
}
.emk-file-main {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.emk-file-card:hover {
  background: #fafcfb;
  box-shadow: 0 2px 6px rgba(16, 36, 32, 0.1);
}
.emk-file-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.emk-file-name {
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.35;
  color: #16201e;
  word-break: break-all;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.emk-file-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  color: #7e8c88;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.emk-file-size {
  font-size: 11.5px;
  color: #7e8c88;
  line-height: 1.2;
}
.emk-file-meta-sep {
  color: #b7c3bf;
}
.emk-file-status {
  font-size: 11.5px;
  color: #7e8c88;
  line-height: 1.2;
}
.emk-file-status.is-active {
  color: var(--emk-brand, #0e8a78);
  font-weight: 500;
}
.emk-file-status.is-failed {
  color: var(--emk-danger, #e5484d);
}
.emk-file-progress-track {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(14, 138, 120, 0.14);
}
.emk-file-progress-fill {
  height: 100%;
  background: var(--emk-brand, #0e8a78);
  transition: width 0.15s linear;
}
.emk-file-icon-wrap {
  width: 40px;
  height: 46px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.emk-file-icon {
  width: 40px;
  height: 46px;
  display: block;
}
</style>

<style>
/* Teleport 到 body 的图片/视频全屏预览模态窗样式（非 scoped） */
.emk-media-lightbox {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: rgba(10, 14, 13, 0.86);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  box-sizing: border-box;
}
.emk-lightbox-close {
  position: fixed;
  top: 18px;
  right: 22px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(0, 0, 0, 0.45);
  color: #ffffff;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.emk-lightbox-close:hover {
  background: rgba(0, 0, 0, 0.7);
}
.emk-lightbox-img {
  max-width: 92vw;
  max-height: 90vh;
  border-radius: 8px;
  object-fit: contain;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.45);
}
.emk-lightbox-video {
  max-width: 92vw;
  max-height: 86vh;
  border-radius: 10px;
  background: #000000;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.5);
  outline: none;
}
</style>
