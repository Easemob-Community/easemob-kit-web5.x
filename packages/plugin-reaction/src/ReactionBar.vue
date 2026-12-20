<template>
  <!-- 表情回应插槽容器：挂载在气泡下方，展示回应胶囊条、快捷表情选择器与回应成员详情弹窗 -->
  <div
    v-if="hasReactions || pickerOpen"
    class="emk-reaction-root"
    data-emk-reaction-root
    @click.stop
  >
    <!-- 已有表情回应胶囊条 -->
    <div v-if="hasReactions" class="emk-reaction-bar" data-emk-reaction-bar>
      <button
        v-for="item in reactions"
        :key="item.reaction"
        type="button"
        class="emk-reaction-pill"
        :class="{ 'is-self': item.isAddedBySelf }"
        :data-emk-reaction-pill="item.reaction"
        :data-emk-reaction-self="item.isAddedBySelf ? 'true' : 'false'"
        :title="item.isAddedBySelf ? '点击取消回应' : '点击添加回应'"
        @click="toggleReaction(item.reaction)"
      >
        <span class="emk-reaction-emoji">{{ item.reaction }}</span>
        <span class="emk-reaction-count">{{ item.count }}</span>
      </button>

      <!-- 快捷添加表情按钮 -->
      <button
        type="button"
        class="emk-reaction-add-btn"
        data-emk-reaction-add-trigger
        title="添加表情回应"
        @click="pickerOpen = !pickerOpen"
      >
        +
      </button>

      <!-- 查看回应成员详情按钮 -->
      <button
        type="button"
        class="emk-reaction-detail-btn"
        data-emk-reaction-detail-trigger
        title="查看回应成员"
        @click="openDetailModal(reactions[0]?.reaction)"
      >
        详情
      </button>
    </div>

    <!-- 快捷表情选择浮层 -->
    <div v-if="pickerOpen" class="emk-reaction-picker" data-emk-reaction-picker>
      <button
        v-for="emoji in quickEmojis"
        :key="emoji"
        type="button"
        class="emk-reaction-picker-item"
        :class="{ 'is-selected': isSelfReacted(emoji) }"
        :data-emk-reaction-emoji="emoji"
        @click="onPickEmoji(emoji)"
      >
        {{ emoji }}
      </button>
      <button
        type="button"
        class="emk-reaction-picker-close"
        aria-label="关闭表情选择"
        @click="pickerOpen = false"
      >
        ×
      </button>
    </div>

    <!-- 回应成员详情弹窗 -->
    <div
      v-if="detailOpen"
      class="emk-reaction-modal-mask"
      data-emk-reaction-detail-modal
      @click.self="detailOpen = false"
    >
      <div class="emk-reaction-modal">
        <header class="emk-reaction-modal-head">
          <span class="emk-reaction-modal-title">表情回应详情</span>
          <button
            type="button"
            class="emk-reaction-modal-close"
            data-emk-reaction-detail-close
            @click="detailOpen = false"
          >
            ×
          </button>
        </header>

        <!-- 按表情切换的标签栏 -->
        <div class="emk-reaction-modal-tabs">
          <button
            v-for="item in reactions"
            :key="item.reaction"
            type="button"
            class="emk-reaction-modal-tab"
            :class="{ 'is-active': activeDetailReaction === item.reaction }"
            :data-emk-reaction-tab="item.reaction"
            @click="selectDetailReaction(item.reaction)"
          >
            {{ item.reaction }} {{ item.count }}
          </button>
        </div>

        <!-- 成员列表区域 -->
        <div class="emk-reaction-modal-body">
          <div v-if="detailLoading" class="emk-reaction-modal-tip">加载回应成员中...</div>
          <div v-else-if="detailUserIds.length === 0" class="emk-reaction-modal-tip">暂无回应成员</div>
          <ul v-else class="emk-reaction-user-list">
            <li
              v-for="uid in detailUserIds"
              :key="uid"
              class="emk-reaction-user-item"
              :data-emk-reaction-user="uid"
            >
              <span class="emk-reaction-user-avatar">{{ uid.slice(0, 1).toUpperCase() }}</span>
              <span class="emk-reaction-user-name">{{ uid }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 表情回应条组件：展示消息的表情回应胶囊、快捷表情选择器及回应成员详情弹窗。
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  defaultKit,
  EventNames,
  Ops,
  type Kit,
  type Message,
  type ReactionItem,
} from '@emkit/vue'

