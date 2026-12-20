<template>
  <!-- 通用多插槽叠加渲染器：按注册顺序渲染同一 slotId 下的全部插件/宿主插槽，互不覆盖 -->
  <template v-for="(item, idx) in resolvedItems" :key="`${slotId}-${idx}`">
    <component
      :is="item.component"
      v-if="item.kind === 'component'"
      v-bind="item.props"
    />
    <span v-else-if="item.kind === 'text'" class="emk-slot-text">{{ item.text }}</span>
  </template>
</template>

<script setup lang="ts">
// 多插槽渲染容器：兼容返回组件、{ component, props } 描述对象、VNode 或字符串
import { computed, isVNode } from 'vue'
import { defaultKit, type Kit, type Message, type RenderContext } from '@emkit/core'

/** 标准化后的单个插槽渲染项 */
type ResolvedSlotItem =
  | { kind: 'component'; component: unknown; props: Record<string, unknown> }
  | { kind: 'text'; text: string }

const props = withDefaults(
  defineProps<{
    /** 目录中定义的插槽 ID（如 chat.banner / composer.top / message.bubbleTop 等） */
    slotId: string
    /** 当前 kit 实例 */
    kit?: Kit
    /** 传递给 SlotFn 的数据模型 */
    model?: unknown
    /** 当前消息（消息级插槽透传） */
    message?: Message
    /** 附加上下文参数（如 conversationId、type 等） */
    slotProps?: Record<string, unknown>
  }>(),
  {
    kit: () => defaultKit,
    model: undefined,
    message: undefined,
    slotProps: () => ({}),
  }
)

/** 依次调用该 slotId 注册的全部 SlotFn，收集全部非空渲染结果 */
const resolvedItems = computed<ResolvedSlotItem[]>(() => {
  const fns = props.kit.slots.get(props.slotId)
  if (!fns || fns.length === 0) return []
  const ctx: RenderContext = {
    page: props.kit.currentPage(),
    message: props.message,
    props: { ...props.slotProps, kit: props.kit },
  }
  const out: ResolvedSlotItem[] = []
  for (const fn of fns) {
    let result: unknown
    try {
      result = fn(ctx, props.model, null)
    } catch {
      // 单个插件插槽异常不阻断其他插件渲染
      continue
    }
    if (result === null || result === undefined || result === false) continue
    if (typeof result === 'string' || typeof result === 'number') {
      out.push({ kind: 'text', text: String(result) })
      continue
    }
    if (isVNode(result)) {
      // Vue VNode 可直接作为动态组件渲染
      out.push({ kind: 'component', component: () => result, props: {} })
      continue
    }
    if (typeof result === 'object' && 'component' in (result as Record<string, unknown>)) {
      const desc = result as { component: unknown; props?: Record<string, unknown> }
      if (desc.component) {
        out.push({
          kind: 'component',
          component: desc.component,
          props: {
            kit: props.kit,
            message: props.message,
            model: props.model,
            ...props.slotProps,
            ...(desc.props ?? {}),
          },
        })
      }
      continue
    }
    if (typeof result === 'object' || typeof result === 'function') {
      out.push({
        kind: 'component',
        component: result,
        props: {
          kit: props.kit,
          message: props.message,
          model: props.model,
          ...props.slotProps,
        },
      })
    }
  }
  return out
})
</script>
