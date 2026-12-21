// web-demo 与 server-demo 的 HTTP 通信层（仅存在于 demo 层，kit 不依赖 AppServer）。

/** 用户资料结构 */
export interface ServerUserProfile {
  userId: string
  username: string
  easemobUserId: string
  nickname: string
  avatarUrl: string
  signature: string
}

/** AppServer 登录响应 */
export interface LoginResponse {
  username: string
  easemobUserId: string
  nickname: string
  avatarUrl: string
  signature: string
  agoraUid: number
  appKey: string
  token: string
  expiresIn: number
  sessionToken: string
}

const apiBase = (import.meta.env.VITE_APP_SERVER_BASE as string | undefined)?.replace(/\/$/, '') ?? ''

function urlOf(path: string): string {
  // 开发环境下若未显式配置跨域地址则走 Vite 代理 /api
  return apiBase ? `${apiBase}${path}` : path
}

/** 注册新用户（写入 server-demo SQLite，不直接去环信注册） */
export async function registerAccount(username: string, password: string): Promise<void> {
  const res = await fetch(urlOf('/api/register'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `注册失败（${res.status}）`)
  }
}

/** 登录 AppServer 并换取环信 IM Token、个人资料与 App 登录态 */
export async function loginAccount(username: string, password: string): Promise<LoginResponse> {
  const res = await fetch(urlOf('/api/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `登录失败（${res.status}）`)
  }
  return (await res.json()) as LoginResponse
}

/** 使用 sessionToken 向 server-demo 续签环信 IM Token */
export async function renewEasemobToken(sessionToken: string): Promise<{ token: string; expiresIn: number }> {
  const res = await fetch(urlOf('/api/easemob/token'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
  })
  if (!res.ok) {
    throw new Error(`续签 Token 失败（${res.status}）`)
  }
  return (await res.json()) as { token: string; expiresIn: number }
}

/** 获取当前登录用户的个人资料 */
export async function fetchMyProfile(sessionToken: string): Promise<ServerUserProfile> {
  const res = await fetch(urlOf('/api/me'), {
    headers: { Authorization: `Bearer ${sessionToken}` },
  })
  if (!res.ok) {
    throw new Error(`获取个人资料失败（${res.status}）`)
  }
  return (await res.json()) as ServerUserProfile
}

/** 更新当前登录用户的昵称、头像 URL 与个人签名 */
export async function updateMyProfile(
  sessionToken: string,
  payload: { nickname?: string; avatarUrl?: string; signature?: string }
): Promise<ServerUserProfile> {
  const res = await fetch(urlOf('/api/me'), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `保存个人资料失败（${res.status}）`)
  }
  return (await res.json()) as ServerUserProfile
}

/** 调用 server-demo 真模糊搜索已注册用户 */
export async function searchUsersOnServer(
  sessionToken: string,
  keyword: string
): Promise<ServerUserProfile[]> {
  const res = await fetch(urlOf(`/api/users/search?q=${encodeURIComponent(keyword)}`), {
    headers: { Authorization: `Bearer ${sessionToken}` },
  })
  if (!res.ok) {
    throw new Error(`搜索用户失败（${res.status}）`)
  }
  const data = (await res.json()) as { users?: ServerUserProfile[] }
  return data.users ?? []
}

/** 业务服务端消息举报请求体 */
export interface ReportMessagePayload {
  /** 被举报消息 ID */
  messageId: string
  /** 消息所属会话 ID */
  conversationId: string
  /** 会话类型（single / group） */
  conversationType: string
  /** 举报类别标签 */
  tag: string
  /** 补充举报说明 */
  reason: string
}

/** 调用 server-demo 提交消息举报记录（环信 5.x 不支持客户端举报，由业务 AppServer 承接） */
export async function reportMessageOnServer(
  sessionToken: string,
  payload: ReportMessagePayload
): Promise<{ reportId: string; status: string }> {
  // 发起 POST /api/messages/report 请求，携带 Bearer sessionToken 与完整举报载荷
  const res = await fetch(urlOf('/api/messages/report'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    // 解析服务端返回的错误文案，便于宿主通过 feedback 提示用户
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new Error(body.error || `提交举报失败（${res.status}）`)
  }
  return (await res.json()) as { reportId: string; status: string }
}
