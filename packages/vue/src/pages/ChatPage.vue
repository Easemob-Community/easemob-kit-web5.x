<template>
  <!-- 目的地页面：聊天页，开放 header / message / composer 插槽 -->
  <div class="emk-page emk-chat-page" data-emk-page="chat">
    <header class="emk-chat-header">
      <slot name="header">
        <div class="emk-chat-header-left">
          <button v-if="showBack" type="button" class="emk-back-btn" @click="$emit('back')">‹</button>
          <span class="emk-chat-title">{{ title || conversationId }}</span>
        </div>
        <div class="emk-chat-header-actions">
          <button
            v-for="act in headerActions"
            :key="act.id"
            type="button"
            class="emk-header-act-btn"
            @click="act.perform()"
          >
            {{ act.label }}
          </button>
          <button type="button" class="emk-header-act-btn" @click="onOpenDetail">详情</button>
        </div>
      </slot>
    </header>

    <div class="emk-chat-messages">
      <div class="emk-load-more-wrap">
        <button type="button" class="emk-load-more-btn" @click="onLoadHistory">加载更多历史消息</button>
      </div>
      <MessageBubble
        v-for="msg in messages"
        :key="msg.messageId"
        :message="msg"
        :kit="kit"
      />
    </div>

    <div class="emk-chat-composer">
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
  ConversationType,
  defaultKit,
  Intents,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
  type Kit,
} from '@emkit/core'
import { useMessages } from '../composables'
import MessageBubble from '../components/MessageBubble.vue'
import PlusPanel from '../components/PlusPanel.vue'

const props = withDefaults(
  defineProps<{
    conversationId: string
    type?: ConversationType
    title?: string
    showBack?: boolean
    kit?: Kit
  }>(),
  {
    type: ConversationType.Single,
    title: '',
    showBack: false,
    kit: () => defaultKit,
  }
)

defineEmits<{
  (e: 'back'): void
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

function openCurrent(): void {
  if (!props.conversationId) return
  props.kit.openConversation(props.type, props.conversationId)
}

watch(
  () => [props.type, props.conversationId] as const,
  ([nextType, nextId], oldVal) => {
    if (oldVal) {
      props.kit.closeConversation(oldVal[0], oldVal[1])
    }
    if (nextId) {
      props.kit.openConversation(nextType, nextId)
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
  if (props.type === ConversationType.Group) {
    void props.kit.intents.emit(Intents.chatOpenDetail, {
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
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: var(--emk-surface, #ffffff);
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-chat-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
}
.emk-back-btn {
  border: none;
  background: transparent;
  font-size: 22px;
  color: var(--emk-ink, #16201e);
  cursor: pointer;
}
.emk-chat-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
}
.emk-chat-header-actions {
  display: flex;
  gap: 6px;
}
.emk-header-act-btn {
  border: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  border-radius: 8px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}
.emk-chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 12px 0;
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
  height: 34px;
  padding: 0 14px;
  border: none;
  border-radius: 17px;
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.emk-send-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
