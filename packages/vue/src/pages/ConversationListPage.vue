<template>
  <!-- 目的地页面：会话列表，支持搜索框、全部/单聊/群聊筛选胶囊，开放 header / item / footer 插槽 -->
  <div class="emk-page emk-conv-list-page" data-emk-page="conversationList">
    <header class="emk-page-header">
      <slot name="header">
        <h2 class="emk-page-title">消息</h2>
        <button type="button" class="emk-icon-btn" title="发起聊天" data-emk-new-chat @click="onNewChat">＋</button>
      </slot>
    </header>

    <!-- 搜索框与类型筛选胶囊（对齐设计稿 W2/W3） -->
    <div class="emk-conv-toolbar">
      <input
        v-model="searchQuery"
        type="text"
        class="emk-conv-search"
        placeholder="搜索会话"
        aria-label="搜索会话"
      />
      <div class="emk-conv-chips">
        <button
          type="button"
          class="emk-chip"
          :class="{ 'is-active': filterType === 'all' }"
          @click="filterType = 'all'"
        >
          全部
        </button>
        <button
          type="button"
          class="emk-chip"
          :class="{ 'is-active': filterType === ConversationType.Single }"
          @click="filterType = ConversationType.Single"
        >
          单聊
        </button>
        <button
          type="button"
          class="emk-chip"
          :class="{ 'is-active': filterType === ConversationType.Group }"
          @click="filterType = ConversationType.Group"
        >
          群聊
        </button>
      </div>
    </div>

    <div class="emk-scroll-body">
      <div v-if="filteredConversations.length === 0" class="emk-empty">暂无会话</div>

      <div
        v-for="conv in filteredConversations"
        :key="`${conv.type}:${conv.conversationId}`"
        class="emk-conv-item"
        :class="{
          'is-pinned': conv.isPinned,
          'is-active': activeKey === `${conv.type}:${conv.conversationId}`,
        }"
        :data-conversation-id="conv.conversationId"
        @click="onSelect(conv)"
        @contextmenu.prevent="onContextMenu(conv)"
      >
        <slot name="item" :conversation="conv">
          <EmAvatar
            class="emk-conv-avatar"
            :avatar-url="resolveConvAvatar(conv)"
            :name="resolveConvName(conv)"
            :id="conv.conversationId"
            :size="38"
            :radius="11"
            :variant="conv.type === ConversationType.Group ? 'group' : 'user'"
          />
          <div class="emk-conv-main">
            <div class="emk-conv-top">
              <span class="emk-conv-name">
                {{ resolveConvName(conv) }}
                <span v-if="conv.isPinned" class="emk-pin-tag">置顶</span>
              </span>
              <span v-if="conv.lastMessageAt" class="emk-conv-time">{{ formatTime(conv.lastMessageAt) }}</span>
            </div>
            <div class="emk-conv-bottom">
              <span class="emk-conv-preview">{{ previewOf(conv) }}</span>
              <span v-if="conv.unreadCount > 0" class="emk-badge" :class="{ 'is-muted': conv.isMuted }">
                {{ conv.unreadCount > 99 ? '99+' : conv.unreadCount }}
              </span>
            </div>
          </div>
          <button type="button" class="emk-more-btn" title="更多操作" @click.stop="onContextMenu(conv)">···</button>
        </slot>
      </div>
    </div>

    <div v-if="$slots.footer" class="emk-page-footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup lang="ts">
// 会话列表页：订阅数据层会话列表，支持本地关键词搜索与单聊/群聊筛选
import { computed, onMounted, ref, watch } from 'vue'
import {
  ActionListIds,
  ConversationType,
  defaultKit,
  Intents,
  MessageType,
  Ops,
  type Conversation,
  type Kit,
} from '@emkit/core'
import { useConversations, useUsers } from '../composables'
import EmAvatar from '../components/EmAvatar.vue'

const props = withDefaults(
  defineProps<{
    kit?: Kit
    activeKey?: string
    autoLoad?: boolean
    /** 桌面端由 KitHost 直接切换中栏时可设为 false，避免叠加弹出全屏 chat 覆层 */
    emitTapIntent?: boolean
  }>(),
  {
    kit: () => defaultKit,
    activeKey: '',
    autoLoad: true,
    emitTapIntent: true,
  }
)

const emit = defineEmits<{
  (e: 'select', conversation: Conversation): void
}>()

const conversations = useConversations(props.kit)
// 订阅全量用户资料表，单聊会话实时渲染最新昵称与头像
const users = useUsers(() => props.kit)
const searchQuery = ref('')
const filterType = ref<'all' | ConversationType>('all')

