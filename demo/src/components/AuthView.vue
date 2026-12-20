<template>
  <!-- 认证页外层容器：根据主题与布局模式自适应桌面双栏或移动单栏 -->
  <div
    class="auth-stage"
    :class="[
      `auth-stage--${layoutMode}`,
      themeMode === 'dark' ? 'auth-stage--dark' : '',
    ]"
  >
    <!-- 主认证卡片：桌面端左翡翠绿品牌栏 + 右纯白表单栏 -->
    <section class="auth-card" aria-label="账号认证">
      <!-- 左侧翡翠绿渐变品牌介绍栏（桌面端展示，移动端隐藏） -->
      <aside class="auth-brand">
        <!-- 品牌圆角方形徽标 -->
        <div class="auth-brand-mark" aria-hidden="true">环</div>
        <!-- 品牌主标题 -->
        <h2 class="auth-brand-title">环信 UIKit Web</h2>
        <!-- 品牌副标题 -->
        <p class="auth-brand-desc">面向第三方开发者的 IM 界面组件库 · 5.x</p>

        <!-- 核心特性亮点列表（随登录/注册模式切换对应文案） -->
        <ul class="auth-brand-list">
          <li v-for="item in brandHighlights" :key="item" class="auth-brand-item">
            <span class="auth-brand-check" aria-hidden="true">✓</span>
            <span>{{ item }}</span>
          </li>
        </ul>

        <!-- 底部 AppKey 标识 -->
        <div class="auth-brand-foot">{{ appKey }}</div>
      </aside>

      <!-- 右侧纯白表单面板 -->
      <div class="auth-panel">
        <!-- 移动端单栏模式专属的精简品牌徽标 -->
        <div class="auth-mobile-brand" aria-hidden="true">
          <span class="auth-mobile-mark">环</span>
          <span class="auth-mobile-name">环信 UIKit 5.x</span>
        </div>

        <!-- 表单标题与副标题 -->
        <h3 class="auth-heading">{{ mode === 'login' ? '欢迎回来' : '创建账号' }}</h3>
        <p class="auth-subtitle">
          {{
            mode === 'login'
              ? '使用 AppServer 账号密码登录 UIKit Demo'
              : '通过 AppServer 注册新账号并自动登录'
          }}
        </p>

        <!-- 顶部「登录 | 注册」分段切换条 -->
        <div class="auth-tabs" role="tablist" aria-label="切换登录或注册">
          <button
            type="button"
            role="tab"
            class="auth-tab"
            :class="{ 'is-active': mode === 'login' }"
            :aria-selected="mode === 'login'"
            :disabled="submitting"
            @click="switchMode('login')"
          >
            登录
          </button>
          <button
            type="button"
            role="tab"
            class="auth-tab"
            :class="{ 'is-active': mode === 'register' }"
            :aria-selected="mode === 'register'"
            :disabled="submitting"
            @click="switchMode('register')"
          >
            注册
          </button>
        </div>

        <!-- 表单主体：支持任意输入框回车直接提交 -->
        <form class="auth-form" novalidate @submit.prevent="onSubmit">
          <!-- 用户名字段 -->
          <div class="auth-field">
            <label class="auth-label" for="auth-username">用户名</label>
            <div class="auth-input-box">
              <input
                id="auth-username"
                v-model="username"
                type="text"
                class="auth-input"
                autocomplete="username"
                maxlength="64"
                :disabled="submitting"
                :placeholder="
                  mode === 'login'
                    ? '请输入用户名（如 xiaoming）'
                    : '字母、数字或下划线（3-32 位）'
                "
                @input="clearValidationError"
              />
            </div>
          </div>

          <!-- 密码字段（带显隐眼睛按钮） -->
          <div class="auth-field">
            <label class="auth-label" for="auth-password">密码</label>
            <div class="auth-input-box">
              <input
                id="auth-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                class="auth-input"
                :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
                maxlength="64"
                :disabled="submitting"
                :placeholder="mode === 'login' ? '请输入密码' : '至少 6 位字符'"
                @input="clearValidationError"
              />
              <!-- 密码明文/密文切换按钮 -->
              <button
                type="button"
                class="auth-eye-btn"
                :aria-label="showPassword ? '隐藏密码' : '显示密码'"
                :title="showPassword ? '隐藏密码' : '显示密码'"
                :disabled="submitting"
                @click="showPassword = !showPassword"
              >
                <!-- 睁眼图标（当前隐藏密码，点击显示） -->
                <svg
                  v-if="!showPassword"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
                  <circle cx="12" cy="12" r="2.8" />
                </svg>
                <!-- 闭眼图标（当前明文显示，点击隐藏） -->
                <svg
                  v-else
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.4 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
                  <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.6 8 10 8a9.74 9.74 0 0 0 5.39-1.61" />
                  <line x1="2" y1="2" x2="22" y2="22" />
                </svg>
              </button>
            </div>
          </div>

          <!-- 注册模式专属字段：确认密码 + 昵称（选填） -->
          <template v-if="mode === 'register'">
            <!-- 确认密码字段（带显隐眼睛按钮） -->
            <div class="auth-field">
              <label class="auth-label" for="auth-confirm-password">确认密码</label>
              <div class="auth-input-box">
                <input
                  id="auth-confirm-password"
                  v-model="confirmPassword"
                  :type="showConfirmPassword ? 'text' : 'password'"
                  class="auth-input"
                  autocomplete="new-password"
                  maxlength="64"
                  :disabled="submitting"
                  placeholder="再次输入密码"
                  @input="clearValidationError"
                />
                <!-- 确认密码明文/密文切换按钮 -->
                <button
                  type="button"
                  class="auth-eye-btn"
                  :aria-label="showConfirmPassword ? '隐藏确认密码' : '显示确认密码'"
                  :title="showConfirmPassword ? '隐藏确认密码' : '显示确认密码'"
                  :disabled="submitting"
                  @click="showConfirmPassword = !showConfirmPassword"
                >
                  <svg
                    v-if="!showConfirmPassword"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
                    <circle cx="12" cy="12" r="2.8" />
                  </svg>
                  <svg
                    v-else
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.75"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c6.4 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.6 8 10 8a9.74 9.74 0 0 0 5.39-1.61" />
                    <line x1="2" y1="2" x2="22" y2="22" />
                  </svg>
                </button>
              </div>
            </div>

            <!-- 昵称字段（选填） -->
            <div class="auth-field">
              <label class="auth-label" for="auth-nickname">昵称（选填）</label>
              <div class="auth-input-box">
                <input
                  id="auth-nickname"
                  v-model="nickname"
                  type="text"
                  class="auth-input"
                  maxlength="64"
                  :disabled="submitting"
                  placeholder="展示给好友的昵称"
                />
              </div>
            </div>
          </template>

          <!-- 登录态保持复选框与辅助操作行 -->
          <div class="auth-meta">
            <label class="auth-check">
              <input
                v-model="rememberMe"
                type="checkbox"
                class="auth-check-input"
                :disabled="submitting"
              />
              <span class="auth-check-box" aria-hidden="true">✓</span>
              <span>保持登录状态</span>
            </label>

            <!-- 忘记密码链接（仅登录模式展示） -->
            <button
              v-if="mode === 'login'"
              type="button"
              class="auth-link-btn"
              :disabled="submitting"
              @click="emit('forgotPassword')"
            >
              忘记密码？
            </button>
          </div>

          <!-- 清晰的中文错误提示区 -->
          <div v-if="displayError" class="auth-error" role="alert">
            {{ displayError }}
          </div>

          <!-- 主提交按钮（登录 / 注册并登录） -->
          <button type="submit" class="auth-primary-btn" :disabled="submitting">
            <span v-if="submitting" class="auth-spinner" aria-hidden="true" />
            <span>{{ submitButtonText }}</span>
          </button>
        </form>

        <!-- 底部登录/注册模式切换链接 -->
        <div class="auth-switch">
          <template v-if="mode === 'login'">
            还没有账号？
            <button
              type="button"
              class="auth-link-btn"
              :disabled="submitting"
              @click="switchMode('register')"
            >
              立即注册
            </button>
          </template>
          <template v-else>
            已有账号？
            <button
              type="button"
              class="auth-link-btn"
              :disabled="submitting"
              @click="switchMode('login')"
            >
              立即登录
            </button>
          </template>
        </div>

        <!-- 离线预览模式次级入口（免 server-demo 快速体验） -->
        <div class="auth-offline-wrap">
          <button
            type="button"
            class="auth-offline-btn"
            :disabled="submitting"
            @click="emit('offlinePreview')"
          >
            进入离线预览模式（免 server-demo）
          </button>
        </div>

        <!-- 底部 AppKey 说明 -->
        <p class="auth-note">AppKey · {{ appKey }}</p>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
