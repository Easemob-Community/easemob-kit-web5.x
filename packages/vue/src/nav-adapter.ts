// @emkit/vue 导航适配层：
// 遵循 AGENTS.md 约定：
// 1. 系统返回（popstate / 导航栏返回）识别为 back 只在适配层做这一处；
// 2. 只有 kit 页面处于栈顶时才消费 popstate；
// 3. 支持宿主传入 vue-router 风格路由实例（同步目的地 URL / 浏览器前进后退），未传入时使用 kit 自管栈；
// 4. 同时支持通过 presentActions 驱动全局动作弹窗状态。

import { reactive } from 'vue'
import type { NavAdapter, PageDescriptor, PageResult, EmAction, PageContext } from '@emkit/core'

/** 宿主路由最小抽象接口（兼容 vue-router Router，避免强依赖 vue-router 包） */
export interface VueRouterLike {
  push(to: string | { path: string; query?: Record<string, string> }): unknown
  back(): void
  currentRoute?: { value?: { fullPath?: string; path?: string } }
}

/** 栈内单帧页面描述 */
export interface PageFrame {
  id: string
  descriptor: PageDescriptor
  /** 页面正常完成时调用，交回 ok(value) */
  complete: (value: unknown) => void
  /** 页面被弹出或点击返回时调用，交回 back */
  back: () => void
}

/** 全局动作菜单呈现状态 */
export interface ActiveActionSheet {
  actions: readonly EmAction[]
  ctx: PageContext
  payload?: unknown
}

/** Vue 导航适配层响应式状态 */
export interface VueNavState {
  frames: PageFrame[]
  actionSheet: ActiveActionSheet | null
}

/** Vue 导航适配层接口 */
export interface VueNavAdapter extends NavAdapter {
  readonly state: VueNavState
  readonly router?: VueRouterLike
  /** 安装浏览器 popstate 监听（在 KitHost 挂载时调用） */
  installPopstate(): void
  /** 卸载浏览器 popstate 监听（在 KitHost 卸载时调用） */
  uninstallPopstate(): void
  /** 关闭当前打开的动作菜单 */
  dismissActions(): void
}

let frameSeq = 0

/** 创建 Vue 导航适配层；可选传入宿主的 vue-router 实例 */
export function createVueNavAdapter(options: { router?: VueRouterLike } = {}): VueNavAdapter {
  const { router } = options
  const state: VueNavState = reactive({
    frames: [],
    actionSheet: null,
  })

  function topFrame(): PageFrame | undefined {
    return state.frames[state.frames.length - 1]
  }

  /** 仅当 kit 页面处于栈顶时消费浏览器后退事件，并转换为 back 结果 */
  function handlePopstate(): void {
    const top = topFrame()
    if (!top) return
    if (typeof window !== 'undefined' && !router) {
      window.history.pushState({ emkitFrame: top.id }, '')
    }
    top.back()
  }

  const adapter: VueNavAdapter = {
    get state() {
      return state
    },
    router,

    push<T>(descriptor: PageDescriptor): Promise<PageResult<T>> {
      return new Promise<PageResult<T>>((resolve) => {
        const id = `emk-frame-${++frameSeq}`
        let settled = false

        const settle = (result: PageResult<T>) => {
          if (settled) return
          settled = true
          const idx = state.frames.findIndex((f) => f.id === id)
          if (idx !== -1) state.frames.splice(idx, 1)
          resolve(result)
        }

        const frame: PageFrame = {
          id,
          descriptor,
          complete(value: unknown) {
            settle({ kind: 'ok', value: value as T })
          },
          back() {
            settle({ kind: 'back' })
          },
        }

        state.frames.push(frame)

        // 若接入了宿主路由且描述符声明了 path，同步推进路由 URL
        if (router && descriptor.path) {
          void router.push(descriptor.path)
        } else if (typeof window !== 'undefined' && !router) {
          window.history.pushState({ emkitFrame: id }, '')
        }
      })
    },

    popToBase() {
      // 流程结束时一次性清空栈内页面（未决页面视为静默清理，避免悬空）
      state.frames.splice(0, state.frames.length)
      state.actionSheet = null
    },

    back() {
      const top = topFrame()
      if (top) {
        top.back()
      } else if (router) {
        router.back()
      }
    },

    getCurrentPage() {
      const top = topFrame()
      return {
        frame: top?.descriptor ?? null,
        router: router ?? null,
      }
    },

    presentActions(actions: readonly EmAction[], ctx: PageContext, payload?: unknown) {
      state.actionSheet = { actions, ctx, payload }
    },

    dismissActions() {
      state.actionSheet = null
    },

    installPopstate() {
      if (typeof window !== 'undefined') {
        window.addEventListener('popstate', handlePopstate)
      }
    },

    uninstallPopstate() {
      if (typeof window !== 'undefined') {
        window.removeEventListener('popstate', handlePopstate)
      }
    },
  }

  return adapter
}
