// web-demo 的 emkit 接入配置：
// 1. 由 demo 负责初始化环信 5.x SDK（easemob-websdk）；
// 2. 通过 defaultKit.setup(client, { tokenProvider }) 接入 UIKit；
// 3. 真实登录模式下 contact.searchUser 对接 server-demo 真模糊搜索；
// 4. 离线预览模式预置演示好友、群聊与会话，便于免服务端直接体验全部桌面 UI。

import {
  ChatClient,
  ChatManager,
  ContactManager,
  GroupManager,
  PushManager,
  UserInfoManager,
} from 'easemob-websdk'
import {
  ActionListIds,
  ConversationType,
  defaultKit,
  EventNames,
  FlowNames,
  MessageDirection,
  MessageStatus,
  MessageType,
  Ops,
  registerVuePages,
  type Message,
  type SdkClientLike,
} from '@emkit/vue'
import { createReactionPlugin } from '@emkit/plugin-reaction'
import { createThreadPlugin } from '@emkit/plugin-thread'
import { createTranslatePlugin } from '@emkit/plugin-translate'
import { renewEasemobToken, reportMessageOnServer, searchUsersOnServer } from './api'
import LocationBubble from './components/LocationBubble.vue'

/** 全局 Toast 回调，由 App.vue 注入 */
export type ToastFn = (text: string) => void

let currentSessionToken = ''
let cachedImToken = ''
let sdkClientInstance: SdkClientLike | null = null

/** 离线预览模式下的演示用户池 */
const OFFLINE_DEMO_USERS = [
  { userId: 'alice', nickname: 'Alice（演示好友）', avatarUrl: '' },
  { userId: 'bob', nickname: 'Bob（研发同事）', avatarUrl: '' },
  { userId: 'charlie', nickname: 'Charlie（产品经理）', avatarUrl: '' },
]

/** 写入当前 App 登录态与初始 IM Token，供 tokenProvider 登录与续期使用 */
export function setAuthTokens(imToken: string, sessionToken: string): void {
  cachedImToken = imToken
  currentSessionToken = sessionToken
}

/** 读取当前 AppSessionToken（供 App.vue 修改个人资料使用） */
export function getSessionToken(): string {
  return currentSessionToken
}

/** 获取或初始化真实环信 Web SDK 5.x 客户端 */
export function ensureSdkClient(appKeyOverride?: string): SdkClientLike {
  if (sdkClientInstance) return sdkClientInstance
  const appKey =
    appKeyOverride ||
    (import.meta.env.VITE_EASEMOB_APP_KEY as string | undefined) ||
    'easemob-demo#support-ngi'

  const client = ChatClient.init({
    appKey,
    // 登录后自动同步会话、好友与群组快照，并开启用户资料同步，确保通讯录展示真实好友昵称与头像
    enableSyncData: ['conversation', 'contact', 'group'],
    enableUserInfoSync: true,
    managers: [ChatManager, ContactManager, GroupManager, UserInfoManager, PushManager],
  })
  sdkClientInstance = client as unknown as SdkClientLike
  return sdkClientInstance
}

/** 将个人昵称、头像与签名同步更新到环信 SDK 用户属性（真实登录模式下调用） */
export async function syncOwnInfoToSdk(profile: {
  nickname: string
  avatarUrl: string
  signature: string
}): Promise<void> {
  const client = sdkClientInstance as
    | { userInfoManager?: { updateOwnInfo?: (p: Record<string, string>) => Promise<unknown> } }
    | null
  if (!client?.userInfoManager?.updateOwnInfo) return
  try {
    await client.userInfoManager.updateOwnInfo({
      nickname: profile.nickname,
      avatarUrl: profile.avatarUrl,
      sign: profile.signature,
    })
  } catch {
    // 环信侧用户属性同步失败不阻塞本地 server-demo 保存
  }
}

