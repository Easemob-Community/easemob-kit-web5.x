<template>
  <!-- builtin.edit 输入栏上方消息编辑条（挂载到 composer.top）：编辑己方文本消息并提交 Ops.messageEdit -->
  <div v-if="editingMessage" class="emk-edit-bar" data-emk-edit-bar>
    <div class="emk-edit-head">
      <span class="emk-edit-title">编辑消息</span>
      <button type="button" class="emk-edit-cancel" data-emk-edit-cancel @click="onCancel">取消</button>
    </div>
    <div class="emk-edit-row">
      <input
        v-model="editText"
        type="text"
        class="emk-edit-input"
        placeholder="输入修改后的内容..."
        data-emk-edit-input
        @keydown.enter.prevent="onSave"
        @keydown.esc.prevent="onCancel"
      />
      <button
        type="button"
        class="emk-edit-save"
        data-emk-edit-save
        :disabled="saving || !editText.trim()"
        @click="onSave"
      >
        {{ saving ? '保存中...' : '保存' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
// 消息编辑条：监听 edit.start 事件，提交后调用 Ops.messageEdit 更新服务端与本地数据层
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { defaultKit, EventNames, Ops, type Kit, type Message } from '@emkit/core'

const props = withDefaults(
  defineProps<{
    conversationId?: string
    kit?: Kit
  }>(),
  {
    conversationId: '',
    kit: () => defaultKit,
  }
)

const editingMessage = ref<Message | null>(null)
const editText = ref('')
const saving = ref(false)
let unsubscribe: (() => void) | null = null

watch(
  () => props.conversationId,
  () => {
    editingMessage.value = null
    editText.value = ''
  }
)

onMounted(() => {
  unsubscribe = props.kit.events.on(EventNames.featureCustom, (raw) => {
    const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    if (data.actionId !== 'edit.start') return
    if (props.conversationId && String(data.conversationId ?? '') !== props.conversationId) return
    const msg = data.message as Message | undefined
    if (!msg) return
    editingMessage.value = msg
    editText.value = msg.text ?? ''
  })
})

onUnmounted(() => {
  unsubscribe?.()
  unsubscribe = null
})

function onCancel(): void {
  editingMessage.value = null
  editText.value = ''
}

async function onSave(): Promise<void> {
  const target = editingMessage.value
  const next = editText.value.trim()
  if (!target || !next || saving.value) return
  saving.value = true
  try {
    await props.kit.run(Ops.messageEdit, {
      messageId: target.messageId,
      text: next,
    })
    onCancel()
  } catch (err) {
    // 捕获服务端未开通编辑服务、超限或网络异常，转为宿主反馈事件，避免未捕获 Promise 异常
    const raw = err instanceof Error ? err.message : String(err ?? '')
    const friendly = /edit is not available|SERVER_SERVING_DISABLED/i.test(raw)
      ? '消息编辑失败：当前应用未开通消息编辑服务'
      : raw
        ? `消息编辑失败：${raw}`
        : '消息编辑失败，请稍后重试'
    props.kit.events.emit(EventNames.feedback, {
      kind: 'error',
      messageKey: 'message.editFailed',
      message: friendly,
    })
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.emk-edit-bar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 14px;
  background: var(--emk-soft, #edf3f1);
  border-top: 1px solid var(--emk-line, #e4e9e7);
}
.emk-edit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}
.emk-edit-title {
  font-weight: 600;
  color: var(--emk-brand, #0e8a78);
}
.emk-edit-cancel {
  border: none;
  background: transparent;
  color: var(--emk-muted, #7e8c88);
  font-size: 12px;
  cursor: pointer;
}
.emk-edit-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.emk-edit-input {
  flex: 1;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--emk-line, #d7e0dd);
  border-radius: 8px;
  background: var(--emk-surface, #ffffff);
  color: var(--emk-ink, #16201e);
  font-size: 13px;
  outline: none;
}
.emk-edit-save {
  height: 32px;
  padding: 0 12px;
  border: none;
  border-radius: 8px;
  background: var(--emk-brand, #0e8a78);
  color: #ffffff;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.emk-edit-save:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
