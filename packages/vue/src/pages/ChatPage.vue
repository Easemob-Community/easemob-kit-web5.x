<template>
  <!-- 目的地页面：聊天页，桌面模式采用设计稿 W2 多行输入区 + 顶部工具栏，移动模式采用紧凑单行条 -->
  <div class="emk-page emk-chat-page" :class="{ 'is-desktop': desktop }" data-emk-page="chat">
    <header class="emk-chat-header">
      <slot name="header">
        <div class="emk-chat-header-left">
          <button v-if="showBack" type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
          <div class="emk-chat-title-group">
            <strong class="emk-chat-title">{{ title || conversationId }}</strong>
            <span class="emk-chat-sub">{{ subtitle || conversationId }}</span>
          </div>
        </div>
        <div class="emk-chat-header-actions">
          <button
            v-for="act in headerActions"
            :key="act.id"
            type="button"
            class="emk-header-act-btn"
            :title="act.label"
            @click="act.perform()"
          >
            {{ act.label }}
          </button>
          <button
            type="button"
            class="emk-header-act-btn"
            :class="{ 'is-active': sidebarOpen }"
            data-emk-sidebar-toggle
            @click="onOpenDetail"
          >
            {{ desktop ? '聊天信息' : '详情' }}
          </button>
        </div>
      </slot>
    </header>

    <div class="emk-chat-messages">
      <div class="emk-load-more-wrap">
        <button type="button" class="emk-load-more-btn" @click="onLoadHistory">加载更多历史消息</button>
      </div>
      <template v-for="(msg, index) in messages" :key="msg.messageId">
        <!-- 相邻消息间隔超过 5 分钟（或首条消息）显示一条居中时间分组标签 -->
        <div
          v-if="hasTimeDivider(index)"
          class="emk-time-divider"
          data-emk-time-divider
        >
          <span class="emk-time-divider-pill">{{ formatDividerTime(msg) }}</span>
        </div>
        <MessageBubble :message="msg" :kit="kit" />
      </template>
    </div>

    <!-- 桌面模式：工具栏 + 多行底对齐输入行（语音/textarea/emoji/加号） + 底部提示与发送按钮 -->
    <div v-if="desktop" class="emk-desktop-composer" data-emk-desktop-composer>
      <slot name="composer">
        <div class="emk-desktop-tools">
          <button
            v-for="tool in quickTools"
            :key="tool.id"
            type="button"
            class="emk-tool-btn"
            :title="tool.label"
            @click="tool.perform()"
          >
            {{ tool.label }}
          </button>
        </div>

        <!-- 多行输入行：textarea 自动撑高时左右图标按钮统一 align-items: flex-end 底对齐 -->
        <div class="emk-composer-row emk-desktop-input-row" data-emk-composer-row>
          <button
            type="button"
            class="emk-composer-icon-btn"
            data-emk-voice-toggle
            title="语音"
            aria-label="语音输入"
            @click="onVoiceTap"
          >
            <svg class="emk-composer-icon-svg" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8" />
              <path d="M9.6 9.8a3.2 3.2 0 0 1 0 4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              <path d="M12.4 7.8a6 6 0 0 1 0 8.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
              <circle cx="7.4" cy="12" r="1.1" fill="currentColor" />
            </svg>
          </button>

          <textarea
            ref="desktopTextareaRef"
            v-model="draft"
            class="emk-desktop-textarea"
            rows="2"
            placeholder="发消息..."
            data-emk-composer-input
            @input="syncTextareaHeight"
            @keydown.enter.exact.prevent="onSend"
          />

          <button
            type="button"
            class="emk-composer-icon-btn"
            :class="{ 'is-active': emojiOpen }"
            data-emk-emoji-toggle
            title="表情"
            aria-label="选择表情"
            @click="toggleEmojiPanel"
          >
            <svg class="emk-composer-icon-svg" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8" />
              <circle cx="9" cy="10" r="1.1" fill="currentColor" />
              <circle cx="15" cy="10" r="1.1" fill="currentColor" />
              <path d="M8.5 14.3a4.2 4.2 0 0 0 7 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>

          <button
            type="button"
            class="emk-composer-icon-btn"
            :class="{ 'is-active': plusOpen }"
            data-emk-plus-toggle
            title="更多"
            aria-label="更多功能"
            @click="togglePlusPanel"
          >
            <svg class="emk-composer-icon-svg" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8" />
              <path d="M12 8v8M8 12h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <div class="emk-desktop-compose-foot">
          <span class="emk-compose-hint">Enter 发送 · Shift+Enter 换行</span>
          <button
            type="button"
            class="emk-send-btn"
            data-emk-send-btn
            :disabled="!draft.trim()"
            @click="onSend"
          >
            发送
          </button>
        </div>
      </slot>
    </div>

    <!-- 移动模式：统一图标尺寸 + 多行自动撑高 textarea + 左右图标按钮底对齐 -->
    <div v-else class="emk-chat-composer emk-composer-row" data-emk-composer-row>
      <slot name="composer">
        <button
          type="button"
          class="emk-composer-icon-btn"
          data-emk-voice-toggle
          title="语音"
          aria-label="语音输入"
          @click="onVoiceTap"
        >
          <svg class="emk-composer-icon-svg" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8" />
            <path d="M9.6 9.8a3.2 3.2 0 0 1 0 4.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            <path d="M12.4 7.8a6 6 0 0 1 0 8.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
            <circle cx="7.4" cy="12" r="1.1" fill="currentColor" />
          </svg>
        </button>

        <textarea
          ref="mobileTextareaRef"
          v-model="draft"
          rows="1"
          class="emk-composer-textarea"
          placeholder="输入消息..."
          data-emk-composer-input
          @input="syncTextareaHeight"
          @keydown.enter.exact.prevent="onSend"
        />

        <button
          type="button"
          class="emk-composer-icon-btn"
          :class="{ 'is-active': emojiOpen }"
          data-emk-emoji-toggle
          title="表情"
          aria-label="选择表情"
          @click="toggleEmojiPanel"
        >
          <svg class="emk-composer-icon-svg" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8" />
            <circle cx="9" cy="10" r="1.1" fill="currentColor" />
            <circle cx="15" cy="10" r="1.1" fill="currentColor" />
            <path d="M8.5 14.3a4.2 4.2 0 0 0 7 0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
        </button>

        <button
          type="button"
          class="emk-composer-icon-btn"
          :class="{ 'is-active': plusOpen }"
          data-emk-plus-toggle
          title="更多"
          aria-label="更多功能"
          @click="togglePlusPanel"
        >
          <svg class="emk-composer-icon-svg" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="1.8" />
            <path d="M12 8v8M8 12h8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
          </svg>
        </button>

        <button
          type="button"
          class="emk-send-btn"
          data-emk-send-btn
          :disabled="!draft.trim()"
          @click="onSend"
        >
          发送
        </button>
      </slot>
    </div>

    <!-- 轻量常用 Emoji 选择条 -->
    <div v-if="emojiOpen" class="emk-emoji-panel" data-emk-emoji-panel>
      <button
        v-for="emoji in QUICK_EMOJIS"
        :key="emoji"
        type="button"
        class="emk-emoji-item"
        @click="appendEmoji(emoji)"
      >
        {{ emoji }}
      </button>
    </div>

    <PlusPanel
      v-if="plusOpen"
      :kit="kit"
      :payload="{ conversationId, type }"
      @action-performed="plusOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
