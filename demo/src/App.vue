<template>
  <div class="demo-shell">
    <!-- 顶部演示控制栏 -->
    <header class="demo-topbar">
      <div class="demo-brand">
        <strong>环信 UIKit 5.x Web Demo</strong>
        <button
          v-if="loggedInUser"
          type="button"
          class="demo-user-pill"
          title="点击修改个人资料（昵称/头像/签名）"
          data-demo-profile-btn
          @click="openProfileModal"
        >
          {{ myProfile.nickname || loggedInUser }}（{{ offlineMode ? '离线预览' : '真实 SDK' }}）
        </button>
      </div>

      <div class="demo-controls">
        <select v-model="layoutMode" class="demo-select" aria-label="布局模式">
          <option value="auto">布局：自适应</option>
          <option value="desktop">布局：桌面端</option>
          <option value="mobile">布局：移动端</option>
        </select>

        <button type="button" class="demo-btn" @click="toggleTheme">
          {{ themeMode === 'light' ? '深色模式' : '浅色模式' }}
        </button>

        <button v-if="loggedInUser" type="button" class="demo-btn demo-btn--danger" @click="onLogout">
          退出登录
        </button>
      </div>
    </header>

    <!-- 未登录：对齐设计稿 W1 / W1b 的标准登录与注册页面 -->
    <AuthView
      v-if="!loggedInUser"
      :submitting="submitting"
      :error="authError"
      :app-key="defaultAppKey"
      :layout-mode="layoutMode"
      :theme-mode="themeMode"
      @login="onLogin"
      @register="onRegisterAndLogin"
      @offline-preview="onEnterOfflinePreview"
      @forgot-password="onForgotPassword"
      @clear-error="authError = ''"
    />

    <!-- 已登录：挂载 @emkit/vue KitHost -->
    <main v-else class="demo-kit-stage">
      <KitHost
        :kit="defaultKit"
        :layout="layoutMode"
        :theme-mode="themeMode"
        :current-user="myProfile.nickname || loggedInUser"
        :current-user-avatar="myProfile.avatarUrl"
        @open-profile="openProfileModal"
      />
    </main>

    <!-- 个人资料编辑弹窗（支持修改昵称、头像与个人签名） -->
    <div v-if="profileModalOpen" class="demo-modal-backdrop" data-demo-profile-modal @click.self="profileModalOpen = false">
      <div class="demo-modal-card">
        <div class="demo-modal-head">
          <h3>个人信息</h3>
          <button type="button" class="demo-modal-close" @click="profileModalOpen = false">×</button>
        </div>

        <div class="demo-profile-preview">
          <img v-if="profileDraft.avatarUrl" class="demo-av-preview-img" :src="profileDraft.avatarUrl" alt="头像预览" />
          <div v-else class="demo-av-preview">{{ (profileDraft.nickname || loggedInUser).slice(0, 1).toUpperCase() }}</div>
          <div>
            <div class="demo-preview-name">{{ profileDraft.nickname || loggedInUser }}</div>
            <div class="demo-preview-id">ID：{{ loggedInUser }}</div>
          </div>
        </div>

        <label class="demo-field">
          <span>昵称</span>
          <input v-model="profileDraft.nickname" type="text" class="demo-input" maxlength="64" placeholder="输入昵称" data-demo-nickname-input />
        </label>

        <label class="demo-field">
          <span>头像 URL</span>
          <input v-model="profileDraft.avatarUrl" type="text" class="demo-input" maxlength="512" placeholder="输入图片链接或选择下方预设" data-demo-avatar-input />
        </label>

        <div class="demo-preset-avatars">
          <button
            v-for="(preset, idx) in PRESET_AVATARS"
            :key="idx"
            type="button"
            class="demo-preset-btn"
            @click="profileDraft.avatarUrl = preset.url"
          >
            {{ preset.label }}
          </button>
          <button type="button" class="demo-preset-btn" @click="profileDraft.avatarUrl = ''">清空</button>
        </div>

        <label class="demo-field">
          <span>个人签名</span>
          <textarea
            v-model="profileDraft.signature"
            class="demo-textarea"
            rows="3"
            maxlength="200"
            placeholder="写一句个性签名..."
            data-demo-signature-input
          />
        </label>

        <div class="demo-modal-foot">
          <button type="button" class="demo-btn" @click="profileModalOpen = false">取消</button>
          <button
            type="button"
            class="demo-btn demo-btn--primary"
            :disabled="savingProfile"
            data-demo-save-profile
            @click="onSaveProfile"
          >
            {{ savingProfile ? '保存中...' : '保存修改' }}
          </button>
        </div>
      </div>
    </div>

    <!-- 宿主 Toast 提示容器（接收 kit 事件并提示） -->
    <div v-if="toasts.length > 0" class="demo-toast-stack">
      <div v-for="t in toasts" :key="t.id" class="demo-toast">{{ t.text }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
// web-demo 主界面：演示 server-demo 登录注册、个人资料（昵称/头像/签名）修改、KitHost 挂载与 Toast 提示
import { onMounted, reactive, ref } from 'vue'
import { defaultKit, KitHost } from '@emkit/vue'
import AuthView from './components/AuthView.vue'
import { fetchMyProfile, loginAccount, registerAccount, renewEasemobToken, updateMyProfile } from './api'
import { getSessionToken, initDemoKit, setAuthTokens, syncOwnInfoToSdk } from './kit-setup'

const AUTH_STORAGE_KEY = 'emkit_web_demo_auth'

interface PersistedAuth {
  offlineMode: boolean
  easemobUserId: string
  appKey: string
  sessionToken: string
  nickname: string
  avatarUrl: string
  signature: string
}

function savePersistedAuth(data: PersistedAuth): void {
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data))
  } catch {
    // 忽略隐私模式下 localStorage 写入失败
  }
}

