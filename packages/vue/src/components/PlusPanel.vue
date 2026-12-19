<template>
  <!-- 分页网格加号面板：默认每行 4 列、每页 2 行（8 项/页），9 个内置按钮自动分成 2 页并显示页码圆点 -->
  <div class="emk-plus-panel" data-emk-plus-panel>
    <div v-if="$slots.header" class="emk-plus-header">
      <slot name="header" />
    </div>

    <div
      class="emk-plus-grid"
      :style="{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }"
    >
      <button
        v-for="action in currentPageActions"
        :key="action.id"
        type="button"
        class="emk-plus-item"
        :disabled="action.style === 'disabled'"
        :data-plus-action="action.id"
        @click="onClickAction(action)"
      >
        <slot name="item" :action="action">
          <span class="emk-plus-icon">{{ action.label.slice(0, 1) }}</span>
          <span class="emk-plus-label">{{ action.label }}</span>
        </slot>
      </button>
    </div>

    <!-- 多页时显示页码圆点与左右切页 -->
    <div v-if="pageCount > 1" class="emk-plus-pager" data-emk-plus-pager>
      <button
        v-for="idx in pageCount"
        :key="idx"
        type="button"
        class="emk-plus-dot"
        :class="{ 'is-active': pageIndex === idx - 1 }"
        :aria-label="`第 ${idx} 页`"
        :data-page-dot="idx - 1"
        @click="pageIndex = idx - 1"
      />
    </div>

    <div v-if="$slots.footer" class="emk-plus-footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<script setup lang="ts">
// 加号面板组件：从 kit.actions.get(ActionListIds.composerPlus) 读取动作列表并支持宿主扩展
import { computed, ref, watch } from 'vue'
import { ActionListIds, defaultKit, type EmAction, type Kit } from '@emkit/core'

const props = withDefaults(
  defineProps<{
    kit?: Kit
    payload?: Record<string, unknown>
    columns?: number
    rows?: number
  }>(),
  {
    kit: () => defaultKit,
    payload: () => ({}),
    columns: 4,
    rows: 2,
  }
)

const emit = defineEmits<{
  (e: 'action-performed', action: EmAction): void
}>()

const pageIndex = ref(0)

const allActions = computed(() =>
  props.kit.actions.get(ActionListIds.composerPlus, props.payload).filter((a) => a.visible !== false)
)

const pageSize = computed(() => Math.max(1, props.columns * props.rows))
const pageCount = computed(() => Math.max(1, Math.ceil(allActions.value.length / pageSize.value)))

const currentPageActions = computed(() => {
  const start = pageIndex.value * pageSize.value
  return allActions.value.slice(start, start + pageSize.value)
})

// 当总页数缩小时修正当前页索引
watch(pageCount, (count) => {
  if (pageIndex.value >= count) {
    pageIndex.value = Math.max(0, count - 1)
  }
})

async function onClickAction(action: EmAction): Promise<void> {
  if (action.style === 'disabled') return
  await action.perform()
  emit('action-performed', action)
}
</script>

<style scoped>
.emk-plus-panel {
  background: var(--emk-surface, #ffffff);
  border-top: 1px solid var(--emk-line, #e4e9e7);
  padding: 14px 12px 12px;
}
.emk-plus-grid {
  display: grid;
  gap: 12px 8px;
}
.emk-plus-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px 4px;
  border: none;
  border-radius: 10px;
  background: transparent;
  color: var(--emk-ink, #16201e);
  cursor: pointer;
}
.emk-plus-item:hover:not(:disabled) {
  background: var(--emk-soft, #edf3f1);
}
.emk-plus-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-brand, #0e8a78);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  font-size: 16px;
}
.emk-plus-label {
  font-size: 12px;
  color: var(--emk-ink, #16201e);
}
.emk-plus-pager {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 12px;
}
.emk-plus-dot {
  width: 7px;
  height: 7px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: var(--emk-line, #d8dedb);
  cursor: pointer;
}
.emk-plus-dot.is-active {
  background: var(--emk-brand, #0e8a78);
  width: 16px;
  border-radius: 999px;
}
</style>
