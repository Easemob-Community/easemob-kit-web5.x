// emkit 错误类型。
// 操作的失败通过抛出错误告知调用方；需要宿主区分的错误带上稳定的 code。

/** 用户在交互页面上点了返回/关闭：流程执行器将其视为流程取消（back 由步骤自己处理）。 */
export class EmCancelError extends Error {
  readonly code = 'cancelled'
  constructor(message = 'cancelled by user') {
    super(message)
    this.name = 'EmCancelError'
  }
}

/** kit 自身抛出的错误，code 是稳定的英文标识（如 'contentRejected'、'flow.stepNotFound'）。 */
export class EmKitError extends Error {
  readonly code: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  override readonly cause?: any
  constructor(code: string, message?: string, cause?: unknown) {
    super(message ?? code)
    this.name = 'EmKitError'
    this.code = code
    if (cause !== undefined) this.cause = cause
  }
}

export function errorCodeOf(error: unknown): string {
  if (error && typeof error === 'object') {
    const e = error as { code?: unknown; name?: unknown }
    if (typeof e.code === 'string' && e.code.length > 0) return e.code
    if (typeof e.code === 'number') return String(e.code)
    if (typeof e.name === 'string' && e.name.length > 0 && e.name !== 'Error') return e.name
  }
  return 'unknown'
}

export function errorMessageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}
