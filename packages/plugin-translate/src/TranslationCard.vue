<template>
  <!-- 消息译文卡片：挂载在气泡下方，展示译文正文、目标语种标签与「收起」按钮 -->
  <div
    v-if="translation"
    class="emk-translation-card"
    data-emk-translation-card
    @click.stop
  >
    <div class="emk-translation-text" data-emk-translation-text>
      {{ translation.translatedText }}
    </div>
    <div class="emk-translation-footer">
      <span class="emk-translation-lang" data-emk-translation-lang>
        译文 · {{ languageLabel }}
      </span>
      <button
        type="button"
        class="emk-translation-collapse"
        data-emk-translation-collapse
        @click="onCollapse"
      >
        收起
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 消息译文卡片组件：展示 message.translation，支持点击「收起」或菜单「隐藏译文」清除译文展示。
import { computed, onMounted, onUnmounted } from 'vue'
import {
  defaultKit,
  EventNames,
  type Kit,
  type Message,
  type TranslationResult,
} from '@emkit/vue'

/** 常用语种代码到中文标签的友好映射 */
const LANGUAGE_LABELS: Record<string, string> = {
  'zh-Hans': '简体中文',
  'zh-CN': '简体中文',
  'zh-Hant': '繁体中文',
  'zh-TW': '繁体中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
}

/** 插件内约定的隐藏译文事件动作名 */
const HIDE_TRANSLATION_ACTION = 'translate.hide'

const props = withDefaults(
  defineProps<{
    /** 当前消息实体 */
    message: Message
    /** 当前 Kit 实例 */
    kit?: Kit
  }>(),
  {
    kit: () => defaultKit,
  }
)

// 取消自定义事件监听的句柄
let offCustomEvent: (() => void) | null = null

/** 当前消息附带的译文对象 */
const translation = computed<TranslationResult | undefined>(() => props.message.translation)

/** 目标语种展示标签 */
const languageLabel = computed(() => {
  const code = translation.value?.languageCode || ''
  return LANGUAGE_LABELS[code] || code || '自动'
})

/** 收起译文：清除数据层中该消息的 translation 缓存 */
function onCollapse(): void {
  props.kit.setMessageTranslation(
    props.message.conversationId,
    props.message.messageId,
    undefined
  )
}

onMounted(() => {
  // 监听来自消息菜单「隐藏译文」触发的隐藏事件
  offCustomEvent = props.kit.events.on(EventNames.featureCustom, (payload) => {
    const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
    if (p.actionId !== HIDE_TRANSLATION_ACTION) return
    if (String(p.messageId ?? '') === props.message.messageId) {
      onCollapse()
    }
  })
})

onUnmounted(() => {
  offCustomEvent?.()
  offCustomEvent = null
})
</script>

<style scoped>
.emk-translation-card {
  margin-top: 2px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--emk-line, #dce6e3);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  box-shadow: 0 1px 2px rgba(16, 36, 32, 0.05);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.emk-translation-text {
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}
.emk-translation-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 4px;
  border-top: 1px dashed var(--emk-line, #e4e9e7);
}
.emk-translation-lang {
  font-size: 11px;
  color: var(--emk-brand, #0e8a78);
  font-weight: 500;
}
.emk-translation-collapse {
  border: none;
  background: transparent;
  color: var(--emk-muted, #6f7f7b);
  font-size: 11px;
  cursor: pointer;
  padding: 0;
}
.emk-translation-collapse:hover {
  color: var(--emk-brand, #0e8a78);
}
</style>