/** 插件内约定的打开表情选择器事件动作名 */
const OPEN_PICKER_ACTION = 'reaction.openPicker'

const props = withDefaults(
  defineProps<{
    /** 当前消息实体 */
    message: Message
    /** 当前 Kit 实例 */
    kit?: Kit
    /** 快捷表情候选列表 */
    quickEmojis?: readonly string[]
  }>(),
  {
    kit: () => defaultKit,
    quickEmojis: () => ['👍', '❤️', '😂', '😮', '😢', '🙏'],
  }
)

// 快捷表情选择浮层显隐状态
const pickerOpen = ref(false)
// 回应成员详情弹窗显隐状态
const detailOpen = ref(false)
// 当前详情弹窗选中的表情
const activeDetailReaction = ref('')
// 当前详情弹窗加载中的标志
const detailLoading = ref(false)
// 当前表情对应的回应成员 ID 列表
const detailUserIds = ref<string[]>([])

// 取消事件监听的函数句柄
let offCustomEvent: (() => void) | null = null

/** 当前消息上的表情回应汇总列表 */
const reactions = computed<readonly ReactionItem[]>(() => props.message.reactions ?? [])

/** 当前消息是否存在任意表情回应 */
const hasReactions = computed(() => reactions.value.length > 0)

/** 判断当前登录用户是否已对指定表情做出回应 */
function isSelfReacted(emoji: string): boolean {
  return reactions.value.some((r) => r.reaction === emoji && r.isAddedBySelf)
}

/** 切换添加或取消某个表情回应 */
async function toggleReaction(emoji: string): Promise<void> {
  // 依据当前己方状态决定调用添加或移除操作，失败时通过 feedback 事件通知宿主
  try {
    if (isSelfReacted(emoji)) {
      await props.kit.run(Ops.messageReactionRemove, {
        messageId: props.message.messageId,
        reaction: emoji,
      })
    } else {
      await props.kit.run(Ops.messageReactionAdd, {
        messageId: props.message.messageId,
        reaction: emoji,
      })
    }
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err ?? '')
    props.kit.events.emit(EventNames.feedback, {
      kind: 'error',
      messageKey: 'reaction.toggleFailed',
      message: raw ? `表情回应操作失败：${raw}` : '表情回应操作失败，请稍后重试',
    })
  }
}

/** 点击快捷表情浮层中的某一项：执行切换并关闭浮层 */
async function onPickEmoji(emoji: string): Promise<void> {
  pickerOpen.value = false
  await toggleReaction(emoji)
}

/** 拉取指定表情的回应成员详情列表 */
async function loadReactionDetail(emoji: string): Promise<void> {
  if (!emoji) {
    detailUserIds.value = []
    return
  }
  activeDetailReaction.value = emoji
  detailLoading.value = true
  try {
    const res = await props.kit.run(Ops.messageReactionDetail, {
      messageId: props.message.messageId,
      reaction: emoji,
      limit: 20,
    })
    detailUserIds.value = res.userIds
  } catch {
    // 拉取失败时回退使用本地快照中的 userList
    const local = reactions.value.find((r) => r.reaction === emoji)
    detailUserIds.value = local ? [...local.userList] : []
  } finally {
    detailLoading.value = false
  }
}

/** 打开回应成员详情弹窗并加载默认选中表情 */
function openDetailModal(emoji?: string): void {
  const target = emoji || reactions.value[0]?.reaction || ''
  if (!target) return
  detailOpen.value = true
  void loadReactionDetail(target)
}

/** 切换详情弹窗中查看的表情标签 */
function selectDetailReaction(emoji: string): void {
  void loadReactionDetail(emoji)
}

