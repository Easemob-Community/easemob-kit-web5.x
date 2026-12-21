// @emkit/vue 统一导出入口：
// - 自动将 Vue 版内置插件 UI 注入 @emkit/core（通过 setBuiltinPluginsProvider）
// - 提供 registerVuePages(kit) 注册一期全部目的地与步骤页面
// - 导出全部组件、composables、主题工具、导航适配层以及 @emkit/core 核心 API

import {
  createBuiltinPlugins,
  defaultKit,
  PageIds,
  setBuiltinPluginsProvider,
  type BuiltinUiBindings,
  type Kit,
} from '@emkit/core'

import { pickBrowserFile, pickBrowserImages, pickBrowserVideo } from './browser-media'
import TextBubble from './renderers/TextBubble.vue'
import MediaBubble from './renderers/MediaBubble.vue'
import LocationBubble from './renderers/LocationBubble.vue'
import UserCardBubble from './renderers/UserCardBubble.vue'
import CombineBubble from './renderers/CombineBubble.vue'

import ActionSheet from './components/ActionSheet.vue'
import EmAvatar from './components/EmAvatar.vue'
import PlusPanel from './components/PlusPanel.vue'
import MessageBubble from './components/MessageBubble.vue'
import KitHost from './components/KitHost.vue'
import SlotOutlet from './components/SlotOutlet.vue'

import QuoteComposerBar from './plugins/builtin-ui/QuoteComposerBar.vue'
import QuoteBubbleBlock from './plugins/builtin-ui/QuoteBubbleBlock.vue'
import EditComposerBar from './plugins/builtin-ui/EditComposerBar.vue'
import EditedBadge from './plugins/builtin-ui/EditedBadge.vue'
import PinnedBanner from './plugins/builtin-ui/PinnedBanner.vue'

import ConversationListPage from './pages/ConversationListPage.vue'
import ChatPage from './pages/ChatPage.vue'
import NewChatPage from './pages/NewChatPage.vue'
import ContactsPage from './pages/ContactsPage.vue'
import ContactRequestsPage from './pages/ContactRequestsPage.vue'
import UserProfilePage from './pages/UserProfilePage.vue'
import GroupListPage from './pages/GroupListPage.vue'
import GroupDetailPage from './pages/GroupDetailPage.vue'
import GroupMembersPage from './pages/GroupMembersPage.vue'
import MemberSelectPage from './pages/MemberSelectPage.vue'
import ContactPickPage from './pages/ContactPickPage.vue'
import RequestComposePage from './pages/RequestComposePage.vue'
import GroupInfoFormPage from './pages/GroupInfoFormPage.vue'
import ConfirmDialogPage from './pages/ConfirmDialogPage.vue'
import ExampleLocationPage from './pages/ExampleLocationPage.vue'
import VoiceRecorderPage from './pages/VoiceRecorderPage.vue'
import CombineDetailPage from './pages/CombineDetailPage.vue'
import PinnedMessagesPage from './pages/PinnedMessagesPage.vue'
import ForwardTargetPage from './pages/ForwardTargetPage.vue'
import ReportMessagePage from './pages/ReportMessagePage.vue'

/** 构造 Vue 版本的内置插件 UI 绑定（真实 Vue 组件替换无头占位） */
export function createVueBuiltinUi(): BuiltinUiBindings {
  return {
    locationPage: ExampleLocationPage,
    locationRenderer: LocationBubble,
    memberSelectPage: MemberSelectPage,
    contactPickPage: ContactPickPage,
    confirmDialogPage: ConfirmDialogPage,
    voiceRecorderPage: VoiceRecorderPage,
    userCardRenderer: UserCardBubble,
    fileRenderer: MediaBubble,
    imageRenderer: MediaBubble,
    videoRenderer: MediaBubble,
    voiceRenderer: MediaBubble,
    textRenderer: TextBubble,
    // 二期 5 个内置插件的页面、渲染器与插槽绑定
    combineRenderer: CombineBubble,
    combineDetailPage: CombineDetailPage,
    pinnedMessagesPage: PinnedMessagesPage,
    forwardTargetPage: ForwardTargetPage,
    reportMessagePage: ReportMessagePage,
    quoteComposerSlot: (ctx) => ({
      component: QuoteComposerBar,
      props: ctx.props,
    }),
    quoteBubbleTopSlot: () => QuoteBubbleBlock,
    editComposerSlot: () => EditComposerBar,
    editBadgeSlot: () => EditedBadge,
    pinBannerSlot: () => PinnedBanner,
    pickImage: pickBrowserImages,
    pickVideo: pickBrowserVideo,
    pickFile: pickBrowserFile,
  }
}

