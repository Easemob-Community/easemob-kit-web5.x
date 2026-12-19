<template>
  <div
    class="emk-host"
    :class="`emk-host--${resolvedLayout}`"
    :data-emk-layout="resolvedLayout"
    :style="themeStyle"
  >
    <!-- 桌面端布局（严格对齐用户提供的微信桌面参考图 1 & 图 2）：
         1. 左侧 56px 深色 Rail（顶部个人头像可点编辑资料 + 消息 + 通讯录）
         2. 264px 列表栏（消息页签：会话列表；通讯录页签：分组折叠树）
         3. 主内容区：消息页签仅展示纯聊天区（资料栏默认折叠按需抽屉展开）；通讯录页签仅居中展示好友/群详情卡片或好友申请列表 -->
    <template v-if="resolvedLayout === 'desktop'">
      <!-- 1. 最左侧深色图标导航栏 -->
      <nav class="emk-rail" data-emk-rail aria-label="主导航">
        <!-- 顶部个人头像入口（点击打开个人资料/昵称/头像/签名编辑） -->
        <button
          type="button"
          class="emk-rail-profile-btn"
          :title="`个人资料：${currentUserLabel}`"
          data-emk-open-profile
          @click="$emit('open-profile')"
        >
          <img
            v-if="currentUserAvatar"
            class="emk-rail-av-img"
            :src="currentUserAvatar"
            :alt="currentUserLabel"
          />
          <span v-else class="emk-rail-av">{{ currentUserInitial }}</span>
        </button>

        <button
          type="button"
          class="emk-rail-btn"
          :class="{ 'is-active': activeTab === 'conversations' }"
          title="消息"
          data-emk-tab-conversations
          @click="activeTab = 'conversations'"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.2A1 1 0 0 1 4 18.4Z" />
          </svg>
          <span v-if="totalUnread > 0" class="emk-rail-badge">{{ totalUnread > 99 ? '99+' : totalUnread }}</span>
        </button>

        <button
          type="button"
          class="emk-rail-btn"
          :class="{ 'is-active': activeTab === 'contacts' }"
          title="通讯录"
          data-emk-tab-contacts
          @click="activeTab = 'contacts'"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="9" cy="8.5" r="3" />
            <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
            <path d="M16 6.2a3 3 0 0 1 0 5.6" />
            <path d="M17.5 14.2a5.5 5.5 0 0 1 3 4.8" />
          </svg>
        </button>
      </nav>

      <!-- 2. 左侧列表栏（264px） -->
      <aside class="emk-col-left">
        <ConversationListPage
          v-if="activeTab === 'conversations'"
          :kit="kit"
          :active-key="activeConv ? `${activeConv.type}:${activeConv.conversationId}` : ''"
          :auto-load="autoLoad"
          :emit-tap-intent="false"
          @select="onDesktopSelectConversation"
        />
        <ContactsPage
          v-else
          :kit="kit"
          :desktop="true"
          :selected-key="contactSelectedKey"
          @select-contact="onSelectContact"
          @select-group="onSelectGroup"
          @select-requests="onSelectRequests"
        />
      </aside>

      <!-- 3. 右侧主内容区：按当前页签分别渲染纯聊天区（图 1）或纯详情区（图 2） -->
      <main class="emk-col-center">
        <!-- 消息页签：右侧直接展示聊天主区 -->
        <template v-if="activeTab === 'conversations'">
          <ChatPage
            v-if="activeConv"
            :kit="kit"
            :conversation-id="activeConv.conversationId"
            :type="activeConv.type"
            :title="activeConv.name || activeConv.conversationId"
            :subtitle="activeConv.conversationId"
            :desktop="true"
            :sidebar-open="sidebarOpen"
            @toggle-sidebar="sidebarOpen = !sidebarOpen"
          />
          <div v-else class="emk-center-empty">选择一个会话开始聊天</div>
        </template>

        <!-- 通讯录页签：右侧仅展示所选好友/群详情卡片或好友申请列表 -->
        <template v-else>
          <ContactRequestsPage
            v-if="contactDetail?.kind === 'requests'"
            :kit="kit"
          />
          <UserProfilePage
            v-else-if="contactDetail?.kind === 'user'"
            :kit="kit"
            :user-id="contactDetail.id"
            :embedded="true"
            @send-message="onStartSingleChat"
          />
          <GroupDetailPage
            v-else-if="contactDetail?.kind === 'group'"
            :kit="kit"
            :group-id="contactDetail.id"
            :embedded="true"
            @send-message="onStartGroupChat"
          />
          <div v-else class="emk-center-empty">选择左侧联系人或群聊查看详情</div>
        </template>
      </main>

      <!-- 可按需展开的聊天信息抽屉栏（仅在消息页签主动点击“聊天信息”时显示，默认关闭） -->
      <aside
        v-if="activeTab === 'conversations' && activeConv && sidebarOpen"
        class="emk-col-right"
        data-emk-sidebar
      >
        <div class="emk-side-head">
          <span>{{ activeConv.type === ConversationType.Group ? '群资料' : '聊天信息' }}</span>
          <button
            type="button"
            class="emk-side-close"
            title="收起侧栏"
            @click="sidebarOpen = false"
          >
            ×
          </button>
        </div>
        <div class="emk-side-body">
          <GroupDetailPage
            v-if="activeConv.type === ConversationType.Group"
            :kit="kit"
            :group-id="activeConv.conversationId"
          />
          <UserProfilePage
            v-else
            :kit="kit"
            :user-id="activeConv.conversationId"
          />
        </div>
      </aside>
    </template>

    <!-- 移动端 H5 单栏布局：主列表 + 底部 Tab -->
    <template v-else>
      <div class="emk-mobile-main">
        <ConversationListPage
          v-if="activeTab === 'conversations'"
          :kit="kit"
          :auto-load="autoLoad"
          :emit-tap-intent="true"
          @select="onMobileSelectConversation"
        />
        <ContactsPage v-else :kit="kit" />
      </div>
      <nav class="emk-mobile-tabs">
        <button
          type="button"
          class="emk-tab-btn"
          :class="{ 'is-active': activeTab === 'conversations' }"
          @click="activeTab = 'conversations'"
        >
          消息
        </button>
        <button
          type="button"
          class="emk-tab-btn"
          :class="{ 'is-active': activeTab === 'contacts' }"
          @click="activeTab = 'contacts'"
        >
          通讯录
        </button>
      </nav>
    </template>

    <!-- 导航栈顶层页面（移动端目的地页或桌面端居中流程弹窗，点击遮罩或按 Esc 均可关闭） -->
    <div
      v-if="topFrame"
      class="emk-stack-overlay"
      :class="{ 'is-modal': resolvedLayout === 'desktop' }"
      :data-emk-frame-type="topFrame.descriptor.type"
      @click.self="topFrame.back()"
    >
      <div class="emk-stack-inner">
        <component
          :is="resolveFrameComponent(topFrame.descriptor.type)"
          v-if="resolveFrameComponent(topFrame.descriptor.type)"
          v-bind="topFrame.descriptor.props"
          :kit="kit"
          :show-back="true"
          @complete="topFrame.complete"
          @back="topFrame.back"
        />
        <div v-else class="emk-fallback-modal">
          <p>当前环境暂不支持该操作（{{ topFrame.descriptor.type }}）</p>
          <button type="button" class="emk-fallback-close" @click="topFrame.back()">关闭</button>
        </div>
      </div>
    </div>

    <!-- 全局动作菜单（由 navAdapter.presentActions 触发） -->
    <ActionSheet
      v-if="navAdapter.state.actionSheet"
      :actions="navAdapter.state.actionSheet.actions"
      :presenter="resolvedLayout === 'desktop' ? 'popover' : 'sheet'"
      @close="navAdapter.dismissActions()"
    />
  </div>
