<template>
  <div
    class="emk-host"
    :class="`emk-host--${resolvedLayout}`"
    :data-emk-layout="resolvedLayout"
    :style="themeStyle"
  >
    <!-- KitHost：emkit Vue 根容器，支持自适应双布局（移动端 H5 单栏 / 桌面端三栏）与流程页面栈托管 -->
    <!-- 桌面端三栏布局：会话/通讯录栏 + 聊天区 + 资料侧栏 -->
    <template v-if="resolvedLayout === 'desktop'">
      <aside class="emk-col-left">
        <div class="emk-tab-bar">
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
        </div>

        <ConversationListPage
          v-if="activeTab === 'conversations'"
          :kit="kit"
          :active-key="activeConv ? `${activeConv.type}:${activeConv.conversationId}` : ''"
          :auto-load="autoLoad"
          @select="onDesktopSelectConversation"
        />
        <ContactsPage v-else :kit="kit" />
      </aside>

      <main class="emk-col-center">
        <ChatPage
          v-if="activeConv"
          :kit="kit"
          :conversation-id="activeConv.conversationId"
          :type="activeConv.type"
          :title="activeConv.name || activeConv.conversationId"
        />
        <div v-else class="emk-center-empty">选择一个会话开始聊天</div>
      </main>

      <aside v-if="activeConv" class="emk-col-right" data-emk-sidebar>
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
      </aside>
    </template>

    <!-- 移动端 H5 单栏布局：主列表 + 底部 Tab -->
    <template v-else>
      <div class="emk-mobile-main">
        <ConversationListPage
          v-if="activeTab === 'conversations'"
          :kit="kit"
          :auto-load="autoLoad"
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

    <!-- 导航栈顶层页面（步骤页面或推入的目的地页面） -->
    <div v-if="topFrame" class="emk-stack-overlay" :data-emk-frame-type="topFrame.descriptor.type">
      <component
        :is="resolveFrameComponent(topFrame.descriptor.type)"
        v-bind="topFrame.descriptor.props"
        :kit="kit"
        :show-back="true"
        @complete="topFrame.complete"
        @back="topFrame.back"
      />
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
// KitHost：挂载导航适配层、响应式布局与页面栈渲染
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  ConversationType,
  defaultKit,
  type Conversation,
  type Kit,
} from '@emkit/core'
import { buildThemeStyle } from '../theme'
import { useViewportMode } from '../composables'
import { createVueNavAdapter, type VueNavAdapter } from '../nav-adapter'
import ActionSheet from './ActionSheet.vue'
import ConversationListPage from '../pages/ConversationListPage.vue'
import ChatPage from '../pages/ChatPage.vue'
import ContactsPage from '../pages/ContactsPage.vue'
import UserProfilePage from '../pages/UserProfilePage.vue'
import GroupDetailPage from '../pages/GroupDetailPage.vue'

const props = withDefaults(
  defineProps<{
    kit?: Kit
    adapter?: VueNavAdapter
    layout?: 'auto' | 'mobile' | 'desktop'
    themeMode?: 'light' | 'dark'
    autoLoad?: boolean
  }>(),
  {
    kit: () => defaultKit,
    adapter: undefined,
    layout: 'auto',
    themeMode: 'light',
    autoLoad: true,
  }
)

const navAdapter = props.adapter ?? createVueNavAdapter()
const viewportMode = useViewportMode()
const activeTab = ref<'conversations' | 'contacts'>('conversations')
const activeConv = ref<Conversation | null>(null)

const resolvedLayout = computed<'mobile' | 'desktop'>(() =>
  props.layout === 'auto' ? viewportMode.value : props.layout
)

const themeStyle = computed(() => buildThemeStyle(props.themeMode, props.kit.theme.get()))

const topFrame = computed(() => {
  const frames = navAdapter.state.frames
  return frames.length > 0 ? frames[frames.length - 1] : null
})

function resolveFrameComponent(pageType: string): unknown {
  return props.kit.pages.resolve(pageType) ?? 'div'
}

function onDesktopSelectConversation(conv: Conversation): void {
  activeConv.value = conv
}

function onMobileSelectConversation(conv: Conversation): void {
  activeConv.value = conv
}

onMounted(() => {
  props.kit.setAdapter(navAdapter)
  navAdapter.installPopstate()
})

onUnmounted(() => {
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
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
  overflow: hidden;
}
.emk-host--desktop {
  flex-direction: row;
}
.emk-host--mobile {
  flex-direction: column;
}
.emk-col-left {
  width: 300px;
  border-right: 1px solid var(--emk-line, #e4e9e7);
  display: flex;
  flex-direction: column;
  background: var(--emk-surface, #ffffff);
}
.emk-col-center {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.emk-col-right {
  width: 280px;
  border-left: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-surface, #ffffff);
}
.emk-center-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--emk-muted, #7e8c88);
  font-size: 14px;
}
.emk-tab-bar,
.emk-mobile-tabs {
  display: flex;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-surface, #ffffff);
}
.emk-mobile-tabs {
  border-bottom: none;
  border-top: 1px solid var(--emk-line, #e4e9e7);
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
.emk-stack-overlay {
  position: absolute;
  inset: 0;
  z-index: 900;
  background: var(--emk-surface, #ffffff);
}
</style>