// 标准 Web 登录/注册组件：严格对齐 design/uikit-design.html 中的 W1 与 W1b 视觉与交互规范
import { computed, ref } from 'vue'

/** 认证模式类型：登录或注册 */
type AuthMode = 'login' | 'register'

/** 组件入参定义 */
const props = withDefaults(
  defineProps<{
    /** 是否处于提交加载态（防重复点击） */
    submitting: boolean
    /** 外部（如服务端）返回的错误提示 */
    error: string
    /** 当前演示环境使用的环信 AppKey */
    appKey?: string
    /** 布局模式（与顶部演示栏联动：auto/desktop/mobile） */
    layoutMode?: 'auto' | 'desktop' | 'mobile'
    /** 主题模式（light/dark） */
    themeMode?: 'light' | 'dark'
  }>(),
  {
    appKey: 'easemob-demo#support-ngi',
    layoutMode: 'auto',
    themeMode: 'light',
  }
)

/** 组件事件定义 */
const emit = defineEmits<{
  /** 提交登录 */
  (e: 'login', payload: { username: string; password: string; rememberMe: boolean }): void
  /** 提交注册并自动登录 */
  (
    e: 'register',
    payload: { username: string; password: string; nickname: string; rememberMe: boolean }
  ): void
  /** 进入离线预览模式 */
  (e: 'offlinePreview'): void
  /** 点击忘记密码 */
  (e: 'forgotPassword'): void
  /** 清空外部错误提示 */
  (e: 'clearError'): void
}>()

