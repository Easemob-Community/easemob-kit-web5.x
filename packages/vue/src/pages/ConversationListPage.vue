<template>
  <!-- 目的地页面：会话列表，开放 header / item / footer 插槽 -->
  <div class="emk-page emk-conv-list-page" data-emk-page="conversationList">
    <header class="emk-page-header">
      <slot name="header">
        <h2 class="emk-page-title">消息</h2>
        <button type="button" class="emk-icon-btn" data-emk-new-chat @click="onNewChat">＋</button>
      </slot>
    </header>

    <div class="emk-scroll-body">
      <div v-if="conversations.length === 0" class="emk-empty">暂无会话</div>

      <div
        v-for="conv in conversations"
        :key="`${conv.type}:${conv.conversationId}`"
        class="emk-conv-item"
        :class="{ 'is-pinned': conv.isPinned, 'is-active': activeKey === `${conv.type}:${conv.conversationId}` }"
        :data-conversation-id="conv.conversationId"
        @click="onSelect(conv)"
        @contextmenu.prevent="onContextMenu(conv)"
      >
        <slot name="item" :conversation="conv">
          <div class="emk-avatar">{{ (conv.name || conv.conversationId).slice(0, 1).toUpperCase() }}</div>
          <div class="emk-conv-main">
            <div class="emk-conv-top">
              <span class="emk-conv-name">
                <span v-if="conv.isPinned" class="emk-pin-tag">置顶</span>
                {{ conv.name || conv.conversationId }}
              </span>
              <span v-if="conv.unreadCount > 0" class="emk-badge" :class="{ 'is-muted': conv.isMuted }">
                {{ conv.unreadCount > 99 ? '99+' : conv.unreadCount }}
              </span>
            </div>
            <div class="emk-conv-preview">{{ previewOf(conv) }}</div>
          </div>
          <button type="button" class="emk-more-btn" @click.stop="onContextMenu(conv)">···</button>
        </slot>
      </div>
    </div>

    <div v-if="$slots.footer" class="emk-page-footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup lang="ts">
// 会话列表页：订阅数据层会话列表，交互通过 Intents 与 ActionListIds 发出
import { onMounted } from 'vue'
import {
  ActionListIds,
  defaultKit,
  Intents,
  MessageType,
  Ops,
  type Conversation,
  type Kit,
} from '@emkit/core'
import { useConversations } from '../composables'

const props = withDefaults(
  defineProps<{
    kit?: Kit
    activeKey?: string
    autoLoad?: boolean
  }>(),
  {
    kit: () => defaultKit,
    activeKey: '',
    autoLoad: true,
  }
)

const emit = defineEmits<{
  (e: 'select', conversation: Conversation): void
}>()

const conversations = useConversations(props.kit)

onMounted(() => {
  if (props.autoLoad) {
    void props.kit.run(Ops.conversationLoadList, {}).catch(() => {})
  }
})

function previewOf(conv: Conversation): string {
  const m = conv.lastMessage
  if (!m) return '暂无消息'
  switch (m.type) {
    case MessageType.Image:
      return '[图片]'
    case MessageType.Video:
      return '[视频]'
    case MessageType.Voice:
      return '[语音]'
    case MessageType.File:
      return `[文件] ${m.attachment?.fileName ?? ''}`
    case MessageType.Location:
      return `[位置] ${m.location?.name ?? ''}`
    case MessageType.UserCard:
      return `[名片] ${m.card?.nickname ?? m.card?.userId ?? ''}`
    default:
      return m.text ?? ''
  }
}

function onSelect(conv: Conversation): void {
  emit('select', conv)
  void props.kit.intents.emit(Intents.conversationTap, {
    conversationId: conv.conversationId,
    type: conv.type,
  })
}

function onNewChat(): void {
  void props.kit.intents.emit(Intents.conversationListNewChat, undefined as unknown as void)
}

function onContextMenu(conv: Conversation): void {
  props.kit.presentActions(ActionListIds.conversationLongPress, {
    conversationId: conv.conversationId,
    type: conv.type,
    pinned: !conv.isPinned,
    muted: !conv.isMuted,
  })
}
</script>

<style scoped>
.emk-conv-list-page {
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
.emk-page-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
}
.emk-icon-btn {
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 8px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-brand, #0e8a78);
  font-size: 18px;
  cursor: pointer;
}
.emk-scroll-body {
  flex: 1;
  overflow-y: auto;
}
.emk-empty {
  padding: 36px 16px;
  text-align: center;
  color: var(--emk-muted, #7e8c88);
  font-size: 13px;
}
.emk-conv-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px 14px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  cursor: pointer;
}
.emk-conv-item.is-pinned {
  background: var(--emk-soft, #edf3f1);
}
.emk-conv-item.is-active {
  background: var(--emk-brand-soft, #d9ece8);
}
.emk-avatar {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  flex-shrink: 0;
}
.emk-conv-main {
  flex: 1;
  min-width: 0;
}
.emk-conv-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.emk-conv-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-pin-tag {
  margin-right: 4px;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--emk-brand, #0e8a78);
  color: #fff;
  font-size: 10px;
}
.emk-conv-preview {
  margin-top: 2px;
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--emk-danger, #e5484d);
  color: #fff;
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.emk-badge.is-muted {
  background: var(--emk-muted, #7e8c88);
}
.emk-more-btn {
  border: none;
  background: transparent;
  color: var(--emk-muted, #7e8c88);
  cursor: pointer;
}
</style>
