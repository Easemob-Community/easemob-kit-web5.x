<template>
  <!-- 群话题聊天页（PageIds.threadChat）：展示话题标题、回复消息列表、回复输入框与退出/解散入口 -->
  <div class="emk-page emk-thread-chat-page" data-emk-page="threadChat">
    <header class="emk-page-header">
      <button v-if="showBack" type="button" class="emk-back-btn" data-emk-thread-chat-back @click="$emit('back')">
        ‹
      </button>
      <div class="emk-thread-head-info">
        <h2 class="emk-page-title" data-emk-thread-title># {{ threadTitle }}</h2>
        <span class="emk-thread-sub">
          {{ threadDetail?.messageCount ?? messages.length }} 条回复 · {{ threadDetail?.memberCount ?? 1 }} 人参与
        </span>
      </div>
      <div class="emk-thread-head-actions">
        <button
          type="button"
          class="emk-thread-op-btn"
          data-emk-thread-leave
          @click="onLeaveThread"
        >
          退出
        </button>
        <button
          type="button"
          class="emk-thread-op-btn is-danger"
          data-emk-thread-destroy
          @click="onDestroyThread"
        >
          解散
        </button>
      </div>
    </header>

    <!-- 话题回复消息列表 -->
    <div class="emk-thread-messages" data-emk-thread-messages>
      <div v-if="messages.length === 0" class="emk-thread-empty">暂无话题回复，发送第一条回复开始讨论</div>
      <div
        v-for="msg in messages"
        :key="msg.messageId || msg.localId"
        class="emk-thread-msg"
        :class="{ 'is-self': msg.direction === MessageDirection.Send }"
        :data-emk-thread-msg="msg.messageId"
      >
        <div class="emk-thread-msg-sender">{{ msg.from || '我' }}</div>
        <div class="emk-thread-msg-bubble">{{ msg.text || '[非文本消息]' }}</div>
      </div>
    </div>

    <!-- 话题回复输入栏 -->
    <footer class="emk-thread-composer">
      <input
        v-model="draft"
        type="text"
        class="emk-thread-input"
        data-emk-thread-input
        placeholder="回复话题..."
        @keydown.enter.prevent="onSendReply"
      />
      <button
        type="button"
        class="emk-thread-send-btn"
        data-emk-thread-send
        :disabled="!draft.trim() || sending"
        @click="onSendReply"
      >
        发送
      </button>
    </footer>
  </div>
</template>

<script setup lang="ts">
// 群话题聊天页：拉取话题详情与历史消息，支持发送话题回复、退出话题与解散话题。
import { computed, onMounted, ref } from 'vue'
import {
  ConversationType,
  defaultKit,
  EventNames,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
  useMessages,
  type ChatThreadInfo,
  type Kit,
  type Message,
} from '@emkit/vue'

const props = withDefaults(
  defineProps<{
    /** 所属群组 ID */
    groupId?: string
    /** 话题 ID */
    threadId: string
    /** 关联的父消息 ID（可选） */
    messageId?: string
    /** 是否展示返回按钮 */
    showBack?: boolean
    /** 当前 Kit 实例 */
    kit?: Kit
  }>(),
  {
    groupId: '',
    messageId: '',
    showBack: true,
    kit: () => defaultKit,
  }
)

const emit = defineEmits<{
  (e: 'back'): void
}>()

// 话题详情快照
const threadDetail = ref<ChatThreadInfo | undefined>(undefined)
// 输入框草稿文本
const draft = ref('')
// 发送防重复提交状态
const sending = ref(false)

// 订阅当前话题下的消息列表（复用群会话维度按 threadId 索引）
const messages = useMessages(
  () => ConversationType.Group,
  () => props.threadId,
  props.kit
)

/** 话题展示标题 */
const threadTitle = computed(() => threadDetail.value?.threadName || `话题 ${props.threadId}`)

onMounted(async () => {
  if (!props.threadId) return
  // 优先从本地群话题缓存预填，提升首屏速度
  if (props.groupId) {
    const cached = props.kit.getThreads(props.groupId).find((t) => t.threadId === props.threadId)
    if (cached) threadDetail.value = cached
  }
  // 同步拉取话题详情与话题历史消息
  try {
    const detailRes = await props.kit.run(Ops.threadFetchDetail, { threadId: props.threadId })
    threadDetail.value = detailRes.thread
  } catch {
    // 获取详情失败时保留本地缓存展示
  }
  try {
    await props.kit.run(Ops.messageLoadHistory, {
      conversationId: props.threadId,
      type: ConversationType.Group,
      limit: 20,
    })
  } catch {
    // 历史消息拉取失败不影响继续发送回复
  }
})