// 当前表单模式：默认登录
const mode = ref<AuthMode>('login')
// 用户名输入值
const username = ref('')
// 密码输入值
const password = ref('')
// 注册模式下的确认密码输入值
const confirmPassword = ref('')
// 注册模式下的选填昵称输入值
const nickname = ref('')
// 登录态保持复选框（默认勾选，控制 localStorage 持久化）
const rememberMe = ref(true)
// 密码输入框显隐状态
const showPassword = ref(false)
// 确认密码输入框显隐状态
const showConfirmPassword = ref(false)
// 前端表单本地校验错误信息
const localError = ref('')

// 左侧品牌介绍栏特性清单（严格对齐 W1 / W1b 设计稿文案）
const brandHighlights = computed(() =>
  mode.value === 'login'
    ? [
        '单聊、群聊、通讯录开箱即用',
        'AppServer 账号密码认证，自动下发并续签 IM 令牌',
        '一套组件语言，六端一致的交互与视觉',
      ]
    : [
        '单聊、群聊、通讯录开箱即用',
        '注册即自动创建环信用户并签发 IM 令牌',
        '六端账号互通，同一账号可多端同时验证',
      ]
)

// 当前展示的错误文案（优先显示本地表单校验错误，其次显示服务端错误）
const displayError = computed(() => localError.value || props.error)

// 主提交按钮文案（区分加载态与登录/注册模式）
const submitButtonText = computed(() => {
  if (props.submitting) {
    return mode.value === 'login' ? '登录中...' : '注册并登录中...'
  }
  return mode.value === 'login' ? '登录' : '注册并登录'
})

