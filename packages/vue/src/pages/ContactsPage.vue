<template>
  <!-- 目的地页面：通讯录（对齐参考图 2：搜索框 + 添加好友 + 新的朋友 / 群聊(N) / 好友(N) 按首字母分组） -->
  <div class="emk-page emk-contacts-page" data-emk-page="contacts">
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

    <div class="emk-scroll-body">
      <!-- 新的朋友 -->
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
            <span class="emk-avatar is-group">{{ (g.name || g.groupId).slice(0, 1).toUpperCase() }}</span>
            <span class="emk-name">{{ g.name || g.groupId }}</span>
          </button>
        </div>
      </div>

      <!-- 好友/联系人可折叠分组（默认展开，按首字母分组） -->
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
            <div class="emk-letter-header">{{ bucket.letter }}</div>
            <button
              v-for="user in bucket.items"
              :key="user.userId"
              type="button"
              class="emk-contact-row"
              :class="{ 'is-active': selectedKey === `user:${user.userId}` }"
              :data-contact-user-id="user.userId"
              @click="onTapContact(user.userId)"
            >
              <img
                v-if="user.avatarUrl"
                class="emk-avatar-img"
                :src="user.avatarUrl"
                :alt="user.nickname || user.userId"
              />
              <span v-else class="emk-avatar">{{ (user.nickname || user.userId).slice(0, 1).toUpperCase() }}</span>
              <span class="emk-name">{{ user.nickname || user.userId }}</span>
            </button>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 通讯录页：展示新的朋友、可折叠群聊分组与按首字母分组的好友列表
import { computed, onMounted, ref } from 'vue'
import {
  ContactRequestStatus,
  ConversationType,
  defaultKit,
  Intents,
  Ops,
  type Kit,
  type User,
} from '@emkit/core'
import { useContactRequests, useContacts, useGroups } from '../composables'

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

const contacts = useContacts(props.kit)
const groups = useGroups(props.kit)
const requests = useContactRequests(props.kit)

const searchQuery = ref('')
const groupsExpanded = ref(false)
const friendsExpanded = ref(true)

const pendingCount = computed(
  () => requests.value.filter((r) => r.status === ContactRequestStatus.Pending).length
)

const filteredContacts = computed(() => {
  const kw = searchQuery.value.trim().toLowerCase()
  if (!kw) return contacts.value
  return contacts.value.filter(
    (u) => u.userId.toLowerCase().includes(kw) || (u.nickname || '').toLowerCase().includes(kw)
  )
})

const filteredGroups = computed(() => {
  const kw = searchQuery.value.trim().toLowerCase()
  if (!kw) return groups.value
  return groups.value.filter(
    (g) => g.groupId.toLowerCase().includes(kw) || (g.name || '').toLowerCase().includes(kw)
  )
})

/** 按显示名首字母 A-Z / # 分组 */
const groupedContacts = computed(() => {
  const map = new Map<string, User[]>()
  const sorted = [...filteredContacts.value].sort((a, b) =>
    (a.nickname || a.userId).localeCompare(b.nickname || b.userId)
  )
  for (const u of sorted) {
    const first = (u.nickname || u.userId).trim().slice(0, 1).toUpperCase()
    const letter = /^[A-Z]$/.test(first) ? first : '#'
    const list = map.get(letter) ?? []
    list.push(u)
    map.set(letter, list)
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => (a === '#' ? 1 : b === '#' ? -1 : a.localeCompare(b)))
    .map(([letter, items]) => ({ letter, items }))
})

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
.emk-scroll-body {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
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
.emk-letter-header {
  padding: 6px 10px 2px;
  font-size: 11px;
  font-weight: 600;
  color: var(--emk-muted, #7e8c88);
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
</style>