// 聊天页：打开时调用 openConversation，关闭或切换会话时调用 closeConversation
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ActionListIds,
  ComposerPlusActions,
  ConversationType,
  defaultKit,
  FlowNames,
  Intents,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
  type Kit,
  type Message,
} from '@emkit/core'
import { useMessages } from '../composables'
import MessageBubble from '../components/MessageBubble.vue'
import PlusPanel from '../components/PlusPanel.vue'
import { formatMessageTimeGroup, shouldShowTimeDivider } from '../utils/message-format'

const props = withDefaults(
  defineProps<{
    conversationId: string
    type?: ConversationType
    title?: string
    subtitle?: string
    showBack?: boolean
    desktop?: boolean
    sidebarOpen?: boolean
    kit?: Kit
  }>(),
  {
    type: ConversationType.Single,
    title: '',
    subtitle: '',
    showBack: false,
    desktop: false,
    sidebarOpen: false,
    kit: () => defaultKit,
  }
)

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'toggle-sidebar'): void
}>()

// 内置常用快捷表情列表
const QUICK_EMOJIS = ['😀', '😂', '🥰', '😎', '🤔', '👍', '👏', '🎉', '🙏', '❤️', '🔥', '👌'] as const

const draft = ref('')
const plusOpen = ref(false)
const emojiOpen = ref(false)
// 移动端与桌面端多行输入框 DOM 引用，用于随内容自动撑高
const mobileTextareaRef = ref<HTMLTextAreaElement | null>(null)
const desktopTextareaRef = ref<HTMLTextAreaElement | null>(null)

/** 按当前输入内容动态调整 textarea 高度（移动端 36~112px，桌面端 52~160px） */
function syncTextareaHeight(): void {
  const el = props.desktop ? desktopTextareaRef.value : mobileTextareaRef.value
  if (!el) return
  const minH = props.desktop ? 52 : 36
  const maxH = props.desktop ? 160 : 112
  el.style.height = 'auto'
  const nextH = Math.min(maxH, Math.max(minH, el.scrollHeight || minH))
  el.style.height = `${nextH}px`
}