</template>

<script setup lang="ts">
// KitHost：挂载导航适配层、微信风格桌面双页签布局（消息纯聊天区 / 通讯录纯详情区）与移动端单栏布局
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ConversationType,
  defaultKit,
  PageIds,
  type Conversation,
  type Kit,
} from '@emkit/core'
import { buildThemeStyle } from '../theme'
import { useConversations, useViewportMode } from '../composables'
import { createVueNavAdapter, type VueNavAdapter } from '../nav-adapter'
import ActionSheet from './ActionSheet.vue'
import ConversationListPage from '../pages/ConversationListPage.vue'
import ChatPage from '../pages/ChatPage.vue'
import ContactsPage from '../pages/ContactsPage.vue'
import ContactRequestsPage from '../pages/ContactRequestsPage.vue'
import UserProfilePage from '../pages/UserProfilePage.vue'
import GroupDetailPage from '../pages/GroupDetailPage.vue'

type ContactDetailState =
  | { kind: 'requests' }
  | { kind: 'user'; id: string }
  | { kind: 'group'; id: string }
  | null

const props = withDefaults(
  defineProps<{
    kit?: Kit
    adapter?: VueNavAdapter
    layout?: 'auto' | 'mobile' | 'desktop'
    themeMode?: 'light' | 'dark'
    autoLoad?: boolean
    currentUser?: string
    currentUserAvatar?: string
  }>(),
  {
    kit: () => defaultKit,
    adapter: undefined,
    layout: 'auto',
    themeMode: 'light',
    autoLoad: true,
    currentUser: '我',
    currentUserAvatar: '',
  }
)