/** 初始化 emkit 并绑定 demo 扩展点（支持真实 SDK 模式与无服务器离线预览模式） */
export function initDemoKit(options: { offlinePreview?: boolean; appKey?: string; toast: ToastFn }): void {
  const { offlinePreview = false, appKey, toast } = options

  defaultKit.reset()
  registerVuePages(defaultKit)

  const client = offlinePreview ? null : ensureSdkClient(appKey)
  defaultKit.setup(client, {
    // 离线预览模式下提供演示用户资料，真实登录模式下由 UIKit 自动回退至 SDK userInfoManager
    profileProvider: offlinePreview
      ? async (userIds) => OFFLINE_DEMO_USERS.filter((u) => userIds.includes(u.userId))
      : undefined,
    async tokenProvider() {
      // 首次登录优先使用 /api/login 下发的 token，后续过期时自动向 server-demo 续签
      if (cachedImToken) {
        const token = cachedImToken
        cachedImToken = ''
        return token
      }
      if (!currentSessionToken) {
        throw new Error('缺少 App 登录态，请重新登录')
      }
      const renewed = await renewEasemobToken(currentSessionToken)
      return renewed.token
    },
    // 显式注入二期 3 个独立外部插件：表情回应、群话题与消息翻译
    plugins: [
      createReactionPlugin(),
      createThreadPlugin(),
      createTranslatePlugin({
        defaultTargetLang: 'zh-Hans',
        // 优先尝试调用环信 SDK 原生翻译；若测试 AppKey 未开通翻译服务，则优雅回退为示例译文
        async translateProvider(text: string, targetLang: string, message: Message): Promise<string> {
          const chatMgr = (
            client as {
              chatManager?: {
                translateMessage?: (opts: {
                  message: unknown
                  targetLanguages: string[]
                }) => Promise<{ translations?: Array<{ text: string; to: string }> }>
              }
            } | null
          )?.chatManager
          if (!offlinePreview && chatMgr?.translateMessage) {
            try {
              const res = await chatMgr.translateMessage({
                message: {
                  id: message.messageId,
                  type: 'txt',
                  msg: text,
                  from: message.from,
                  to: message.to,
                },
                targetLanguages: [targetLang],
              })
              const translated = res?.translations?.[0]?.text
              if (translated) return translated
            } catch (err) {
              // 测试环境 AppKey 未开通翻译服务时，在控制台打印提示并回退至演示译文
              console.info(
                '[web-demo] 当前 AppKey 未开通环信原生翻译服务，已自动回退至示例译文以便体验译文卡片：',
                err
              )
            }
          } else if (offlinePreview) {
            console.info('[web-demo] 离线预览模式下已使用示例译文演示译文卡片效果')
          }
          // 构造清晰的演示译文，帮助开发者直观验证译文卡片与收起交互
          return `[示例译文 · ${targetLang}] ${text}`
        },
      }),
    ],
  })

  // 演示 1：Web 端移除拍照（camera）、保留图片/视频/文件，并通过 actions.extend 追加自定义按钮
  defaultKit.actions.extend(ActionListIds.composerPlus, (defaults) => [
    ...defaults
      .filter((a) => a.id !== 'camera')
      .map((a) => (a.id === 'image' ? { ...a, label: '图片' } : a)),
    {
      id: 'demo.redPacket',
      label: '红包',
      perform() {
        toast('点击了自定义按钮：红包')
      },
    },
    {
      id: 'demo.poll',
      label: '投票',
      perform() {
        toast('点击了自定义按钮：投票')
      },
    },
    {
      id: 'demo.favorite',
      label: '收藏',
      perform() {
        toast('点击了自定义按钮：收藏')
      },
    },
  ])

  // 演示 1b：位置消息通过 beforeSend/afterReceive 写入 ext.thumbnailUrl，并用 registerRenderer 实现收发双端统一地图卡片渲染
  const buildMockMapUrl = (lat: number, lng: number, name = '') =>
    `http://localhost:3000/api/mock-map?lat=${lat}&lng=${lng}&name=${encodeURIComponent(name)}`

  defaultKit.messages.beforeSend((msg) => {
    if (msg.type === MessageType.Location && msg.location && !msg.ext?.thumbnailUrl) {
      return {
        ...msg,
        ext: {
          ...msg.ext,
          thumbnailUrl: buildMockMapUrl(msg.location.latitude, msg.location.longitude, msg.location.name ?? ''),
        },
      }
    }
    return msg
  })
  defaultKit.messages.afterReceive((msg) => {
    if (msg.type === MessageType.Location && msg.location && !msg.ext?.thumbnailUrl) {
      return {
        ...msg,
        ext: {
          ...msg.ext,
          thumbnailUrl: buildMockMapUrl(msg.location.latitude, msg.location.longitude, msg.location.name ?? ''),
        },
      }
    }
    return msg
  })
  defaultKit.messages.registerRenderer(MessageType.Location, LocationBubble)
  // 使用 intercept 拦截 location.view（避免与内置插件 builtin.location 的 override 所有权冲突）
  defaultKit.intercept(Ops.locationView, async ({ location }) => {
    toast(`查看位置：${location.name ?? '位置'} (${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)})`)
  })

  // 演示 2：监听 kit 各类事件并由宿主负责提示（kit 自身不弹 toast）
  defaultKit.events.on(EventNames.featureUnavailable, (payload) => {
    const feat = (payload as { feature?: string } | undefined)?.feature
    toast(`下期见（功能暂未开放：${feat ?? 'unknown'}）`)
  })
  defaultKit.events.on(EventNames.featureCustom, (payload) => {
    // 仅对显式携带 feature 的宿主自定义扩展弹提示，避免插件内部 actionId 通信误弹 Toast
    const feat = (payload as { feature?: string } | undefined)?.feature
    if (feat) {
      toast(`宿主自定义扩展已触发：${feat}`)
    }
  })
  defaultKit.events.on(EventNames.feedback, (payload) => {
    const msg = (payload as { message?: string } | undefined)?.message
    if (msg) toast(msg)
  })
  defaultKit.events.on(EventNames.connectionChanged, (payload) => {
    const state = (payload as { state?: string } | undefined)?.state
    if (state) toast(`连接状态：${state}`)
  })
  defaultKit.events.on(EventNames.flowCompleted, (payload) => {
    const p = payload as { flow?: string } | undefined
    if (p?.flow === FlowNames.contactAddFlow) {
      toast('好友申请已发送')
    } else if (p?.flow === FlowNames.groupCreateFlow) {
      toast('群聊创建成功')
    }
  })

  // 演示 3：真模糊搜索——真实登录模式查 server-demo SQLite，离线模式过滤本地演示用户
  defaultKit.override(Ops.contactSearchUser, async (input) => {
    const kw = input.keyword.trim()
    if (!kw) return { items: [] }
    if (!offlinePreview && currentSessionToken) {
      const users = await searchUsersOnServer(currentSessionToken, kw)
      return {
        items: users.map((u) => ({
          userId: u.userId,
          nickname: u.nickname || u.username,
          avatarUrl: u.avatarUrl || undefined,
        })),
      }
    }
    const lower = kw.toLowerCase()
    const matched = OFFLINE_DEMO_USERS.filter(
      (u) => u.userId.toLowerCase().includes(lower) || u.nickname.toLowerCase().includes(lower)
    )
    return { items: matched }
  })

  // 演示 4：消息举报分层边界——环信 5.x 不支持客户端举报，由 demo 通过 override 对接业务 AppServer
  defaultKit.override(Ops.messageReport, async (input) => {
    // 从数据层读取被举报消息快照，补齐所属会话 ID 与会话类型
    const snapshot = defaultKit.getMessageSnapshot(input.messageId)
    const conversationId = snapshot?.conversationId ?? ''
    const conversationType = snapshot?.conversationType ?? ConversationType.Single
    const reason = input.reason ?? ''

    // 离线预览模式不发起网络请求，直接给出本地反馈提示
    if (offlinePreview) {
      defaultKit.events.emit(EventNames.feedback, {
        kind: 'success',
        messageKey: 'message.report.submitted',
        message: '举报已提交至业务服务端',
      })
      return
    }

    // 真实登录模式校验 AppSessionToken 后请求 server-demo POST /api/messages/report
    if (!currentSessionToken) {
      defaultKit.events.emit(EventNames.feedback, {
        kind: 'error',
        messageKey: 'message.report.failed',
        message: '提交举报失败：缺少 App 登录态，请重新登录',
      })
      throw new Error('缺少 App 登录态，请重新登录')
    }

    try {
      await reportMessageOnServer(currentSessionToken, {
        messageId: input.messageId,
        conversationId,
        conversationType,
        tag: input.tag,
        reason,
      })
      // 业务服务端落盘成功后，通过标准 feedback 事件通知宿主展示成功提示
      defaultKit.events.emit(EventNames.feedback, {
        kind: 'success',
        messageKey: 'message.report.submitted',
        message: '举报已提交至业务服务端',
      })
    } catch (err) {
      // 网络或服务端异常时向宿主上报错误反馈，再向上抛出给流程层
      const raw = err instanceof Error ? err.message : String(err ?? '')
      defaultKit.events.emit(EventNames.feedback, {
        kind: 'error',
        messageKey: 'message.report.failed',
        message: raw ? `提交举报失败：${raw}` : '提交举报失败，请稍后重试',
      })
      throw err
    }
  })

  // 离线预览模式：预置演示会话、好友与群聊，方便免 server-demo 直接体验完整桌面交互
  if (offlinePreview) {
    const now = Date.now()
    defaultKit.override(Ops.contactLoadList, async () => ({
      items: OFFLINE_DEMO_USERS,
    }))
    defaultKit.override(Ops.groupLoadJoined, async () => ({
      items: [
        {
          groupId: 'group_dev',
          name: 'UIKit 5.x 研发群',
          description: '环信 UIKit 5.x 六端联合研发群',
          ownerId: 'demo_user',
          memberCount: 4,
        },
      ],
    }))
    defaultKit.override(Ops.conversationLoadList, async () => ({
      items: [
        {
          conversationId: 'alice',
          type: ConversationType.Single,
          unreadCount: 2,
          lastMessageAt: now - 10000,
          isPinned: true,
          isMuted: false,
          name: 'Alice（演示好友）',
          lastMessage: {
            messageId: 'demo_m1',
            localId: 'demo_m1',
            conversationId: 'alice',
            conversationType: ConversationType.Single,
            from: 'alice',
            to: 'demo_user',
            type: MessageType.Text,
            text: '欢迎体验环信 UIKit 5.x（@emkit/vue）！',
            timestamp: now - 10000,
            localTimestamp: now - 10000,
            status: MessageStatus.Received,
            direction: MessageDirection.Receive,
            ext: {},
          },
        },
        {
          conversationId: 'group_dev',
          type: ConversationType.Group,
          unreadCount: 0,
          lastMessageAt: now - 60000,
          isPinned: false,
          isMuted: false,
          name: 'UIKit 5.x 研发群',
        },
      ],
    }))
  }
}