onMounted(() => {
  // 监听来自消息长按菜单「表情回应」触发的打开选择器事件
  offCustomEvent = props.kit.events.on(EventNames.featureCustom, (payload) => {
    const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>
    if (p.actionId !== OPEN_PICKER_ACTION) return
    if (String(p.messageId ?? '') === props.message.messageId) {
      pickerOpen.value = true
    } else {
      // 其他消息打开选择器时自动关闭当前消息的选择器，避免页面同时出现多个浮层
      pickerOpen.value = false
    }
  })
})

onUnmounted(() => {
  offCustomEvent?.()
  offCustomEvent = null
})
</script>

<style scoped>
.emk-reaction-root {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 2px;
}
.emk-reaction-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.emk-reaction-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--emk-line, #dbe5e2);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
  transition: all 0.15s ease;
}
.emk-reaction-pill:hover {
  border-color: var(--emk-brand, #0e8a78);
}
/* 己方已添加回应的翡翠绿高亮态 */
.emk-reaction-pill.is-self {
  border-color: var(--emk-brand, #0e8a78);
  background: var(--emk-brand-soft, #e3f4f0);
  color: var(--emk-brand, #0e8a78);
  font-weight: 600;
}
.emk-reaction-emoji {
  font-size: 13px;
}
.emk-reaction-count {
  font-size: 11px;
}
.emk-reaction-add-btn,
.emk-reaction-detail-btn {
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px dashed var(--emk-line, #cfdcd8);
  background: var(--emk-surface, #ffffff);
  color: var(--emk-muted, #6d7d79);
  font-size: 11px;
  line-height: 18px;
  cursor: pointer;
}
.emk-reaction-add-btn:hover,
.emk-reaction-detail-btn:hover {
  color: var(--emk-brand, #0e8a78);
  border-color: var(--emk-brand, #0e8a78);
}
.emk-reaction-picker {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid var(--emk-line, #dbe5e2);
  background: var(--emk-surface, #ffffff);
  box-shadow: 0 6px 18px rgba(16, 36, 32, 0.12);
  width: fit-content;
}
.emk-reaction-picker-item {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: transparent;
  font-size: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.emk-reaction-picker-item:hover,
.emk-reaction-picker-item.is-selected {
  background: var(--emk-brand-soft, #e3f4f0);
}
.emk-reaction-picker-close {
  border: none;
  background: transparent;
  color: var(--emk-muted, #7e8c88);
  font-size: 15px;
  cursor: pointer;
  padding: 0 4px;
}
.emk-reaction-modal-mask {
  position: fixed;
  inset: 0;
  z-index: 1200;
  background: rgba(16, 28, 25, 0.36);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}
.emk-reaction-modal {
  width: 340px;
  max-width: 100%;
  border-radius: 12px;
  background: var(--emk-surface, #ffffff);
  box-shadow: 0 16px 36px rgba(16, 36, 32, 0.22);
  overflow: hidden;
}
.emk-reaction-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-reaction-modal-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--emk-ink, #16201e);
}
.emk-reaction-modal-close {
  border: none;
  background: transparent;
  font-size: 18px;
  color: var(--emk-muted, #7e8c88);
  cursor: pointer;
}
.emk-reaction-modal-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--emk-line, #e4e9e7);
}
.emk-reaction-modal-tab {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--emk-line, #e4e9e7);
  background: var(--emk-bg, #f7f9f8);
  font-size: 12px;
  cursor: pointer;
}
.emk-reaction-modal-tab.is-active {
  border-color: var(--emk-brand, #0e8a78);
  background: var(--emk-brand-soft, #e3f4f0);
  color: var(--emk-brand, #0e8a78);
  font-weight: 600;
}
.emk-reaction-modal-body {
  max-height: 240px;
  overflow-y: auto;
  padding: 10px 14px;
}
.emk-reaction-modal-tip {
  text-align: center;
  padding: 20px 0;
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
}
.emk-reaction-user-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.emk-reaction-user-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--emk-ink, #16201e);
}
.emk-reaction-user-avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--emk-brand-soft, #d9ece8);
  color: var(--emk-brand, #0e8a78);
  font-size: 11px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.emk-reaction-user-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