function loadPersistedAuth(): PersistedAuth | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as PersistedAuth) : null
  } catch {
    return null
  }
}

function clearPersistedAuth(): void {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
  } catch {
    // ignore
  }
}

const PRESET_AVATARS = [
  { label: '翡翠绿', url: 'https://api.dicebear.com/9.x/thumbs/svg?seed=emerald' },
  { label: '琥珀橙', url: 'https://api.dicebear.com/9.x/thumbs/svg?seed=amber' },
  { label: '靛蓝', url: 'https://api.dicebear.com/9.x/thumbs/svg?seed=indigo' },
]

// 读取环境变量中的默认 AppKey，便于在登录/注册页底部展示
const defaultAppKey =
  (import.meta.env.VITE_EASEMOB_APP_KEY as string | undefined) || 'easemob-demo#support-ngi'

// 认证错误提示文案
const authError = ref('')
// 认证表单提交中状态（防重复点击）
const submitting = ref(false)
// 当前已登录的环信用户 ID
const loggedInUser = ref('')
// 是否处于免后端离线预览模式
const offlineMode = ref(false)
// 布局模式：自适应 / 桌面端 / 移动端
const layoutMode = ref<'auto' | 'desktop' | 'mobile'>('auto')
// 主题模式：浅色 / 深色
const themeMode = ref<'light' | 'dark'>('light')

const myProfile = reactive({
  nickname: '',
  avatarUrl: '',
  signature: '',
})
const profileDraft = reactive({
  nickname: '',
  avatarUrl: '',
  signature: '',
})
const profileModalOpen = ref(false)
const savingProfile = ref(false)

interface ToastItem {
  id: number
  text: string
}
const toasts = ref<ToastItem[]>([])
let toastSeq = 0

function pushToast(text: string): void {
  const id = ++toastSeq
  toasts.value.push({ id, text })
  window.setTimeout(() => {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }, 3000)
}

function toggleTheme(): void {
  themeMode.value = themeMode.value === 'light' ? 'dark' : 'light'
}

function openProfileModal(): void {
  profileDraft.nickname = myProfile.nickname || loggedInUser.value
  profileDraft.avatarUrl = myProfile.avatarUrl
  profileDraft.signature = myProfile.signature
  profileModalOpen.value = true
}