/** 切换登录/注册模式并清理残留校验提示 */
function switchMode(nextMode: AuthMode): void {
  if (mode.value === nextMode || props.submitting) return
  mode.value = nextMode
  localError.value = ''
  emit('clearError')
  // 切换模式时重置密码明文展示状态，避免误暴露密码
  showPassword.value = false
  showConfirmPassword.value = false
  if (nextMode === 'login') {
    confirmPassword.value = ''
  }
}

/** 用户重新输入时立即清除旧错误提示 */
function clearValidationError(): void {
  if (localError.value) {
    localError.value = ''
  }
  if (props.error) {
    emit('clearError')
  }
}

/** 校验并提交登录或注册表单 */
function onSubmit(): void {
  // 加载态下禁止重复提交
  if (props.submitting) return
  localError.value = ''
  emit('clearError')

  const trimmedUsername = username.value.trim()
  const rawPassword = password.value

  if (mode.value === 'login') {
    // 登录模式基础非空校验
    if (!trimmedUsername) {
      localError.value = '请输入用户名'
      return
    }
    if (!rawPassword) {
      localError.value = '请输入密码'
      return
    }
    emit('login', {
      username: trimmedUsername,
      password: rawPassword,
      rememberMe: rememberMe.value,
    })
    return
  }

  // 注册模式严格校验用户名、密码长度及两次密码一致性
  if (!trimmedUsername) {
    localError.value = '请输入用户名'
    return
  }
  if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(trimmedUsername)) {
    localError.value = '用户名需为 3-32 位字母、数字、下划线、点或连字符'
    return
  }
  if (rawPassword.length < 6) {
    localError.value = '密码长度至少为 6 位字符'
    return
  }
  if (rawPassword !== confirmPassword.value) {
    localError.value = '两次输入的密码不一致，请重新确认'
    return
  }

  emit('register', {
    username: trimmedUsername,
    password: rawPassword,
    nickname: nickname.value.trim(),
    rememberMe: rememberMe.value,
  })
}
</script>

<style scoped>
/* 认证页外层背景：严格对齐设计稿浅灰白 #F2F5F4 与翡翠绿 #0E8A78 视觉体系 */
.auth-stage {
  --auth-bg: #f2f5f4;
  --auth-surface: #ffffff;
  --auth-ink: #16201e;
  --auth-muted: #7e8c88;
  --auth-line: #e4e9e7;
  --auth-soft: #edf3f1;
  --auth-brand: #0e8a78;
  --auth-brand-hover: #0b7566;
  --auth-danger: #e5484d;
  --auth-danger-bg: #fef2f2;
  --auth-danger-border: #fecaca;

  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px 20px;
  background: var(--auth-bg);
  color: var(--auth-ink);
}

/* 深色模式适配变量 */
.auth-stage--dark {
  --auth-bg: #0e1413;
  --auth-surface: #151c1a;
  --auth-ink: #e9efec;
  --auth-muted: #93a19d;
  --auth-line: #26322f;
  --auth-soft: #1d2926;
  --auth-brand: #13a18c;
  --auth-brand-hover: #108b79;
  --auth-danger: #ff6b6f;
  --auth-danger-bg: rgba(229, 72, 77, 0.14);
  --auth-danger-border: rgba(255, 107, 111, 0.35);
}

/* 主认证卡片：桌面双栏容器 */
.auth-card {
  width: 100%;
  max-width: 860px;
  min-height: 556px;
  display: flex;
  border-radius: 18px;
  overflow: hidden;
  background: var(--auth-surface);
  box-shadow: 0 20px 50px rgba(16, 36, 32, 0.1);
  border: 1px solid var(--auth-line);
}

/* 左侧翡翠绿渐变品牌介绍栏（严格复刻设计稿 W1 / W1b 渐变色与排布） */
.auth-brand {
  flex: 1;
  padding: 44px 42px 34px;
  background:
    radial-gradient(circle at 86% 12%, rgba(255, 255, 255, 0.16), transparent 42%),
    linear-gradient(155deg, #0f7d6c 0%, #0b4e45 100%);
  color: #ffffff;
  display: flex;
  flex-direction: column;
}

/* 品牌方形圆角徽标 */
.auth-brand-mark {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.16);
  display: grid;
  place-items: center;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

/* 品牌主标题 */
.auth-brand-title {
  margin: 26px 0 6px;
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.02em;
}

/* 品牌副标题 */
.auth-brand-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: rgba(255, 255, 255, 0.8);
}

