// @emkit/vue 响应式数据订阅 Composables：将 @emkit/core 的订阅回调桥接为 Vue 3 Ref。
// 同时提供自适应视口模式检测（移动端 H5 单栏 / 桌面端三栏）。

import { ref, watch, onMounted, onUnmounted, type Ref, type MaybeRefOrGetter, toValue } from 'vue'
import {
  defaultKit,
  type Kit,
  type Conversation,
  type ConversationType,
  type Message,
  type User,
  type Group,
  type GroupMember,
  type ContactRequest,
  type PinnedMessageInfo,
  type ChatThreadInfo,
} from '@emkit/core'

/** 订阅会话列表，返回按置顶与时间排序后的响应式数组 */
export function useConversations(kit: Kit = defaultKit): Ref<readonly Conversation[]> {
  const list = ref<readonly Conversation[]>(kit.getConversationsSnapshot())
  let unsubscribe: (() => void) | null = null

  const start = () => {
    unsubscribe = kit.subscribeConversations((items) => {
      list.value = items
    })
  }
  start()
  onUnmounted(() => {
    unsubscribe?.()
  })

  return list
}

/** 订阅单个会话的消息窗口，支持响应式切换 conversationId / type */
export function useMessages(
  type: MaybeRefOrGetter<ConversationType>,
  conversationId: MaybeRefOrGetter<string>,
  kit: Kit = defaultKit
): Ref<readonly Message[]> {
  const list = ref<readonly Message[]>([])
  let unsubscribe: (() => void) | null = null

  const resubscribe = () => {
    unsubscribe?.()
    unsubscribe = null
    const t = toValue(type)
    const id = toValue(conversationId)
    if (!id) {
      list.value = []
      return
    }
    unsubscribe = kit.subscribeMessages(t, id, (items) => {
      list.value = items
    })
  }

  watch([() => toValue(type), () => toValue(conversationId)], resubscribe, { immediate: true })
  onUnmounted(() => {
    unsubscribe?.()
  })

  return list
}

/** 订阅单条附件消息（图片、视频、文件、语音）的发送上传实时进度（0~100，非上传态为 undefined） */
export function useMessageUploadProgress(
  messageId: MaybeRefOrGetter<string>,
  kit: MaybeRefOrGetter<Kit> = defaultKit
): Ref<number | undefined> {
  // 保存当前消息最新的上传百分比
  const progress = ref<number | undefined>(undefined)
  let unsubscribe: (() => void) | null = null

  // 当消息 ID 或 kit 实例变化时重新订阅上传进度
  const resubscribe = () => {
    unsubscribe?.()
    unsubscribe = null
    const id = toValue(messageId)
    const activeKit = toValue(kit)
    if (!id || !activeKit?.subscribeMessageUploadProgress) {
      progress.value = undefined
      return
    }
    unsubscribe = activeKit.subscribeMessageUploadProgress(id, (pct) => {
      progress.value = pct
    })
  }

  watch([() => toValue(messageId), () => toValue(kit)], resubscribe, { immediate: true })
  onUnmounted(() => {
    unsubscribe?.()
  })

  return progress
}

/** 订阅单个用户资料 */
export function useUser(
  userId: MaybeRefOrGetter<string>,
  kit: MaybeRefOrGetter<Kit> = defaultKit
): Ref<User | undefined> {
  const user = ref<User | undefined>(undefined)
  let unsubscribe: (() => void) | null = null

  const resubscribe = () => {
    unsubscribe?.()
    unsubscribe = null
    const id = toValue(userId)
    const activeKit = toValue(kit)
    if (!id || !activeKit?.subscribeUser) {
      user.value = undefined
      return
    }
    unsubscribe = activeKit.subscribeUser(id, (u) => {
      user.value = u
    })
  }

  watch([() => toValue(userId), () => toValue(kit)], resubscribe, { immediate: true })
  onUnmounted(() => {
    unsubscribe?.()
  })

  return user
}

/** 订阅全量已缓存用户资料表（用于聊天页、会话列表、通讯录实时响应头像与昵称变化） */
export function useUsers(
  kit: MaybeRefOrGetter<Kit> = defaultKit
): Ref<ReadonlyMap<string, User>> {
  const users = ref<ReadonlyMap<string, User>>(new Map())
  let unsubscribe: (() => void) | null = null

  const resubscribe = () => {
    unsubscribe?.()
    unsubscribe = null
    const activeKit = toValue(kit)
    if (!activeKit?.subscribeUsers) {
      users.value = new Map()
      return
    }
    unsubscribe = activeKit.subscribeUsers((map) => {
      users.value = map
    })
  }

  watch(() => toValue(kit), resubscribe, { immediate: true })
  onUnmounted(() => {
    unsubscribe?.()
  })

  return users
}