async function onSaveProfile(): Promise<void> {
  savingProfile.value = true
  try {
    const next = {
      nickname: profileDraft.nickname.trim() || loggedInUser.value,
      avatarUrl: profileDraft.avatarUrl.trim(),
      signature: profileDraft.signature.trim(),
    }
    if (!offlineMode.value && getSessionToken()) {
      const saved = await updateMyProfile(getSessionToken(), next)
      myProfile.nickname = saved.nickname
      myProfile.avatarUrl = saved.avatarUrl
      myProfile.signature = saved.signature
      await syncOwnInfoToSdk(next)
    } else {
      myProfile.nickname = next.nickname
      myProfile.avatarUrl = next.avatarUrl
      myProfile.signature = next.signature
    }
    // 立即将最新个人昵称与头像写入 UIKit 数据层，确保已打开聊天页的消息气泡实时刷新
    if (loggedInUser.value) {
      defaultKit.upsertUsers([
        {
          userId: loggedInUser.value,
          nickname: myProfile.nickname,
          avatarUrl: myProfile.avatarUrl,
        },
      ])
    }
    profileModalOpen.value = false
    const cached = loadPersistedAuth()
    if (cached) {
      savePersistedAuth({
        ...cached,
        nickname: myProfile.nickname,
        avatarUrl: myProfile.avatarUrl,
        signature: myProfile.signature,
      })
    }
    pushToast('个人资料已保存')
  } catch (err) {
    pushToast(err instanceof Error ? err.message : String(err))
  } finally {
    savingProfile.value = false
  }
}

/** 将服务端英文报错或网络异常统一转换为清晰的中文错误提示 */
function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err)
  const lower = raw.toLowerCase()
  if (lower.includes('username already exists')) {
    return '该用户名已被注册，请直接登录或更换用户名'
  }
  if (lower.includes('invalid username or password')) {
    return '用户名或密码错误，请检查后重试'
  }
  if (lower.includes('username must be')) {
    return '用户名仅支持 1-64 位字母、数字、下划线、点或连字符'
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return '无法连接 AppServer（http://localhost:3000），请确认 server-demo 已启动'
  }
  return raw || '操作失败，请稍后重试'
}

/** 点击忘记密码时给出清晰指引 */
function onForgotPassword(): void {
  pushToast('Demo 环境暂未开放自助找回，请通过 server-demo 重置或注册新账号')
}

/** 通用登录成功收尾逻辑：建立 SDK 会话、同步个人资料并按需写入 localStorage */
async function completeRealLogin(params: {
  easemobUserId: string
  appKey: string
  token: string
  sessionToken: string
  nickname: string
  avatarUrl: string
  signature: string
  rememberMe: boolean
  syncNicknameToSdk?: boolean
}): Promise<void> {
  // 写入内存态令牌并初始化 UIKit
  setAuthTokens(params.token, params.sessionToken)
  initDemoKit({ offlinePreview: false, appKey: params.appKey, toast: pushToast })
  await defaultKit.login(params.easemobUserId)

  // 更新当前用户与个人资料状态
  offlineMode.value = false
  loggedInUser.value = params.easemobUserId
  myProfile.nickname = params.nickname || params.easemobUserId
  myProfile.avatarUrl = params.avatarUrl || ''
  myProfile.signature = params.signature || ''
  // 将当前登录用户资料立即写入数据层，保障自己发出的消息气泡即时展示真实头像与昵称
  defaultKit.upsertUsers([
    {
      userId: params.easemobUserId,
      nickname: myProfile.nickname,
      avatarUrl: myProfile.avatarUrl,
    },
  ])

  // 注册时若填写了昵称，同步写入环信 SDK 自身属性
  if (params.syncNicknameToSdk) {
    await syncOwnInfoToSdk({
      nickname: myProfile.nickname,
      avatarUrl: myProfile.avatarUrl,
      signature: myProfile.signature,
    }).catch(() => {
      // SDK 属性同步失败不阻断登录主流程
    })
  }

  // 根据「保持登录状态」复选框决定是否持久化到 localStorage
  if (params.rememberMe) {
    savePersistedAuth({
      offlineMode: false,
      easemobUserId: params.easemobUserId,
      appKey: params.appKey,
      sessionToken: params.sessionToken,
      nickname: myProfile.nickname,
      avatarUrl: myProfile.avatarUrl,
      signature: myProfile.signature,
    })
  } else {
    clearPersistedAuth()
  }
}