/* 特性列表 */
.auth-brand-list {
  list-style: none;
  margin: 34px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* 单条特性项 */
.auth-brand-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  line-height: 1.45;
  color: rgba(255, 255, 255, 0.92);
}

/* 特性勾选圆点 */
.auth-brand-check {
  width: 19px;
  height: 19px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.18);
  display: grid;
  place-items: center;
  flex: none;
  font-size: 11px;
  font-weight: 600;
}

/* 品牌栏底部 AppKey 标识 */
.auth-brand-foot {
  margin-top: auto;
  padding-top: 24px;
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.65);
}

/* 右侧表单面板 */
.auth-panel {
  width: 400px;
  flex: none;
  background: var(--auth-surface);
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 34px 38px 28px;
}

/* 移动端精简品牌栏（桌面端默认隐藏） */
.auth-mobile-brand {
  display: none;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.auth-mobile-mark {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: linear-gradient(155deg, #0f7d6c 0%, #0b4e45 100%);
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 16px;
  font-weight: 700;
}

.auth-mobile-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--auth-ink);
}

/* 面板标题 */
.auth-heading {
  margin: 0 0 4px;
  font-size: 22px;
  font-weight: 600;
  letter-spacing: -0.02em;
  color: var(--auth-ink);
}

/* 面板副标题 */
.auth-subtitle {
  margin: 0 0 18px;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--auth-muted);
}

/* 顶部「登录 | 注册」分段切换条 */
.auth-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 3px;
  border-radius: 11px;
  background: var(--auth-soft);
  margin-bottom: 16px;
}

/* 分段切换按钮 */
.auth-tab {
  height: 34px;
  border: none;
  border-radius: 8px;
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  color: var(--auth-muted);
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

/* 分段切换激活态 */
.auth-tab.is-active {
  background: var(--auth-surface);
  color: var(--auth-ink);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(16, 36, 32, 0.08);
}

.auth-tab:disabled {
  cursor: not-allowed;
  opacity: 0.7;
}

/* 表单容器 */
.auth-form {
  display: flex;
  flex-direction: column;
}

/* 单个输入字段分组 */
.auth-field {
  margin-bottom: 12px;
}

/* 字段标签 */
.auth-label {
  display: block;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--auth-muted);
  margin-bottom: 5px;
  padding-left: 2px;
}

/* 输入框外盒：支持内部放置右侧密码眼睛图标 */
.auth-input-box {
  height: 41px;
  border-radius: 11px;
  background: var(--auth-surface);
  border: 1px solid var(--auth-line);
  display: flex;
  align-items: center;
  padding: 0 10px 0 13px;
  gap: 8px;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.auth-input-box:focus-within {
  border-color: var(--auth-brand);
  box-shadow: 0 0 0 3px rgba(14, 138, 120, 0.14);
}

/* 原生输入框 */
.auth-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  color: var(--auth-ink);
  font-size: 13px;
  font-family: inherit;
}

.auth-input::placeholder {
  color: var(--auth-muted);
}

/* 密码显隐眼睛按钮 */
.auth-eye-btn {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--auth-muted);
  display: grid;
  place-items: center;
  flex: none;
  cursor: pointer;
  padding: 0;
  transition: color 0.15s ease, background-color 0.15s ease;
}

.auth-eye-btn:hover:not(:disabled) {
  color: var(--auth-ink);
  background: var(--auth-soft);
}

.auth-eye-btn:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

/* 登录态保持复选框与忘记密码行 */
.auth-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 2px 2px 12px;
  font-size: 12px;
  color: var(--auth-muted);
}

/* 自定义复选框容器 */
.auth-check {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  cursor: pointer;
  user-select: none;
}

/* 隐藏原生复选框但保留无障碍聚焦能力 */
.auth-check-input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
  pointer-events: none;
}

