import { API_ORIGIN } from '../config'

const clientType = 'miniprogram'
const storageKey = 'smart-iot.session'
const companyStorageKey = 'smart-iot.companyId'

/** 后端默认 7 天令牌有效期，用于老会话缺少 issuedAt 时的回退推算 */
export const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000
/** 令牌超过 24 小时后在打开小程序时静默换新 */
export const TOKEN_REFRESH_THRESHOLD_MS = 24 * 60 * 60 * 1000

export interface Session {
  clientType: string
  token: string
  expiresAt: string
  issuedAt?: number
}

export function clearSession() {
  wx.removeStorageSync(storageKey)
  wx.removeStorageSync(companyStorageKey)
}

export function saveSession({ token, expiresAt, clientType: returnedType }: Session) {
  if (!token || returnedType !== clientType) throw new Error('小程序登录响应无效')
  const issuedAt = Date.now()
  wx.setStorageSync(storageKey, { clientType, token, expiresAt: expiresAt ?? '', issuedAt })
}

export function getSession(): Session | null {
  const session = wx.getStorageSync<Session | null>(storageKey)
  if (!session?.token) return null
  // 旧版本登录默认签发 Web 令牌，不能继续续期。
  if (session.clientType !== clientType) {
    clearSession()
    return null
  }
  return session
}

export function effectiveIssuedAt(session: Session | null): number | null {
  if (!session) return null
  if (typeof session.issuedAt === 'number' && Number.isFinite(session.issuedAt) && session.issuedAt > 0) {
    return session.issuedAt
  }
  if (!session.expiresAt) return null
  const exp = Date.parse(session.expiresAt)
  return Number.isFinite(exp) ? exp - TOKEN_TTL_MS : null
}

export function shouldRefreshToken(session: Session | null, now = Date.now()): boolean {
  if (!session?.token) return false
  const issued = effectiveIssuedAt(session)
  if (issued === null) return false
  return now - issued >= TOKEN_REFRESH_THRESHOLD_MS
}

export function getSelectedCompanyId(): number | null {
  const raw = wx.getStorageSync(companyStorageKey)
  const num = Number(raw)
  return Number.isSafeInteger(num) && num > 0 ? num : null
}

export function setSelectedCompanyId(companyId: number) {
  wx.setStorageSync(companyStorageKey, companyId)
}

export function clearSelectedCompanyId() {
  wx.removeStorageSync(companyStorageKey)
}

export function clearSessionIfMatches(token: string | null | undefined): boolean {
  if (!token) return false
  const current = getSession()
  if (!current || current.token !== token) return false
  clearSession()
  return true
}

export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly requestId: string | null = null,
    readonly requestToken: string | null = null,
  ) {
    super(message)
  }
}

function getHeader(headers: Record<string, string> | undefined, name: string): string | null {
  if (!headers) return null
  const target = name.toLowerCase()
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === target) {
      return headers[key] ?? null
    }
  }
  return null
}

export interface RequestOptions {
  data?: Record<string, unknown>
  headers?: Record<string, string>
  token?: string
  timeout?: number
}

export function apiRequest<T>(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const header: Record<string, string> = { ...(options.headers ?? {}) }
  const token = options.token ?? getSession()?.token
  if (token) {
    header.Authorization = `Bearer ${token}`
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: API_ORIGIN + path,
      method,
      data: options.data,
      header,
      timeout: options.timeout ?? 15000,
      success({ statusCode, data: result, header: resHeader }) {
        if (statusCode >= 200 && statusCode < 300) {
          resolve(result as T)
          return
        }
        const message = (result as { message?: unknown } | null)?.message
        const requestId = getHeader(resHeader as Record<string, string> | undefined, 'X-Request-ID')
        const fallback = statusCode >= 500 ? '服务异常，请稍后重试' : `请求失败（${statusCode}）`
        const text = typeof message === 'string' && message ? message : fallback
        reject(new RequestError(statusCode, text, requestId, token ?? null))
      },
      fail() {
        reject(new RequestError(0, '网络异常，请检查网络后重试', null, token ?? null))
      },
    })
  })
}

export async function verifySession(): Promise<boolean> {
  const session = getSession()
  if (!session) return false
  try {
    await apiRequest('GET', '/api/v1/auth/me', { token: session.token, timeout: 8000 })
    return true
  } catch (error) {
    if (error instanceof RequestError && error.status === 401) {
      clearSessionIfMatches(error.requestToken ?? session.token)
      return Boolean(getSession())
    }
    // 非 401（如短暂网络波动）保留未过期的本地会话，避免误踢登录
    return Boolean(getSession())
  }
}

export type RefreshResult = 'skipped' | 'refreshed' | 'expired' | 'failed'

let refreshPromise: Promise<RefreshResult> | null = null

/** 每次打开小程序时检查：已登录且 token 签发超过 24 小时则静默换新，否则忽略 */
export function refreshTokenIfNeeded(): Promise<RefreshResult> {
  if (refreshPromise) return refreshPromise
  const session = getSession()
  if (!shouldRefreshToken(session) || !session) {
    return Promise.resolve('skipped')
  }
  const prevToken = session.token
  const task = (async (): Promise<RefreshResult> => {
    try {
      const res = await apiRequest<Session>('POST', '/api/v1/auth/refresh', {
        data: {},
        token: prevToken,
        timeout: 8000,
      })
      if (!res?.token) return 'failed'
      // 防止续期请求在途时用户已退出或切换账号，误将旧会话写回
      if (getSession()?.token === prevToken) {
        saveSession(res)
      }
      return 'refreshed'
    } catch (error) {
      if (error instanceof RequestError && error.status === 401) {
        clearSessionIfMatches(error.requestToken ?? prevToken)
        return 'expired'
      }
      return 'failed'
    }
  })().finally(() => {
    refreshPromise = null
  })
  refreshPromise = task
  return task
}

export async function signIn(username: string, password: string) {
  const result = await apiRequest<Session>('POST', '/api/v1/auth/login', {
    data: { username, password, clientType },
  })
  saveSession(result)
}

export async function signOut() {
  const session = getSession()
  if (session) {
    try {
      await apiRequest('POST', '/api/v1/auth/logout', { data: {}, token: session.token, timeout: 3000 })
    } catch {
      // 网络异常或令牌已失效时仍继续清理本地会话
    }
  }
  clearSession()
}

export function errorMessage(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status >= 500 && error.requestId) {
      return `${error.message} (请求号 ${error.requestId})`
    }
    return error.message
  }
  return error instanceof Error ? error.message : '操作失败，请重试'
}