/** 解析会话展示名称：单聊优先取数据层用户昵称，回退会话名与 conversationId */
function resolveConvName(conv: Conversation): string {
  if (conv.type === ConversationType.Single) {
    const nick = users.value.get(conv.conversationId)?.nickname?.trim()
    if (nick) return nick
  }
  return conv.name || conv.conversationId
}

/** 解析会话头像 URL：单聊优先取数据层用户头像，回退会话自身 avatarUrl */
function resolveConvAvatar(conv: Conversation): string {
  if (conv.type === ConversationType.Single) {
    const userAvatar = users.value.get(conv.conversationId)?.avatarUrl
    if (userAvatar !== undefined) return userAvatar.trim()
  }
  return conv.avatarUrl?.trim() || ''
}

// 会话列表更新时，自动为缺失资料的单聊会话批量拉取用户资料
watch(
  conversations,
  (list) => {
    const singleIds = list
      .filter((c) => c.type === ConversationType.Single)
      .map((c) => c.conversationId)
    if (singleIds.length > 0) {
      void props.kit.fetchUserProfiles(singleIds).catch(() => {})
    }
  },
  { immediate: true }
)

const filteredConversations = computed(() => {
  const kw = searchQuery.value.trim().toLowerCase()
  return conversations.value.filter((conv) => {
    if (filterType.value !== 'all' && conv.type !== filterType.value) return false
    if (!kw) return true
    const name = resolveConvName(conv).toLowerCase()
    const id = conv.conversationId.toLowerCase()
    return name.includes(kw) || id.includes(kw)
  })
})

onMounted(() => {
  if (props.autoLoad) {
    void props.kit.run(Ops.conversationLoadList, {}).catch(() => {})
  }
})

function formatTime(ts: number): string {
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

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
    case MessageType.Combine:
      return '[聊天记录]'
    default:
      return m.text ?? ''
  }
}

function onSelect(conv: Conversation): void {
  emit('select', conv)
  if (props.emitTapIntent) {
    void props.kit.intents.emit(Intents.conversationTap, {
      conversationId: conv.conversationId,
      type: conv.type,
    })
  }
}

function onNewChat(): void {
  void props.kit.intents.emit(Intents.conversationsNewChatTap, undefined as unknown as void)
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
  padding: 14px 14px 8px;
}
.emk-page-title {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
}
.emk-icon-btn {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 8px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-brand, #0e8a78);
  font-size: 17px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.emk-conv-toolbar {
  padding: 0 12px 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-conv-search {
  width: 100%;
  height: 32px;
  padding: 0 10px;
  border: none;
  border-radius: 9px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-ink, #16201e);
  font-size: 12px;
  outline: none;
}
.emk-conv-chips {
  display: flex;
  gap: 6px;
}
.emk-chip {
  padding: 3px 10px;
  border: none;
  border-radius: 999px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-muted, #7e8c88);
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}
.emk-chip.is-active {
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-weight: 500;
}
.emk-scroll-body {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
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
  padding: 9px 8px;
  border-radius: 10px;
  cursor: pointer;
  transition: background 0.12s ease;
}
.emk-conv-item:hover {
  background: var(--emk-soft, #edf3f1);
}
.emk-conv-item.is-active {
  background: var(--emk-brand-soft, #d9ece8);
}
.emk-avatar {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  background: var(--emk-amber, #c97a16);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 14px;
  flex-shrink: 0;
}
.emk-avatar.is-group {
  background: var(--emk-brand, #0e8a78);
}
.emk-conv-main {
  flex: 1;
  min-width: 0;
}
.emk-conv-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}
.emk-conv-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-pin-tag {
  margin-left: 4px;
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-brand, #0e8a78);
  font-size: 10px;
  font-weight: 500;
}
.emk-conv-time {
  font-size: 10px;
  color: var(--emk-muted, #7e8c88);
  flex-shrink: 0;
}
.emk-conv-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 2px;
}
.emk-conv-preview {
  font-size: 11.5px;
  color: var(--emk-muted, #7e8c88);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-badge {
  min-width: 17px;
  height: 17px;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--emk-danger, #e5484d);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.emk-badge.is-muted {
  background: var(--emk-muted, #7e8c88);
}
.emk-more-btn {
  border: none;
  background: transparent;
  color: var(--emk-muted, #7e8c88);
  cursor: pointer;
  padding: 2px 4px;
  opacity: 0.65;
  flex-shrink: 0;
}
.emk-more-btn:hover {
  opacity: 1;
}
</style>