/** 订阅单个群组详情 */
export function useGroup(
  groupId: MaybeRefOrGetter<string>,
  kit: Kit = defaultKit
): Ref<Group | undefined> {
  const group = ref<Group | undefined>(undefined)
  let unsubscribe: (() => void) | null = null

  const resubscribe = () => {
    unsubscribe?.()
    unsubscribe = null
    const id = toValue(groupId)
    if (!id) {
      group.value = undefined
      return
    }
    unsubscribe = kit.subscribeGroup(id, (g) => {
      group.value = g
    })
  }

  watch(() => toValue(groupId), resubscribe, { immediate: true })
  onUnmounted(() => {
    unsubscribe?.()
  })

  return group
}

/** 订阅指定群组的成员列表 */
export function useGroupMembers(
  groupId: MaybeRefOrGetter<string>,
  kit: Kit = defaultKit
): Ref<readonly GroupMember[]> {
  const members = ref<readonly GroupMember[]>([])
  let unsubscribe: (() => void) | null = null

  const resubscribe = () => {
    unsubscribe?.()
    unsubscribe = null
    const id = toValue(groupId)
    if (!id) {
      members.value = []
      return
    }
    unsubscribe = kit.subscribeGroupMembers(id, (items) => {
      members.value = items
    })
  }

  watch(() => toValue(groupId), resubscribe, { immediate: true })
  onUnmounted(() => {
    unsubscribe?.()
  })

  return members
}

/** 订阅好友列表 */
export function useContacts(kit: Kit = defaultKit): Ref<readonly User[]> {
  const contacts = ref<readonly User[]>(kit.getContactsSnapshot())
  const unsubscribe = kit.subscribeContacts((items) => {
    contacts.value = items
  })
  onUnmounted(() => {
    unsubscribe()
  })
  return contacts
}

/** 订阅好友申请列表 */
export function useContactRequests(kit: Kit = defaultKit): Ref<readonly ContactRequest[]> {
  const requests = ref<readonly ContactRequest[]>(kit.getContactRequestsSnapshot())
  const unsubscribe = kit.subscribeContactRequests((items) => {
    requests.value = items
  })
  onUnmounted(() => {
    unsubscribe()
  })
  return requests
}

/** 订阅已加入群列表 */
export function useGroups(kit: Kit = defaultKit): Ref<readonly Group[]> {
  const groups = ref<readonly Group[]>(kit.getGroupsSnapshot())
  const unsubscribe = kit.subscribeGroups((items) => {
    groups.value = items
  })
  onUnmounted(() => {
    unsubscribe()
  })
  return groups
}

/** 订阅指定会话的置顶消息列表，支持响应式切换 conversationId */
export function usePinnedMessages(
  conversationId: MaybeRefOrGetter<string>,
  kit: MaybeRefOrGetter<Kit> = defaultKit
): Ref<readonly PinnedMessageInfo[]> {
  const list = ref<readonly PinnedMessageInfo[]>([])
  let unsubscribe: (() => void) | null = null

  const resubscribe = () => {
    unsubscribe?.()
    unsubscribe = null
    const id = toValue(conversationId)
    const activeKit = toValue(kit)
    if (!id || !activeKit?.subscribePinnedMessages) {
      list.value = []
      return
    }
    unsubscribe = activeKit.subscribePinnedMessages(id, (items) => {
      list.value = items
    })
  }

  watch([() => toValue(conversationId), () => toValue(kit)], resubscribe, { immediate: true })
  onUnmounted(() => {
    unsubscribe?.()
  })

  return list
}

/** 订阅指定群组的话题列表，支持响应式切换 groupId */
export function useThreads(
  groupId: MaybeRefOrGetter<string>,
  kit: MaybeRefOrGetter<Kit> = defaultKit
): Ref<readonly ChatThreadInfo[]> {
  const list = ref<readonly ChatThreadInfo[]>([])
  let unsubscribe: (() => void) | null = null

  const resubscribe = () => {
    unsubscribe?.()
    unsubscribe = null
    const id = toValue(groupId)
    const activeKit = toValue(kit)
    if (!id || !activeKit?.subscribeThreads) {
      list.value = []
      return
    }
    unsubscribe = activeKit.subscribeThreads(id, (items) => {
      list.value = items
    })
  }

  watch([() => toValue(groupId), () => toValue(kit)], resubscribe, { immediate: true })
  onUnmounted(() => {
    unsubscribe?.()
  })

  return list
}

/**
 * 响应式布局断点检测：
 * - 窗口宽度 >= breakpoint（默认 900px）返回 'desktop'（桌面端三栏）
 * - 否则返回 'mobile'（移动端 H5 单栏）
 */
export function useViewportMode(breakpoint = 900): Ref<'mobile' | 'desktop'> {
  const compute = (): 'mobile' | 'desktop' => {
    if (typeof window === 'undefined') return 'desktop'
    return window.innerWidth >= breakpoint ? 'desktop' : 'mobile'
  }
  const mode = ref<'mobile' | 'desktop'>(compute())

  const onResize = () => {
    mode.value = compute()
  }

  onMounted(() => {
    window.addEventListener('resize', onResize)
    onResize()
  })
  onUnmounted(() => {
    window.removeEventListener('resize', onResize)
  })

  return mode
}