/* 自定义勾选方块 */
.auth-check-box {
  width: 15px;
  height: 15px;
  border-radius: 4px;
  border: 1.5px solid var(--auth-line);
  background: var(--auth-surface);
  color: transparent;
  font-size: 10px;
  font-weight: 700;
  display: grid;
  place-items: center;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

/* 复选框选中状态 */
.auth-check-input:checked + .auth-check-box {
  background: var(--auth-brand);
  border-color: var(--auth-brand);
  color: #ffffff;
}

.auth-check-input:focus-visible + .auth-check-box {
  box-shadow: 0 0 0 3px rgba(14, 138, 120, 0.22);
}

/* 错误提示框 */
.auth-error {
  margin-bottom: 12px;
  padding: 8px 11px;
  border-radius: 9px;
  background: var(--auth-danger-bg);
  border: 1px solid var(--auth-danger-border);
  color: var(--auth-danger);
  font-size: 12px;
  line-height: 1.45;
}

/* 翡翠绿主操作按钮 */
.auth-primary-btn {
  height: 43px;
  border: none;
  border-radius: 11px;
  background: var(--auth-brand);
  color: #ffffff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: 0 10px 20px -10px rgba(14, 138, 120, 0.65);
  transition: background-color 0.16s ease, transform 0.1s ease, opacity 0.16s ease;
}

.auth-primary-btn:hover:not(:disabled) {
  background: var(--auth-brand-hover);
}

.auth-primary-btn:active:not(:disabled) {
  transform: translateY(1px);
}

.auth-primary-btn:disabled {
  cursor: not-allowed;
  opacity: 0.68;
}

/* 提交加载态旋转指示器 */
.auth-spinner {
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255, 255, 255, 0.35);
  border-top-color: #ffffff;
  border-radius: 50%;
  animation: auth-spin 0.75s linear infinite;
}

@keyframes auth-spin {
  to {
    transform: rotate(360deg);
  }
}

/* 底部登录/注册模式切换区 */
.auth-switch {
  margin-top: 14px;
  text-align: center;
  font-size: 12px;
  color: var(--auth-muted);
}

/* 品牌色文字链接按钮 */
.auth-link-btn {
  border: none;
  background: transparent;
  padding: 0 2px;
  color: var(--auth-brand);
  font-size: inherit;
  font-weight: 600;
  cursor: pointer;
}

.auth-link-btn:hover:not(:disabled) {
  text-decoration: underline;
}

.auth-link-btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

/* 离线预览次级入口 */
.auth-offline-wrap {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--auth-line);
}

.auth-offline-btn {
  width: 100%;
  height: 36px;
  border: 1px solid var(--auth-line);
  border-radius: 10px;
  background: var(--auth-soft);
  color: var(--auth-brand);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.auth-offline-btn:hover:not(:disabled) {
  border-color: var(--auth-brand);
}

.auth-offline-btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

/* 底部 AppKey 说明 */
.auth-note {
  margin: 14px 0 0;
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
  font-size: 10.5px;
  color: var(--auth-muted);
  text-align: center;
}

/* 主动切到移动端模式时：切换为单栏卡片 */
.auth-stage--mobile .auth-card {
  max-width: 420px;
  min-height: auto;
}

.auth-stage--mobile .auth-brand {
  display: none;
}

.auth-stage--mobile .auth-panel {
  width: 100%;
  padding: 28px 24px 24px;
}

.auth-stage--mobile .auth-mobile-brand {
  display: flex;
}

/* 自适应模式下，窄屏（<= 820px）自动切换为单栏卡片 */
@media (max-width: 820px) {
  .auth-stage--auto {
    padding: 16px;
  }

  .auth-stage--auto .auth-card {
    max-width: 420px;
    min-height: auto;
  }

  .auth-stage--auto .auth-brand {
    display: none;
  }

  .auth-stage--auto .auth-panel {
    width: 100%;
    padding: 28px 24px 24px;
  }

  .auth-stage--auto .auth-mobile-brand {
    display: flex;
  }
}
</style>