/** 切换加号扩展面板，与表情面板互斥 */
function togglePlusPanel(): void {
  plusOpen.value = !plusOpen.value
  if (plusOpen.value) emojiOpen.value = false
}

/** 切换表情面板，与加号面板互斥 */
function toggleEmojiPanel(): void {
  emojiOpen.value = !emojiOpen.value
  if (emojiOpen.value) plusOpen.value = false
}

/** 点击快捷表情并追加到草稿中 */
function appendEmoji(emoji: string): void {
  draft.value += emoji
  void nextTick(syncTextareaHeight)
}

/** 点击语音图标按钮：触发内置语音录制发送流程 */
function onVoiceTap(): void {
  plusOpen.value = false
  emojiOpen.value = false
  void props.kit
    .runFlow(FlowNames.messageSendVoiceFlow, {
      conversationId: props.conversationId,
      type: props.type,
    })
    .catch(() => {})
}

// 草稿内容变化时同步刷新多行输入框高度
watch(draft, () => {
  void nextTick(syncTextareaHeight)
})
const messages = useMessages(
  () => props.type,
  () => props.conversationId,
  props.kit
)

const headerActions = computed(() =>
  props.kit.actions.get(ActionListIds.chatHeaderActions, {
    conversationId: props.conversationId,
    type: props.type,
  })
)

/** 桌面输入区上方常用工具快捷入口：Web 无拍照，过滤 camera，保留图片、视频、文件、位置、名片 */
const quickTools = computed(() =>
  props.kit.actions
    .get(ActionListIds.composerPlus, {
      conversationId: props.conversationId,
      type: props.type,
    })
    .filter((a) => a.id !== ComposerPlusActions.camera)
    .slice(0, 5)
    .map((a) => (a.id === ComposerPlusActions.image ? { ...a, label: '图片' } : a))
)

/** 获取消息有效时间戳（优先服务端 timestamp，回退 localTimestamp） */
function getMessageTime(msg?: Message): number {
  return msg?.timestamp || msg?.localTimestamp || 0
}

/** 判断指定索引的消息前是否展示居中时间分组条 */
function hasTimeDivider(index: number): boolean {
  const current = messages.value[index]
  if (!current) return false
  const prev = index > 0 ? messages.value[index - 1] : undefined
  return shouldShowTimeDivider(getMessageTime(current), prev ? getMessageTime(prev) : undefined)
}

/** 格式化消息的居中时间分组标签文本 */
function formatDividerTime(msg: Message): string {
  return formatMessageTimeGroup(getMessageTime(msg))
}

function openCurrent(): void {
  if (!props.conversationId) return
  props.kit.openConversation(props.type, props.conversationId)
  // 若本地内存窗口尚未拉取过消息，自动加载最新 20 条历史消息（适配 Web 刷新后首次点开会话）
  if (props.kit.getMessagesSnapshot(props.type, props.conversationId).length === 0) {
    void props.kit
      .run(Ops.messageLoadHistory, {
        conversationId: props.conversationId,
        type: props.type,
        limit: 20,
      })
      .catch(() => {})
  }
}

watch(
  () => [props.type, props.conversationId] as const,
  ([nextType, nextId], oldVal) => {
    if (oldVal) {
      props.kit.closeConversation(oldVal[0], oldVal[1])
    }
    if (nextId) {
      props.kit.openConversation(nextType, nextId)
      if (props.kit.getMessagesSnapshot(nextType, nextId).length === 0) {
        void props.kit
          .run(Ops.messageLoadHistory, {
            conversationId: nextId,
            type: nextType,
            limit: 20,
          })
          .catch(() => {})
      }
    }
  }
)

onMounted(openCurrent)
onUnmounted(() => {
  if (props.conversationId) {
    props.kit.closeConversation(props.type, props.conversationId)
  }
})

async function onSend(): Promise<void> {
  const text = draft.value.trim()
  if (!text || !props.conversationId) return
  draft.value = ''
  void nextTick(syncTextareaHeight)
  const now = Date.now()
  await props.kit.run(Ops.messageSend, {
    message: {
      messageId: '',
      localId: '',
      conversationId: props.conversationId,
      conversationType: props.type,
      from: '',
      to: props.conversationId,
      type: MessageType.Text,
      text,
      timestamp: now,
      localTimestamp: now,
      status: MessageStatus.Sending,
      direction: MessageDirection.Send,
      ext: {},
    },
  })
}

function onLoadHistory(): void {
  const oldest = messages.value[0]?.messageId
  void props.kit
    .run(Ops.messageLoadHistory, {
      conversationId: props.conversationId,
      type: props.type,
      beforeMessageId: oldest,
      limit: 20,
    })
    .catch(() => {})
}

