// @emkit/core 核心引擎单元测试：覆盖 Op 拦截链、流程会话表、插件冲突与版本校验、动作列表与内置插件。

import { describe, it, expect, beforeEach } from 'vitest'
import {
  createKit,
  Ops,
  Intents,
  FlowNames,
  PageIds,
  EventNames,
  ActionListIds,
  ComposerPlusActions,
  StepResult,
  pageOk,
  pageBack,
  satisfiesRange,
  EmCancelError,
  EXAMPLE_LOCATION,
  type NavAdapter,
  type PageDescriptor,
  type PageResult,
  type EmPlugin,
  type Kit,
} from '../index'

/** 构造可编程的模拟导航适配层，用于驱动步骤页面返回 ok 或 back */
function createMockNavAdapter(
  handler: (desc: PageDescriptor) => PageResult<unknown>
): NavAdapter & { pushed: PageDescriptor[]; poppedCount: number } {
  const pushed: PageDescriptor[] = []
  let poppedCount = 0
  return {
    pushed,
    get poppedCount() {
      return poppedCount
    },
    async push<T>(descriptor: PageDescriptor): Promise<PageResult<T>> {
      pushed.push(descriptor)
      return handler(descriptor) as PageResult<T>
    },
    popToBase() {
      poppedCount += 1
    },
    getCurrentPage() {
      return pushed[pushed.length - 1] ?? null
    },
  }
}

