<template>
  <!-- 通用动作呈现容器：支持底部面板（sheet）、气泡菜单（popover）与桌面悬停栏（hover），统一开放 header / item / footer 插槽 -->
  <div
    class="emk-action-container"
    :class="`emk-action-container--${presenter}`"
    role="menu"
    @click.self="onClose"
  >
    <div class="emk-action-panel">
      <!-- header 插槽 -->
      <div v-if="$slots.header || title" class="emk-action-header">
        <slot name="header">
          <span class="emk-action-title">{{ title }}</span>
        </slot>
      </div>

      <!-- 动作列表，每个条目开放 item 插槽 -->
      <div class="emk-action-list">
        <button
          v-for="action in visibleActions"
          :key="action.id"
          type="button"
          class="emk-action-item"
          :class="[`emk-action-item--${action.style || 'default'}`]"
          :disabled="action.style === 'disabled'"
          :data-action-id="action.id"
          @click="onSelect(action)"
        >
          <slot name="item" :action="action">
            <span class="emk-action-label">{{ action.label }}</span>
            <span v-if="action.subtitle" class="emk-action-sub">{{ action.subtitle }}</span>
            <span v-if="action.badge !== undefined" class="emk-action-badge">{{ action.badge }}</span>
          </slot>
        </button>
      </div>

      <!-- footer 插槽（底部面板默认提供取消按钮） -->
      <div v-if="$slots.footer || presenter === 'sheet'" class="emk-action-footer">
        <slot name="footer">
          <button type="button" class="emk-action-cancel" @click="onClose">取消</button>
        </slot>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// 通用动作容器组件：动作点击后执行 action.perform() 并触发 close 事件
import { computed } from 'vue'
import type { EmAction } from '@emkit/core'

const props = withDefaults(
  defineProps<{
    actions: readonly EmAction[]
    presenter?: 'sheet' | 'popover' | 'hover'
    title?: string
  }>(),
  {
    presenter: 'sheet',
    title: '',
  }
)

const emit = defineEmits<{
  (e: 'close'): void
}>()

/** 过滤掉 visible === false 的动作 */
const visibleActions = computed(() => props.actions.filter((a) => a.visible !== false))

async function onSelect(action: EmAction): Promise<void> {
  if (action.style === 'disabled') return
  await action.perform()
  emit('close')
}

function onClose(): void {
  emit('close')
}
</script>

<style scoped>
.emk-action-container--sheet {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(16, 28, 25, 0.42);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.emk-action-container--sheet .emk-action-panel {
  width: 100%;
  max-width: 480px;
  background: var(--emk-surface, #ffffff);
  border-radius: 16px 16px 0 0;
  padding: 12px 16px max(16px, env(safe-area-inset-bottom, 16px));
}
.emk-action-container--popover .emk-action-panel {
  min-width: 152px;
  background: var(--emk-surface, #ffffff);
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: var(--emk-radius-md, 12px);
  box-shadow: 0 8px 24px rgba(16, 36, 32, 0.14);
  padding: 6px;
}
.emk-action-container--hover .emk-action-panel {
  display: inline-flex;
  background: var(--emk-surface, #ffffff);
  border: 1px solid var(--emk-line, #e4e9e7);
  border-radius: 999px;
  padding: 2px 6px;
  box-shadow: 0 2px 10px rgba(16, 36, 32, 0.1);
}
.emk-action-container--hover .emk-action-list {
  display: flex;
  flex-direction: row;
  gap: 4px;
}
.emk-action-header {
  padding: 6px 8px 10px;
  font-size: 12px;
  color: var(--emk-muted, #7e8c88);
  text-align: center;
}
.emk-action-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.emk-action-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--emk-ink, #16201e);
  font-size: 14px;
  cursor: pointer;
}
.emk-action-item:hover:not(:disabled) {
  background: var(--emk-soft, #edf3f1);
}
.emk-action-item--danger {
  color: var(--emk-danger, #e5484d);
}
.emk-action-item--primary {
  color: var(--emk-brand, #0e8a78);
  font-weight: 600;
}
.emk-action-item--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.emk-action-footer {
  margin-top: 8px;
  border-top: 1px solid var(--emk-line, #e4e9e7);
  padding-top: 8px;
}
.emk-action-cancel {
  width: 100%;
  padding: 10px;
  border: none;
  border-radius: 10px;
  background: var(--emk-soft, #edf3f1);
  color: var(--emk-ink, #16201e);
  font-size: 14px;
  cursor: pointer;
}
</style>