defineEmits<{
  (e: 'open-profile'): void
}>()

const navAdapter = props.adapter ?? createVueNavAdapter()
const viewportMode = useViewportMode()
const conversations = useConversations(props.kit)
const activeTab = ref<'conversations' | 'contacts'>('conversations')
const activeConv = ref<Conversation | null>(null)
const contactDetail = ref<ContactDetailState>(null)
// 默认折叠右侧资料栏，点击会话后直接展示干净的聊天主区（参考图 1）
const sidebarOpen = ref(false)

const resolvedLayout = computed<'mobile' | 'desktop'>(() =>
  props.layout === 'auto' ? viewportMode.value : props.layout
)

const themeStyle = computed(() => buildThemeStyle(props.themeMode, props.kit.theme.get()))

const totalUnread = computed(() =>
  conversations.value.reduce((sum, c) => sum + (c.isMuted ? 0 : c.unreadCount), 0)
)

const currentUserLabel = computed(() => props.currentUser || '我')
const currentUserInitial = computed(() => currentUserLabel.value.slice(0, 1).toUpperCase())

const contactSelectedKey = computed(() => {
  if (!contactDetail.value) return ''
  if (contactDetail.value.kind === 'requests') return 'requests'
  return `${contactDetail.value.kind}:${contactDetail.value.id}`
})

const topFrame = computed(() => {
  const frames = navAdapter.state.frames
  return frames.length > 0 ? frames[frames.length - 1] : null
})

watch(resolvedLayout, (mode) => {
  if (mode === 'desktop' && topFrame.value?.descriptor.type === PageIds.chat) {
    navAdapter.popToBase()
  }
})

function resolveFrameComponent(pageType: string): unknown {
  return props.kit.pages.resolve(pageType) ?? null
}

function handleKeydown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && topFrame.value) {
    topFrame.value.back()
  }
}

function onDesktopSelectConversation(conv: Conversation): void {
  activeConv.value = conv
}

function onMobileSelectConversation(conv: Conversation): void {
  activeConv.value = conv
}

function onSelectContact(userId: string): void {
  contactDetail.value = { kind: 'user', id: userId }
}

function onSelectGroup(groupId: string): void {
  contactDetail.value = { kind: 'group', id: groupId }
}

function onSelectRequests(): void {
  contactDetail.value = { kind: 'requests' }
}

function onStartSingleChat(userId: string): void {
  const user = props.kit.getUserSnapshot(userId)
  activeConv.value = {
    conversationId: userId,
    type: ConversationType.Single,
    unreadCount: 0,
    lastMessageAt: Date.now(),
    isPinned: false,
    isMuted: false,
    name: user?.nickname || userId,
    avatarUrl: user?.avatarUrl,
  }
  activeTab.value = 'conversations'
  sidebarOpen.value = false
}

function onStartGroupChat(groupId: string): void {
  const group = props.kit.getGroupSnapshot(groupId)
  activeConv.value = {
    conversationId: groupId,
    type: ConversationType.Group,
    unreadCount: 0,
    lastMessageAt: Date.now(),
    isPinned: false,
    isMuted: false,
    name: group?.name || groupId,
  }
  activeTab.value = 'conversations'
  sidebarOpen.value = false
}

onMounted(() => {
  props.kit.setAdapter(navAdapter)
  navAdapter.installPopstate()
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeydown)
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown)
  }
  navAdapter.uninstallPopstate()
  if (props.kit.getAdapter() === navAdapter) {
    props.kit.setAdapter(null)
  }
})
</script>