describe('@emkit/core 核心引擎', () => {
  let kit: Kit

  beforeEach(() => {
    kit = createKit()
    kit.setup(null)
  })

  it('setup 后全部一期流程步骤校验通过且内置插件已加载', () => {
    expect(kit.loadedPlugins.has('builtin.location')).toBe(true)
    expect(kit.loadedPlugins.has('builtin.contact')).toBe(true)
    expect(kit.loadedPlugins.has('builtin.media')).toBe(true)
    expect(kit.loadedPlugins.has('builtin.voice')).toBe(true)
    expect(kit.loadedPlugins.has('builtin.dialog')).toBe(true)
    expect(kit.flows.has(FlowNames.contactAddFlow)).toBe(true)
    expect(kit.flows.has(FlowNames.groupCreateFlow)).toBe(true)
    expect(kit.flows.has(FlowNames.messageSendLocationFlow)).toBe(true)
  })

  it('Op 支持洋葱式 intercept、override 与 on 观察监听', async () => {
    const trace: string[] = []

    // 观察监听
    kit.on(Ops.contactSearchUser, (input, output) => {
      trace.push(`on:${input.keyword}:${output.items.length}`)
    })

    // 外层拦截器：修改输入与输出
    kit.intercept(Ops.contactSearchUser, async (input, next) => {
      trace.push(`before:${input.keyword}`)
      const res = await next({ keyword: input.keyword.trim().toLowerCase() })
      trace.push(`after:${res.items.length}`)
      return {
        items: res.items.map((u) => ({ ...u, nickname: `vip_${u.userId}` })),
      }
    })

    const res = await kit.run(Ops.contactSearchUser, { keyword: '  Alice  ' })
    expect(res.items).toEqual([{ userId: 'alice', nickname: 'vip_alice' }])
    expect(trace).toEqual(['before:  Alice  ', 'after:1', 'on:alice:1'])

    // override 替换实现（已有外层 intercept 仍按洋葱模型包裹在外层）
    kit.override(Ops.contactSearchUser, async () => ({
      items: [{ userId: 'bob', nickname: 'Bob' }],
    }))
    const overridden = await kit.run(Ops.contactSearchUser, { keyword: 'anything' })
    expect(overridden.items).toEqual([{ userId: 'bob', nickname: 'vip_bob' }])
  })

  it('Flow 支持正常完成、back 保留草稿、cancel 取消以及结束后清理会话表', async () => {
    let composeCalls = 0
    const nav = createMockNavAdapter((desc) => {
      if (desc.type === PageIds.requestCompose) {
        composeCalls += 1
        return pageOk({ reason: '你好，我是测试用户' })
      }
      return pageBack()
    })
    kit.setAdapter(nav)

    const completedEvents: unknown[] = []
    kit.events.on(EventNames.flowCompleted, (payload) => completedEvents.push(payload))

    const sent: Array<{ userId: string; reason?: string }> = []
    kit.override(Ops.contactSendRequest, async (input) => {
      sent.push(input)
    })

    const outcome = await kit.runFlow(FlowNames.contactAddFlow, { userId: 'peer_1' })
    expect(outcome.kind).toBe('completed')
    expect(composeCalls).toBe(1)
    expect(sent).toEqual([{ userId: 'peer_1', reason: '你好，我是测试用户' }])
    // 流程结束后会话表已清空，且触发 popToBase 与 flow.completed 事件
    expect(kit.sessions.size).toBe(0)
    expect(nav.poppedCount).toBe(1)
    expect(completedEvents.length).toBe(1)

    // 第一步返回 back 时流程取消并触发 flow.cancelled
    const cancelNav = createMockNavAdapter(() => pageBack())
    kit.setAdapter(cancelNav)
    const cancelledEvents: unknown[] = []
    kit.events.on(EventNames.flowCancelled, (payload) => cancelledEvents.push(payload))

    const cancelled = await kit.runFlow(FlowNames.contactAddFlow, { userId: 'peer_2' })
    expect(cancelled.kind).toBe('cancelled')
    expect(kit.sessions.size).toBe(0)
    expect(cancelledEvents.length).toBe(1)
  })

  it('Flow 步骤编辑（insertBefore / remove）在找不到 stepId 时直接报错', () => {
    expect(() =>
      kit.flows.insertBefore(FlowNames.contactAddFlow, 'notExistStep', {
        id: 'extra',
        async run() {
          return StepResult.ok({})
        },
      })
    ).toThrow(/not found/)
  })

  it('插件支持版本范围校验、依赖检查、冲突检测与 replaces 豁免', () => {
    expect(satisfiesRange('0.1.0', '^0.1.0')).toBe(true)
    expect(satisfiesRange('0.1.0', '>=0.2.0')).toBe(false)

    // 版本不满足时报错
    const badVersionKit = createKit()
    const incompatiblePlugin: EmPlugin = {
      id: 'plugin.future',
      version: '1.0.0',
      requires: { kit: '>=1.0.0' },
      install() {},
    }
    expect(() => badVersionKit.setup(null, { plugins: [incompatiblePlugin] })).toThrow()

    // 缺少依赖插件时报错
    const missingDepKit = createKit()
    const needDepPlugin: EmPlugin = {
      id: 'plugin.need-dep',
      version: '0.1.0',
      requires: { plugins: ['plugin.nonexistent'] },
      install() {},
    }
    expect(() => missingDepKit.setup(null, { plugins: [needDepPlugin] })).toThrow()

    // 两个第三方插件同时替换同一操作且未声明 replaces 时冲突报错
    const conflictKit = createKit()
    const pluginA: EmPlugin = {
      id: 'plugin.mapA',
      version: '0.1.0',
      replaces: ['builtin.location'],
      install(api) {
        api.ops.override(Ops.locationPick, async () => ({
          location: { latitude: 1, longitude: 2, name: 'A' },
        }))
      },
    }
    const pluginB: EmPlugin = {
      id: 'plugin.mapB',
      version: '0.1.0',
      replaces: ['builtin.location'],
      install(api) {
        api.ops.override(Ops.locationPick, async () => ({
          location: { latitude: 3, longitude: 4, name: 'B' },
        }))
      },
    }
    expect(() => conflictKit.setup(null, { plugins: [pluginA, pluginB] })).toThrow(/conflict|冲突|plugin\.mapA/i)

    // 声明 replaces 后豁免冲突，后者生效
    const resolvedKit = createKit()
    const pluginBWithReplace: EmPlugin = {
      ...pluginB,
      replaces: ['builtin.location', 'plugin.mapA'],
    }
    resolvedKit.setup(null, { plugins: [pluginA, pluginBWithReplace] })
    return resolvedKit.run(Ops.locationPick, undefined as unknown as void).then((out) => {
      expect(out.location.name).toBe('B')
    })
  })

  it('内置位置插件：无头模式返回示例位置，location.view 发出 feature.custom 事件', async () => {
    const picked = await kit.run(Ops.locationPick, undefined as unknown as void)
    expect(picked.location).toEqual(EXAMPLE_LOCATION)

    const customEvents: unknown[] = []
    kit.events.on(EventNames.featureCustom, (payload) => customEvents.push(payload))
    await kit.run(Ops.locationView, { location: EXAMPLE_LOCATION, messageId: 'm_1' })
    expect(customEvents.length).toBe(1)
  })

  it('加号面板默认 9 个按钮，支持 actions.extend 扩展，后续期入口点击发 feature.unavailable', async () => {
    const defaults = kit.actions.get(ActionListIds.composerPlus)
    expect(defaults.length).toBe(9)

    // 后续期入口：语音通话触发 feature.unavailable
    const unavailable: unknown[] = []
    kit.events.on(EventNames.featureUnavailable, (payload) => unavailable.push(payload))
    const callAudio = defaults.find((a) => a.id === ComposerPlusActions.callAudio)
    expect(callAudio).toBeDefined()
    await callAudio?.perform()
    expect(unavailable.length).toBe(1)

    // 宿主追加自定义按钮并改写内置按钮文案，不报插件冲突
    kit.actions.extend(ActionListIds.composerPlus, (list) => [
      ...list.map((a) => (a.id === ComposerPlusActions.image ? { ...a, label: '图片' } : a)),
      { id: 'custom.redPacket', label: '红包', perform() {} },
    ])
    const extended = kit.actions.get(ActionListIds.composerPlus)
    expect(extended.length).toBe(10)
    expect(extended.find((a) => a.id === ComposerPlusActions.image)?.label).toBe('图片')
    expect(extended[9].id).toBe('custom.redPacket')
  })

  it('intents.bind 可改绑意图处理器', async () => {
    const calls: string[] = []
    kit.intents.bind(Intents.conversationTap, (payload) => {
      calls.push(`${payload.type}:${payload.conversationId}`)
    })
    await kit.intents.emit(Intents.conversationTap, {
      conversationId: 'peer_9',
      type: 'single' as never,
    })
    expect(calls).toEqual(['single:peer_9'])
  })

  it('beforeSend 返回 null 时取消发送并抛出 EmCancelError', async () => {
    kit.messages.beforeSend(() => null)
    await expect(
      kit.run(Ops.messageSend, {
        message: {
          messageId: '',
          localId: '',
          conversationId: 'u2',
          conversationType: 'single' as never,
          from: 'u1',
          to: 'u2',
          type: 'text' as never,
          text: 'blocked',
          timestamp: Date.now(),
          localTimestamp: Date.now(),
          status: 'sending' as never,
          direction: 'send' as never,
          ext: {},
        },
      })
    ).rejects.toBeInstanceOf(EmCancelError)
  })
})