/** 注册并登录一键闭环：注册账号 -> 自动登录 -> 如有昵称则调用 PATCH /api/me 保存 */
async function onRegisterAndLogin(payload: {
  username: string
  password: string
  nickname: string
  rememberMe: boolean
}): Promise<void> {
  authError.value = ''
  submitting.value = true
  try {
    // 第一步：向 server-demo 注册新账号
    await registerAccount(payload.username, payload.password)
    // 第二步：注册成功后自动调用登录换取 sessionToken 与环信 IM Token
    const res = await loginAccount(payload.username, payload.password)

    // 第三步：若用户填写了选填昵称，调用 PATCH /api/me 保存到 AppServer
    let finalNickname = res.nickname || res.easemobUserId
    let finalAvatarUrl = res.avatarUrl || ''
    let finalSignature = res.signature || ''
    const trimmedNickname = payload.nickname.trim()
    if (trimmedNickname) {
      const savedProfile = await updateMyProfile(res.sessionToken, { nickname: trimmedNickname })
      finalNickname = savedProfile.nickname || trimmedNickname
      finalAvatarUrl = savedProfile.avatarUrl || finalAvatarUrl
      finalSignature = savedProfile.signature || finalSignature
    }

    // 第四步：建立环信 SDK 登录态并按需持久化
    await completeRealLogin({
      easemobUserId: res.easemobUserId,
      appKey: res.appKey,
      token: res.token,
      sessionToken: res.sessionToken,
      nickname: finalNickname,
      avatarUrl: finalAvatarUrl,
      signature: finalSignature,
      rememberMe: payload.rememberMe,
      syncNicknameToSdk: Boolean(trimmedNickname),
    })
    pushToast(`注册并登录成功：${myProfile.nickname}`)
  } catch (err) {
    authError.value = formatAuthError(err)
  } finally {
    submitting.value = false
  }
}

/** 标准账号密码登录流程 */
async function onLogin(payload: {
  username: string
  password: string
  rememberMe: boolean
}): Promise<void> {
  authError.value = ''
  submitting.value = true
  try {
    const res = await loginAccount(payload.username, payload.password)
    await completeRealLogin({
      easemobUserId: res.easemobUserId,
      appKey: res.appKey,
      token: res.token,
      sessionToken: res.sessionToken,
      nickname: res.nickname || res.easemobUserId,
      avatarUrl: res.avatarUrl || '',
      signature: res.signature || '',
      rememberMe: payload.rememberMe,
    })
    pushToast(`登录成功：${myProfile.nickname}`)
  } catch (err) {
    authError.value = formatAuthError(err)
  } finally {
    submitting.value = false
  }
}

async function onEnterOfflinePreview(): Promise<void> {
  initDemoKit({ offlinePreview: true, toast: pushToast })
  await defaultKit.login('demo_user')
  offlineMode.value = true
  loggedInUser.value = 'demo_user'
  myProfile.nickname = '演示用户'
  myProfile.avatarUrl = ''
  myProfile.signature = '环信 UIKit 5.x 体验中'
  // 将离线演示用户资料写入数据层
  defaultKit.upsertUsers([
    {
      userId: 'demo_user',
      nickname: myProfile.nickname,
      avatarUrl: myProfile.avatarUrl,
    },
  ])
  savePersistedAuth({
    offlineMode: true,
    easemobUserId: 'demo_user',
    appKey: '',
    sessionToken: '',
    nickname: myProfile.nickname,
    avatarUrl: myProfile.avatarUrl,
    signature: myProfile.signature,
  })
  pushToast('已进入离线预览模式')
}

async function onLogout(): Promise<void> {
  clearPersistedAuth()
  await defaultKit.logout()
  loggedInUser.value = ''
  offlineMode.value = false
  myProfile.nickname = ''
  myProfile.avatarUrl = ''
  myProfile.signature = ''
  pushToast('已退出登录')
}