<style scoped>
.emk-host {
  position: relative;
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 480px;
  background: var(--emk-bg, #f2f5f4);
  color: var(--emk-ink, #16201e);
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
  overflow: hidden;
}
.emk-host--desktop {
  flex-direction: row;
}
.emk-host--mobile {
  flex-direction: column;
}

/* 1. 左侧 56px 深色图标导航栏（个人头像在顶部，参考图 1 & 图 2） */
.emk-rail {
  width: 56px;
  flex: none;
  background: #16201e;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 14px 0 12px;
}
.emk-rail-profile-btn {
  padding: 0;
  border: none;
  background: transparent;
  cursor: pointer;
  margin-bottom: 8px;
}
.emk-rail-av,
.emk-rail-av-img {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  display: grid;
  place-items: center;
}
.emk-rail-av {
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-size: 14px;
  font-weight: 700;
}
.emk-rail-av-img {
  object-fit: cover;
}
.emk-rail-btn {
  width: 36px;
  height: 36px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: #7c8a86;
  display: grid;
  place-items: center;
  position: relative;
  cursor: pointer;
}
.emk-rail-btn:hover {
  color: #ffffff;
}
.emk-rail-btn.is-active {
  background: rgba(255, 255, 255, 0.12);
  color: #3cc5ae;
}
.emk-rail-btn.is-active::before {
  content: '';
  position: absolute;
  left: -10px;
  top: 9px;
  width: 3px;
  height: 18px;
  border-radius: 0 3px 3px 0;
  background: #3cc5ae;
}
.emk-rail-badge {
  position: absolute;
  top: 1px;
  right: -1px;
  min-width: 15px;
  height: 15px;
  padding: 0 3px;
  border-radius: 8px;
  background: var(--emk-danger, #e5484d);
  color: #ffffff;
  font-size: 9px;
  font-weight: 600;
  display: grid;
  place-items: center;
  border: 1.5px solid #16201e;
}

/* 2. 会话 / 通讯录列（264px） */
.emk-col-left {
  width: 264px;
  flex: none;
  border-right: 1px solid var(--emk-line, #e4e9e7);
  display: flex;
  flex-direction: column;
  background: var(--emk-surface, #ffffff);
  min-width: 0;
}

/* 3. 主内容区（消息纯聊天区 / 通讯录纯详情区） */
.emk-col-center {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.emk-center-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--emk-muted, #7e8c88);
  font-size: 14px;
}

/* 4. 按需展开的聊天信息抽屉栏（268px） */
.emk-col-right {
  width: 268px;
  flex: none;
  border-left: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-surface, #ffffff);
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.emk-side-head {
  height: 54px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  font-size: 14px;
  font-weight: 600;
}
.emk-side-close {
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--emk-muted, #7e8c88);
  font-size: 18px;
  cursor: pointer;
}
.emk-side-close:hover {
  background: var(--emk-soft, #edf3f1);
}
.emk-side-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

/* 移动端底部导航 */
.emk-mobile-tabs {
  display: flex;
  border-top: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-surface, #ffffff);
}
.emk-tab-btn {
  flex: 1;
  padding: 10px;
  border: none;
  background: transparent;
  color: var(--emk-muted, #7e8c88);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.emk-tab-btn.is-active {
  color: var(--emk-brand, #0e8a78);
}
.emk-mobile-main {
  flex: 1;
  min-height: 0;
}

/* 页面栈覆层：移动端全屏，桌面端居中卡片弹窗 */
.emk-stack-overlay {
  position: absolute;
  inset: 0;
  z-index: 900;
  background: var(--emk-surface, #ffffff);
  display: flex;
}
.emk-stack-inner {
  width: 100%;
  height: 100%;
}
.emk-stack-overlay.is-modal {
  background: rgba(16, 28, 25, 0.36);
  align-items: center;
  justify-content: center;
  padding: 24px;
}
.emk-stack-overlay.is-modal .emk-stack-inner {
  width: 440px;
  max-width: 100%;
  max-height: 82%;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 18px 42px rgba(16, 36, 32, 0.24);
  background: var(--emk-surface, #ffffff);
}
.emk-fallback-modal {
  padding: 28px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  text-align: center;
  font-size: 14px;
}
.emk-fallback-close {
  padding: 7px 18px;
  border: none;
  border-radius: 8px;
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  cursor: pointer;
}
</style>
