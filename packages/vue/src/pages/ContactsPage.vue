<template>
  <!-- 目的地页面：通讯录（搜索框 + 添加好友 + 新的朋友 / 群聊(N) / 好友(N) 按 A-Z / # 分组 + 右侧滑动字母索引栏） -->
  <div class="emk-page emk-contacts-page" data-emk-page="contacts">
    <!-- 顶部搜索与加好友操作栏 -->
    <header class="emk-page-header">
      <input
        v-model="searchQuery"
        type="text"
        class="emk-contact-search"
        placeholder="搜索联系人或群聊"
        aria-label="搜索联系人或群聊"
      />
      <button
        type="button"
        class="emk-add-btn"
        title="添加好友"
        data-emk-add-friend
        @click="onAddContact"
      >
        ＋
      </button>
    </header>

    <!-- 列表主容器：承载可滚动列表、右侧悬浮字母索引条及拖动居中气泡 -->
    <div class="emk-contacts-body">
      <!-- 通讯录纵向滚动区域 -->
      <div
        ref="scrollBodyRef"
        class="emk-scroll-body"
        :class="{ 'has-index-bar': showIndexBar }"
        @scroll="onBodyScroll"
      >
        <!-- 新的朋友入口 -->
        <button
          type="button"
          class="emk-group-toggle"
          :class="{ 'is-active': selectedKey === 'requests' }"
          data-emk-requests-entry
          @click="onOpenRequests"
        >
          <span class="emk-chevron">›</span>
          <span class="emk-section-label">新的朋友</span>
          <span v-if="pendingCount > 0" class="emk-badge">{{ pendingCount }}</span>
        </button>

        <!-- 群聊可折叠分组 -->
        <div class="emk-section-block">
          <button
            type="button"
            class="emk-group-toggle"
            data-emk-groups-toggle
            @click="groupsExpanded = !groupsExpanded"
          >
            <span class="emk-chevron" :class="{ 'is-open': groupsExpanded }">›</span>
            <span class="emk-section-label">群聊</span>
            <span class="emk-count">{{ filteredGroups.length }}</span>
          </button>

          <div v-if="groupsExpanded" class="emk-section-items">
            <div v-if="filteredGroups.length === 0" class="emk-empty-sub">暂无群聊</div>
            <button
              v-for="g in filteredGroups"
              :key="g.groupId"
              type="button"
              class="emk-contact-row"
              :class="{ 'is-active': selectedKey === `group:${g.groupId}` }"
              :data-contact-group-id="g.groupId"
              @click="onTapGroup(g.groupId)"
            >
              <EmAvatar
                :name="g.name || g.groupId"
                :id="g.groupId"
                :size="34"
                :radius="8"
                variant="group"
              />
              <span class="emk-name">{{ g.name || g.groupId }}</span>
            </button>
          </div>
        </div>

        <!-- 好友/联系人可折叠分组（默认展开，按 A-Z / # 中文拼音首字母分组） -->
        <div class="emk-section-block">
          <button
            type="button"
            class="emk-group-toggle"
            data-emk-friends-toggle
            @click="friendsExpanded = !friendsExpanded"
          >
            <span class="emk-chevron" :class="{ 'is-open': friendsExpanded }">›</span>
            <span class="emk-section-label">好友</span>
            <span class="emk-count">{{ filteredContacts.length }}</span>
          </button>

          <div v-if="friendsExpanded" class="emk-section-items">
            <div v-if="groupedContacts.length === 0" class="emk-empty-sub">暂无好友</div>
            <template v-for="bucket in groupedContacts" :key="bucket.letter">
              <!-- 浅灰底色字母分组横条（参考桌面端微信通讯录） -->
              <div
                :ref="(el) => setLetterHeaderRef(bucket.letter, el)"
                class="emk-letter-header"
                :data-emk-letter="bucket.letter"
              >
                {{ bucket.letter }}
              </div>
              <button
                v-for="user in bucket.items"
                :key="user.userId"
                type="button"
                class="emk-contact-row"
                :class="{ 'is-active': selectedKey === `user:${user.userId}` }"
                :data-contact-user-id="user.userId"
                @click="onTapContact(user.userId)"
              >
                <EmAvatar
                  :avatar-url="resolveUserAvatar(user)"
                  :name="resolveUserName(user)"
                  :id="user.userId"
                  :size="34"
                  :radius="8"
                />
                <span class="emk-name">{{ resolveUserName(user) }}</span>
              </button>
            </template>
          </div>
        </div>
      </div>

      <!-- 右侧悬浮极细竖排 A-Z # 字母索引条：支持点击与按住上下拖动快速定位 -->
      <nav
        v-if="showIndexBar"
        ref="indexBarRef"
        class="emk-index-bar"
        aria-label="通讯录字母索引"
        data-emk-index-bar
        @pointerdown="onIndexPointerDown"
        @pointermove="onIndexPointerMove"
        @pointerup="onIndexPointerUp"
        @pointercancel="onIndexPointerUp"
      >
        <span
          v-for="letter in indexLetters"
          :key="letter"
          class="emk-index-item"
          :class="{
            'is-active': activeLetter === letter,
            'has-items': availableLetters.has(letter),
          }"
          :data-index-letter="letter"
        >
          {{ letter }}
        </span>
      </nav>

      <!-- 按住或拖动右侧字母索引条时，在列表中央浮现的半透明圆形大号字母提示气泡 -->
      <div
        v-if="isDraggingIndex && activeLetter"
        class="emk-index-bubble"
        data-emk-index-bubble
        aria-live="polite"
      >
        {{ activeLetter }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 通讯录页：展示新的朋友、可折叠群聊分组、按中文拼音 A-Z / # 分组的好友列表及右侧滑动字母索引栏
import { computed, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import {
  CONTACT_INDEX_LETTERS,
  ContactRequestStatus,
  ConversationType,
  defaultKit,
  groupContactsByLetter,
  Intents,
  Ops,
  type Kit,
  type User,
} from '@emkit/core'
import { useContactRequests, useContacts, useGroups, useUsers } from '../composables'
import EmAvatar from '../components/EmAvatar.vue'

const props = withDefaults(
  defineProps<{
    kit?: Kit
    /** 桌面模式下由 KitHost 接管右侧详情展示，设为 true 时通过事件通知父级而非推入全屏栈 */
    desktop?: boolean
    /** 当前选中项标识（requests / user:<id> / group:<id>） */
    selectedKey?: string
  }>(),
  {
    kit: () => defaultKit,
    desktop: false,
    selectedKey: '',
  }
)

const emit = defineEmits<{
  (e: 'select-contact', userId: string): void
  (e: 'select-group', groupId: string): void
  (e: 'select-requests'): void
}>()

// 订阅联系人、全量用户资料、群聊与好友申请数据层状态
const contacts = useContacts(props.kit)
const users = useUsers(() => props.kit)
const groups = useGroups(props.kit)
const requests = useContactRequests(props.kit)

/** 解析联系人最新展示昵称：优先取数据层全量用户表，回退联系人条目与 userId */
function resolveUserName(user: User): string {
  return users.value.get(user.userId)?.nickname?.trim() || user.nickname?.trim() || user.userId
}

/** 解析联系人最新头像 URL：优先取数据层全量用户表，回退联系人条目 */
function resolveUserAvatar(user: User): string {
  const fromStore = users.value.get(user.userId)?.avatarUrl
  if (fromStore !== undefined) return fromStore.trim()
  return user.avatarUrl?.trim() || ''
}

// 联系人列表变化时，自动为缺失资料的好友批量拉取头像与昵称
watch(
  contacts,
  (list) => {
    const ids = list.map((u) => u.userId).filter(Boolean)
    if (ids.length > 0) {
      void props.kit.fetchUserProfiles(ids).catch(() => {})
    }
  },
  { immediate: true }
)

// 搜索关键字与分组折叠开关
const searchQuery = ref('')
const groupsExpanded = ref(false)
const friendsExpanded = ref(true)

// 滚动容器与右侧字母索引条 DOM 引用
const scrollBodyRef = ref<HTMLElement | null>(null)
const indexBarRef = ref<HTMLElement | null>(null)
// 记录每个字母分组头对应的 DOM 元素，用于点击/拖动索引时快速滚动定位
const letterHeaderRefs = new Map<string, HTMLElement>()

// 完整 A-Z # 索引字母序列
const indexLetters = CONTACT_INDEX_LETTERS
// 当前高亮激活的索引字母
const activeLetter = ref('')
// 标识用户是否正按住或拖动右侧字母索引条（控制中央提示气泡显隐）
const isDraggingIndex = ref(false)

// 待处理好友申请角标数量
const pendingCount = computed(
  () => requests.value.filter((r) => r.status === ContactRequestStatus.Pending).length
)

// 按搜索词过滤好友列表
const filteredContacts = computed(() => {
  const kw = searchQuery.value.trim().toLowerCase()
  if (!kw) return contacts.value
  return contacts.value.filter(
    (u) => u.userId.toLowerCase().includes(kw) || resolveUserName(u).toLowerCase().includes(kw)
  )
})

// 按搜索词过滤群聊列表
const filteredGroups = computed(() => {
  const kw = searchQuery.value.trim().toLowerCase()
  if (!kw) return groups.value
  return groups.value.filter(
    (g) => g.groupId.toLowerCase().includes(kw) || (g.name || '').toLowerCase().includes(kw)
  )
})

/** 按显示名中文拼音 / 英文首字母 A-Z / # 分组 */
const groupedContacts = computed(() =>
  groupContactsByLetter(filteredContacts.value, (u) => resolveUserName(u))
)

/** 当前存在联系人的有效字母集合（用于区分有数据字母与空字母样式） */
const availableLetters = computed(() => new Set(groupedContacts.value.map((bucket) => bucket.letter)))

/** 仅当好友分组展开且存在至少一位好友时展示右侧字母索引栏 */
const showIndexBar = computed(() => friendsExpanded.value && groupedContacts.value.length > 0)

// 当分组列表变化时，确保默认激活字母指向首个有效分组
watch(
  groupedContacts,
  (groupsList) => {
    if (groupsList.length === 0) {
      activeLetter.value = ''
      return
    }
    if (!activeLetter.value || !groupsList.some((b) => b.letter === activeLetter.value)) {
      activeLetter.value = groupsList[0].letter
    }
  },
  { immediate: true }
)

/** 维护各字母分组头 DOM 引用表 */
function setLetterHeaderRef(letter: string, el: Element | ComponentPublicInstance | null): void {
  if (el instanceof HTMLElement) {
    letterHeaderRefs.set(letter, el)
  } else {
    letterHeaderRefs.delete(letter)
  }
}

/** 滚动定位到指定字母分组头 */
function scrollToLetter(letter: string, smooth: boolean): void {
  const container = scrollBodyRef.value
  const headerEl = letterHeaderRefs.get(letter)
  // 目标字母暂无联系人时仅高亮字母与显示气泡，不强行滚动
  if (!container || !headerEl) return
  // 计算分组头相对于滚动容器顶部的偏移量
  const containerRect = container.getBoundingClientRect()
  const headerRect = headerEl.getBoundingClientRect()
  const targetTop = Math.max(0, container.scrollTop + (headerRect.top - containerRect.top) - 4)
  // 兼容支持 scrollTo 选项与不支持平滑滚动的环境
  if (typeof container.scrollTo === 'function') {
    container.scrollTo({ top: targetTop, behavior: smooth ? 'smooth' : 'auto' })
  } else {
    container.scrollTop = targetTop
  }
}

/** 根据指针事件坐标解析当前命中的索引字母 */
function resolveLetterFromPointer(e: PointerEvent): string | null {
  const bar = indexBarRef.value
  if (bar) {
    const rect = bar.getBoundingClientRect()
    // 正常浏览器布局下按垂直比例精确映射到 27 个字母项
    if (rect.height > 0) {
      const ratio = (e.clientY - rect.top) / rect.height
      const idx = Math.max(0, Math.min(indexLetters.length - 1, Math.floor(ratio * indexLetters.length)))
      return indexLetters[idx] ?? null
    }
  }
  // 兜底：在无真实几何布局的测试环境下读取事件目标上的 data-index-letter
  const targetEl = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-index-letter]') : null
  return targetEl?.dataset.indexLetter ?? null
}

/** 按下右侧字母索引条：捕获指针、高亮当前字母、弹出居中气泡并平滑滚动定位 */
function onIndexPointerDown(e: PointerEvent): void {
  // 阻止默认文本选中或移动端页面拖拽
  e.preventDefault()
  // 捕获指针确保手指/鼠标拖出索引条边界时仍可连续触发 pointermove
  if (typeof indexBarRef.value?.setPointerCapture === 'function') {
    try {
      indexBarRef.value.setPointerCapture(e.pointerId)
    } catch {
      // 忽略虚拟事件中无效 pointerId 引发的捕获异常
    }
  }
  isDraggingIndex.value = true
  const letter = resolveLetterFromPointer(e)
  if (!letter) return
  activeLetter.value = letter
  scrollToLetter(letter, true)
}

/** 按住并上下拖动索引条：实时切换高亮字母、更新中央气泡并紧跟滚动 */
function onIndexPointerMove(e: PointerEvent): void {
  if (!isDraggingIndex.value) return
  e.preventDefault()
  const letter = resolveLetterFromPointer(e)
  if (!letter || letter === activeLetter.value) return
  activeLetter.value = letter
  // 连续拖动时采用即时滚动，避免平滑动画叠加导致迟滞
  scrollToLetter(letter, false)
}

/** 松开或取消索引条指针交互：释放指针捕获并隐藏中央气泡 */
function onIndexPointerUp(e: PointerEvent): void {
  if (!isDraggingIndex.value) return
  if (typeof indexBarRef.value?.releasePointerCapture === 'function') {
    try {
      indexBarRef.value.releasePointerCapture(e.pointerId)
    } catch {
      // 忽略已自动释放时的异常
    }
  }
  isDraggingIndex.value = false
}

/** 列表手动滚动时，自动同步顶部可见分组对应的右侧字母高亮 */
function onBodyScroll(): void {
  // 正在拖动索引条时以索引条指向为准，避免滚动回弹覆盖选中态
  if (isDraggingIndex.value) return
  const container = scrollBodyRef.value
  if (!container || groupedContacts.value.length === 0) return
  const containerTop = container.getBoundingClientRect().top
  let current = groupedContacts.value[0].letter
  // 依次检查各分组头相对容器顶部的位置，取最后一个已越过顶部的分组
  for (const bucket of groupedContacts.value) {
    const el = letterHeaderRefs.get(bucket.letter)
    if (!el) continue
    if (el.getBoundingClientRect().top - containerTop <= 16) {
      current = bucket.letter
    } else {
      break
    }
  }
  activeLetter.value = current
}

// 挂载时自动加载好友与群聊列表
onMounted(() => {
  void props.kit.run(Ops.contactLoadList, undefined as unknown as void).catch(() => {})
  void props.kit.run(Ops.groupLoadJoined, {}).catch(() => {})
})

function onTapContact(userId: string): void {
  if (props.desktop) {
    emit('select-contact', userId)
    return
  }
  void props.kit.intents.emit(Intents.contactTap, { userId })
}

function onTapGroup(groupId: string): void {
  if (props.desktop) {
    emit('select-group', groupId)
    return
  }
  void props.kit.intents.emit(Intents.conversationTap, {
    conversationId: groupId,
    type: ConversationType.Group,
  })
}

function onOpenRequests(): void {
  if (props.desktop) {
    emit('select-requests')
    return
  }
  void props.kit.intents.emit(Intents.contactListRequestsTap, undefined as unknown as void)
}

function onAddContact(): void {
  void props.kit.intents.emit(Intents.contactsAddTap, undefined as unknown as void)
}
</script>

<style scoped>
.emk-contacts-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--emk-surface, #ffffff);
}
.emk-page-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-contact-search {
  flex: 1;
  height: 32px;
  padding: 0 10px;
  border: none;
  border-radius: 8px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-ink, #16201e);
  font-size: 12px;
  outline: none;
}
.emk-add-btn {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 8px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-brand, #0e8a78);
  font-size: 17px;
  cursor: pointer;
  flex-shrink: 0;
}
/* 列表与右侧悬浮索引栏的相对定位容器 */
.emk-contacts-body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.emk-scroll-body {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
}
/* 索引栏展示时为右侧预留细条空间，避免遮挡联系人名称 */
.emk-scroll-body.has-index-bar {
  padding-right: 22px;
}
.emk-group-toggle {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--emk-ink, #16201e);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
}
.emk-group-toggle:hover {
  background: var(--emk-soft, #edf3f1);
}
.emk-group-toggle.is-active {
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
}
.emk-chevron {
  display: inline-block;
  width: 14px;
  text-align: center;
  color: var(--emk-muted, #7e8c88);
  transition: transform 0.15s ease;
}
.emk-chevron.is-open {
  transform: rotate(90deg);
}
.emk-section-label {
  flex: 1;
}
.emk-count {
  font-size: 11px;
  color: var(--emk-muted, #7e8c88);
}
/* 微信通讯录风格浅灰底色字母分组横条 */
.emk-letter-header {
  margin: 4px 0 2px;
  padding: 3px 10px;
  border-radius: 4px;
  background: var(--emk-bg, #f2f5f4);
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  color: var(--emk-muted, #7e8c88);
  letter-spacing: 0.04em;
}
.emk-contact-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--emk-ink, #16201e);
  font-size: 13px;
  cursor: pointer;
  text-align: left;
}
.emk-contact-row:hover {
  background: var(--emk-soft, #edf3f1);
}
.emk-contact-row.is-active {
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
}
.emk-avatar,
.emk-avatar-img {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  flex-shrink: 0;
}
.emk-avatar {
  background: var(--emk-amber, #c97a16);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 13px;
}
.emk-avatar.is-group {
  background: var(--emk-brand, #0e8a78);
}
.emk-avatar-img {
  object-fit: cover;
}
.emk-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.emk-badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--emk-danger, #e5484d);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
}
.emk-empty-sub {
  padding: 10px 24px;
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
/* 右侧悬浮极细竖排 A-Z # 字母索引条 */
.emk-index-bar {
  position: absolute;
  top: 50%;
  right: 3px;
  transform: translateY(-50%);
  z-index: 6;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4px 1px;
  user-select: none;
  touch-action: none;
  cursor: pointer;
}
/* 索引条单个字母项 */
.emk-index-item {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 9px;
  font-weight: 600;
  line-height: 1;
  color: var(--emk-muted, #7e8c88);
  opacity: 0.55;
  transition: background-color 0.12s ease, color 0.12s ease, opacity 0.12s ease;
}
/* 存在对应联系人分组的字母稍微加深以提示可定位 */
.emk-index-item.has-items {
  opacity: 0.92;
}
/* 当前激活字母：翡翠绿 #0E8A78 圆点高亮 */
.emk-index-item.is-active {
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  opacity: 1;
}
/* 拖动/按住索引条时列表中央浮现的半透明圆形大号字母提示气泡 */
.emk-index-bubble {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 10;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: rgba(22, 32, 30, 0.72);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 0.02em;
  pointer-events: none;
  user-select: none;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.16);
}
</style>
