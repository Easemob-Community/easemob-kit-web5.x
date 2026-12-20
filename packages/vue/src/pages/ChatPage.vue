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

    <!-- 桌面模式：设计稿 W2 风格（工具图标栏 + 多行输入框 + 底部提示与发送按钮） -->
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
          <button
            type="button"
            class="emk-tool-btn"
            :class="{ 'is-active': plusOpen }"
            data-emk-plus-toggle
            @click="plusOpen = !plusOpen"
          >
            ＋ 更多
          </button>
        </div>

        <textarea
          v-model="draft"
          class="emk-desktop-textarea"
          rows="3"
          placeholder="发消息..."
          data-emk-composer-input
          @keydown.enter.exact.prevent="onSend"
        />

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

    <!-- 移动模式：紧凑单行输入栏 -->
    <div v-else class="emk-chat-composer">
      <slot name="composer">
        <button
          type="button"
          class="emk-composer-btn"
          data-emk-plus-toggle
          @click="plusOpen = !plusOpen"
        >
          ＋
        </button>
        <input
          v-model="draft"
          type="text"
          class="emk-composer-input"
          placeholder="输入消息..."
          data-emk-composer-input
          @keydown.enter.prevent="onSend"
        />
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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ActionListIds,
  ComposerPlusActions,
  ConversationType,
  defaultKit,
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

const draft = ref('')
const plusOpen = ref(false)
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

/* 桌面端多行输入区（对齐设计稿 W2） */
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
  width: 100%;
  resize: none;
  border: none;
  background: transparent;
  color: var(--emk-ink, #16201e);
  font-family: inherit;
  font-size: 14px;
  line-height: 1.5;
  outline: none;
  padding: 4px 0;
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

/* 移动端单行输入区 */
.emk-chat-composer {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: var(--emk-surface, #ffffff);
  border-top: 1px solid var(--emk-line, #e4e9e7);
}
.emk-composer-btn {
  width: 34px;
  height: 34px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 50%;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-ink, #16201e);
  font-size: 18px;
  cursor: pointer;
  flex-shrink: 0;
}
.emk-composer-input {
  flex: 1;
  height: 36px;
  padding: 0 12px;
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 18px;
  background: var(--emk-bg, #f2f5f4);
  color: var(--emk-ink, #16201e);
  font-size: 14px;
  outline: none;
}
.emk-send-btn {
  height: 32px;
  padding: 0 16px;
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
</style>