/** 发送一条话题文本回复，并同步刷新话题消息计数与父消息摘要 */
async function onSendReply(): Promise<void> {
  const text = draft.value.trim()
  if (!text || sending.value || !props.threadId) return
  sending.value = true
  try {
    const now = Date.now()
    const msg: Message = {
      messageId: '',
      localId: `thread_msg_${now}`,
      conversationId: props.threadId,
      conversationType: ConversationType.Group,
      from: '',
      to: props.threadId,
      type: MessageType.Text,
      text,
      timestamp: now,
      localTimestamp: now,
      status: MessageStatus.Sending,
      direction: MessageDirection.Send,
      ext: {
        emkitThreadId: props.threadId,
        ...(props.groupId ? { emkitParentGroupId: props.groupId } : {}),
      },
    }
    const sent = await props.kit.run(Ops.messageSend, { message: msg })
    draft.value = ''

    // 更新本地话题摘要与所属群消息的 threadInfo 计数
    const parentGroupId = threadDetail.value?.parentId || props.groupId
    const parentMsgId = threadDetail.value?.messageId || props.messageId
    const updatedThread: ChatThreadInfo = {
      threadId: props.threadId,
      threadName: threadDetail.value?.threadName || '话题讨论',
      parentId: parentGroupId,
      messageId: parentMsgId,
      ownerId: threadDetail.value?.ownerId,
      messageCount: (threadDetail.value?.messageCount ?? 0) + 1,
      memberCount: threadDetail.value?.memberCount ?? 1,
      createdAt: threadDetail.value?.createdAt ?? now,
      lastMessagePreview: text,
      lastMessageFrom: sent.message.from || '我',
      lastMessageAt: now,
    }
    threadDetail.value = updatedThread
    if (parentGroupId) {
      props.kit.upsertThread(updatedThread)
      if (parentMsgId) {
        props.kit.updateMessageThreadInfo(parentGroupId, parentMsgId, updatedThread)
      }
    }
  } finally {
    sending.value = false
  }
}

/** 退出当前话题并通知宿主 */
async function onLeaveThread(): Promise<void> {
  if (!props.threadId) return
  try {
    await props.kit.run(Ops.threadLeave, { threadId: props.threadId })
    props.kit.events.emit(EventNames.feedback, {
      kind: 'info',
      messageKey: 'thread.left',
      message: '已退出话题',
    })
    emit('back')
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err ?? '')
    props.kit.events.emit(EventNames.feedback, {
      kind: 'error',
      messageKey: 'thread.leaveFailed',
      message: raw ? `退出话题失败：${raw}` : '退出话题失败，请稍后重试',
    })
  }
}

/** 解散当前话题并通知宿主 */
async function onDestroyThread(): Promise<void> {
  if (!props.threadId) return
  try {
    await props.kit.run(Ops.threadDestroy, { threadId: props.threadId })
    props.kit.events.emit(EventNames.feedback, {
      kind: 'info',
      messageKey: 'thread.destroyed',
      message: '话题已解散',
    })
    emit('back')
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err ?? '')
    props.kit.events.emit(EventNames.feedback, {
      kind: 'error',
      messageKey: 'thread.destroyFailed',
      message: raw ? `解散话题失败：${raw}` : '解散话题失败，请稍后重试',
    })
  }
}
</script>

<style scoped>
.emk-thread-chat-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--emk-bg, #f4f7f6);
}
.emk-page-header {
  min-height: 54px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  background: var(--emk-surface, #ffffff);
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-back-btn {
  border: none;
  background: transparent;
  font-size: 22px;
  color: var(--emk-ink, #16201e);
  cursor: pointer;
}
.emk-thread-head-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.emk-page-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-thread-sub {
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}
.emk-thread-head-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.emk-thread-op-btn {
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid var(--emk-line, #d7e0dd);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  font-size: 12px;
  cursor: pointer;
}
.emk-thread-op-btn.is-danger {
  color: var(--emk-danger, #e5484d);
  border-color: rgba(229, 72, 77, 0.32);
}
.emk-thread-messages {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.emk-thread-empty {
  padding: 36px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--emk-muted, #7e8c88);
}
.emk-thread-msg {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
}
.emk-thread-msg.is-self {
  align-items: flex-end;
}
.emk-thread-msg-sender {
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}
.emk-thread-msg-bubble {
  max-width: 82%;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 13.5px;
  line-height: 1.45;
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  box-shadow: 0 1px 2px rgba(16, 36, 32, 0.06);
}
.emk-thread-msg.is-self .emk-thread-msg-bubble {
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
}
.emk-thread-composer {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: var(--emk-surface, #ffffff);
  border-top: 1px solid var(--emk-line, #e4e9e7);
}
.emk-thread-input {
  flex: 1;
  height: 36px;
  padding: 0 12px;
  border-radius: 9px;
  border: 1px solid var(--emk-line, #d7e0dd);
  font-size: 13.5px;
  outline: none;
}
.emk-thread-input:focus {
  border-color: var(--emk-brand, #0e8a78);
}
.emk-thread-send-btn {
  height: 36px;
  padding: 0 14px;
  border: none;
  border-radius: 9px;
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.emk-thread-send-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