/** 激活 @emkit/vue 的内置插件提供器，使后续 kit.setup 自动注册 Vue 组件 */
export function enableVueBuiltinPlugins(): void {
  setBuiltinPluginsProvider(() => createBuiltinPlugins(createVueBuiltinUi()))
}

/** 将一期全部目的地页面与步骤页面注册到指定 kit 实例 */
export function registerVuePages(kit: Kit = defaultKit): void {
  kit.pages.register(PageIds.conversationList, ConversationListPage)
  kit.pages.register(PageIds.chat, ChatPage)
  kit.pages.register(PageIds.newChat, NewChatPage)
  kit.pages.register(PageIds.contactList, ContactsPage)
  kit.pages.register(PageIds.contactRequestList, ContactRequestsPage)
  kit.pages.register(PageIds.userProfile, UserProfilePage)
  kit.pages.register(PageIds.groupList, GroupListPage)
  kit.pages.register(PageIds.groupDetail, GroupDetailPage)
  kit.pages.register(PageIds.groupMemberList, GroupMembersPage)
  kit.pages.register(PageIds.requestCompose, RequestComposePage)
  kit.pages.register(PageIds.groupInfoForm, GroupInfoFormPage)
}

// 模块加载时自动启用 Vue 内置插件绑定
enableVueBuiltinPlugins()

export {
  ActionSheet,
  EmAvatar,
  PlusPanel,
  MessageBubble,
  KitHost,
  SlotOutlet,
  TextBubble,
  MediaBubble,
  LocationBubble,
  UserCardBubble,
  CombineBubble,
  QuoteComposerBar,
  QuoteBubbleBlock,
  EditComposerBar,
  EditedBadge,
  PinnedBanner,
  ConversationListPage,
  ChatPage,
  NewChatPage,
  ContactsPage,
  ContactRequestsPage,
  UserProfilePage,
  GroupListPage,
  GroupDetailPage,
  GroupMembersPage,
  MemberSelectPage,
  ContactPickPage,
  RequestComposePage,
  GroupInfoFormPage,
  ConfirmDialogPage,
  ExampleLocationPage,
  VoiceRecorderPage,
  CombineDetailPage,
  PinnedMessagesPage,
  ForwardTargetPage,
  ReportMessagePage,
}

export {
  createVueNavAdapter,
  type VueNavAdapter,
  type VueNavState,
  type VueRouterLike,
  type PageFrame,
  type ActiveActionSheet,
} from './nav-adapter'

export {
  useConversations,
  useMessages,
  useMessageUploadProgress,
  useUser,
  useUsers,
  useGroup,
  useGroupMembers,
  useContacts,
  useContactRequests,
  useGroups,
  usePinnedMessages,
  useThreads,
  useViewportMode,
} from './composables'

export { LIGHT_THEME_TOKENS, DARK_THEME_TOKENS, buildThemeStyle } from './theme'

export {
  MESSAGE_TIME_GROUP_THRESHOLD_MS,
  shouldShowTimeDivider,
  formatMessageTimeGroup,
  formatVideoDuration,
  formatVoiceDuration,
  calcVoiceWidthPx,
  formatFileSize,
  getFileBadgeInfo,
  type FileBadgeInfo,
} from './utils/message-format'

// 重新导出 @emkit/core 的全部公开能力，宿主只需引入 @emkit/vue 单包
export * from '@emkit/core'