function onOpenDetail(): void {
  // 桌面模式下点击“聊天信息”直接切换右侧可折叠资料栏
  if (props.desktop) {
    emit('toggle-sidebar')
    return
  }
  if (props.type === ConversationType.Group) {
    void props.kit.intents.emit(Intents.chatInfoTap, {
      conversationId: props.conversationId,
      type: props.type,
    })
  } else {
    void props.kit.intents.emit(Intents.contactTap, { userId: props.conversationId })
  }
}
</script>

<style scoped>
.emk-chat-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--emk-bg, #f2f5f4);
}
.emk-chat-header {
  height: 54px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 16px;
  background: var(--emk-surface, #ffffff);
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-chat-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}
.emk-chat-title-group {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}
.emk-back-btn {
  border: none;
  background: transparent;
  font-size: 22px;
  color: var(--emk-ink, #16201e);
  cursor: pointer;
  flex-shrink: 0;
}
.emk-chat-title {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-chat-sub {
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-chat-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.emk-header-act-btn {
  border: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  border-radius: 8px;
  padding: 5px 10px;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.emk-header-act-btn:hover,
.emk-header-act-btn.is-active {
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-brand, #0e8a78);
  border-color: var(--emk-brand-soft, #d9ece8);
}
.emk-chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px 8px;
}
.emk-load-more-wrap {
  text-align: center;
  margin-bottom: 8px;
}
.emk-load-more-btn {
  border: none;
  background: transparent;
  color: var(--emk-brand, #0e8a78);
  font-size: 12px;
  cursor: pointer;
}
/* 居中时间分组条 */
.emk-time-divider {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 10px 0 4px;
}
.emk-time-divider-pill {
  font-size: 11px;
  line-height: 1.4;
  color: var(--emk-muted, #7e8c88);
  padding: 2px 8px;
  border-radius: 6px;
  user-select: none;
}

/* ── 统一输入栏图标按钮与多行底对齐规范（移动端 / 桌面端共享） ── */
.emk-composer-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.emk-composer-icon-btn {
  width: 34px;
  height: 34px;
  padding: 0;
  margin-bottom: 1px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--emk-ink, #16201e);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.15s ease, color 0.15s ease;
}
.emk-composer-icon-btn:hover,
.emk-composer-icon-btn.is-active {
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-brand, #0e8a78);
}
.emk-composer-icon-svg {
  width: 22px;
  height: 22px;
  display: block;
}

/* 桌面端多行输入区 */
.emk-desktop-composer {
  flex: none;
  display: flex;
  flex-direction: column;
  background: var(--emk-surface, #ffffff);
  border-top: 1px solid var(--emk-line, #e4e9e7);
  padding: 8px 16px 12px;
}
.emk-desktop-tools {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-bottom: 6px;
}
.emk-desktop-input-row {
  padding: 2px 0;
}
.emk-tool-btn {
  padding: 4px 9px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--emk-muted, #7e8c88);
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.emk-tool-btn:hover,
.emk-tool-btn.is-active {
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-brand, #0e8a78);
}
.emk-desktop-textarea {
  flex: 1;
  min-width: 0;
  min-height: 52px;
  max-height: 160px;
  resize: none;
  overflow-y: auto;
  border: none;
  background: transparent;
  color: var(--emk-ink, #16201e);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.5;
  outline: none;
  padding: 6px 0;
  box-sizing: border-box;
}
.emk-desktop-compose-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 6px;
}
.emk-compose-hint {
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}

/* 移动端底部多行输入栏（左右图标按钮全部底对齐） */
.emk-chat-composer {
  padding: 8px 12px;
  background: var(--emk-surface, #ffffff);
  border-top: 1px solid var(--emk-line, #e4e9e7);
}
.emk-composer-textarea {
  flex: 1;
  min-width: 0;
  min-height: 36px;
  max-height: 112px;
  padding: 7px 12px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 18px;
  background: var(--emk-bg, #f2f5f4);
  color: var(--emk-ink, #16201e);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.45;
  resize: none;
  overflow-y: auto;
  outline: none;
  box-sizing: border-box;
}
.emk-send-btn {
  height: 34px;
  margin-bottom: 1px;
  padding: 0 14px;
  border: none;
  border-radius: 8px;
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
}
.emk-send-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
/* 轻量常用 Emoji 快捷选择栏 */
.emk-emoji-panel {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 14px;
  background: var(--emk-surface, #ffffff);
  border-top: 1px solid var(--emk-line, #e4e9e7);
}
.emk-emoji-item {
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 8px;
  background: transparent;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.emk-emoji-item:hover {
  background: var(--emk-soft, #edf3f1);
}
</style>