/** 网页刷新时自动从 localStorage 恢复登录态（真实模式自动向 server-demo 续签 IM Token） */
onMounted(async () => {
  const saved = loadPersistedAuth()
  if (!saved || !saved.easemobUserId) return
  if (saved.offlineMode) {
    initDemoKit({ offlinePreview: true, toast: pushToast })
    await defaultKit.login(saved.easemobUserId)
    offlineMode.value = true
    loggedInUser.value = saved.easemobUserId
    myProfile.nickname = saved.nickname || saved.easemobUserId
    myProfile.avatarUrl = saved.avatarUrl || ''
    myProfile.signature = saved.signature || ''
    // 恢复离线登录态时同步将当前用户资料写入数据层
    defaultKit.upsertUsers([
      {
        userId: saved.easemobUserId,
        nickname: myProfile.nickname,
        avatarUrl: myProfile.avatarUrl,
      },
    ])
    return
  }
  if (!saved.sessionToken) return
  submitting.value = true
  try {
    const [profile, renewed] = await Promise.all([
      fetchMyProfile(saved.sessionToken),
      renewEasemobToken(saved.sessionToken),
    ])
    setAuthTokens(renewed.token, saved.sessionToken)
    initDemoKit({ offlinePreview: false, appKey: saved.appKey, toast: pushToast })
    await defaultKit.login(profile.easemobUserId)
    offlineMode.value = false
    loggedInUser.value = profile.easemobUserId
    myProfile.nickname = profile.nickname || profile.easemobUserId
    myProfile.avatarUrl = profile.avatarUrl || ''
    myProfile.signature = profile.signature || ''
    // 刷新恢复真实登录态后同步写入数据层，确保消息气泡与标题栏立刻渲染头像与昵称
    defaultKit.upsertUsers([
      {
        userId: profile.easemobUserId,
        nickname: myProfile.nickname,
        avatarUrl: myProfile.avatarUrl,
      },
    ])
  } catch {
    // sessionToken 已失效或服务不可用时清理缓存，回到登录页
    clearPersistedAuth()
  } finally {
    submitting.value = false
  }
})
</script>

<style>
* {
  box-sizing: border-box;
}
html,
body,
#app {
  margin: 0;
  height: 100%;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
  background: #f2f5f4;
  color: #16201e;
}
.demo-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.demo-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 18px;
  background: #ffffff;
  border-bottom: 1px solid #d8dedb;
}
.demo-brand {
  display: flex;
  align-items: center;
  gap: 10px;
}
.demo-user-pill {
  padding: 3px 11px;
  border: none;
  border-radius: 999px;
  background: #d9ece8;
  color: #0e8a78;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.demo-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}
.demo-select,
.demo-btn {
  padding: 6px 12px;
  border: 1px solid #d8dedb;
  border-radius: 8px;
  background: #ffffff;
  color: #16201e;
  font-size: 13px;
  cursor: pointer;
}
.demo-btn--primary {
  border-color: #0e8a78;
  background: #0e8a78;
  color: #ffffff;
  font-weight: 600;
}
.demo-btn--soft {
  width: 100%;
  background: #edf3f1;
  color: #0e8a78;
  border-color: #d9ece8;
  font-weight: 600;
}
.demo-btn--danger {
  color: #e5484d;
  border-color: #f3c6c8;
}
.demo-input,
.demo-textarea {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid #d8dedb;
  border-radius: 8px;
  font-size: 14px;
  font-family: inherit;
}
.demo-kit-stage {
  flex: 1;
  min-height: 0;
}
.demo-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1500;
  background: rgba(16, 28, 25, 0.42);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}
.demo-modal-card {
  width: 100%;
  max-width: 420px;
  background: #ffffff;
  border-radius: 14px;
  padding: 20px;
  box-shadow: 0 16px 40px rgba(16, 36, 32, 0.22);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.demo-modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.demo-modal-head h3 {
  margin: 0;
  font-size: 16px;
}
.demo-modal-close {
  border: none;
  background: transparent;
  font-size: 20px;
  cursor: pointer;
  color: #7e8c88;
}
.demo-profile-preview {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  background: #f2f5f4;
}
.demo-av-preview,
.demo-av-preview-img {
  width: 48px;
  height: 48px;
  border-radius: 10px;
  flex-shrink: 0;
}
.demo-av-preview {
  background: #0e8a78;
  color: #ffffff;
  display: grid;
  place-items: center;
  font-size: 18px;
  font-weight: 700;
}
.demo-av-preview-img {
  object-fit: cover;
}
.demo-preview-name {
  font-size: 15px;
  font-weight: 600;
}
.demo-preview-id {
  font-size: 12px;
  color: #7e8c88;
}
.demo-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 12.5px;
  color: #5a6663;
}
.demo-preset-avatars {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.demo-preset-btn {
  padding: 4px 10px;
  border: 1px solid #d8dedb;
  border-radius: 999px;
  background: #f2f5f4;
  color: #16201e;
  font-size: 11.5px;
  cursor: pointer;
}
.demo-modal-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 6px;
}
.demo-toast-stack {
  position: fixed;
  right: 18px;
  bottom: 18px;
  z-index: 2000;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.demo-toast {
  padding: 10px 14px;
  border-radius: 10px;
  background: #16201e;
  color: #ffffff;
  font-size: 13px;
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
}
</style>
