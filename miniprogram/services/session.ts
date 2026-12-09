import { API_ORIGIN } from '../config'

const storageKey = 'smart-iot.session'

export interface Session {
  token: string
  expiresAt: string
}

export function clearSession() {
  wx.removeStorageSync(storageKey)
}

export function getSession(): Session | null {
  const session = wx.getStorageSync<Session | null>(storageKey)
  if (!session?.token || !session.expiresAt) return null
  if (!(Date.parse(session.expiresAt) > Date.now())) {
    clearSession()
    return null
  }
  return session
}

class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly requestId: string | null = null,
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

function request<T>(
  method: 'GET' | 'POST',
  path: string,
  options: { data?: Record<string, string>; token?: string; timeout?: number } = {},
): Promise<T> {
  return new Promise((resolve, reject) => {
    wx.request({
      url: API_ORIGIN + path,
      method,
      data: options.data,
      header: options.token ? { Authorization: `Bearer ${options.token}` } : {},
      timeout: options.timeout ?? 15000,
      success({ statusCode, data: result, header }) {
        if (statusCode >= 200 && statusCode < 300) {
          resolve(result as T)
          return
        }
        const message = (result as { message?: unknown } | null)?.message
        const requestId = getHeader(header as Record<string, string> | undefined, 'X-Request-ID')
        const fallback = statusCode >= 500 ? '服务异常，请稍后重试' : `请求失败（${statusCode}）`
        const text = typeof message === 'string' && message ? message : fallback
        reject(new RequestError(statusCode, text, requestId))
      },
      fail() {
        reject(new RequestError(0, '网络异常，请检查网络后重试'))
      },
    })
  })
}

export async function verifySession(): Promise<boolean> {
  const session = getSession()
  if (!session) return false
  try {
    await request('GET', '/api/v1/auth/me', { token: session.token, timeout: 8000 })
    return true
  } catch (error) {
    if (error instanceof RequestError && error.status === 401) {
      clearSession()
      return false
    }
    // 非 401（如短暂网络波动）保留未过期的本地会话，避免误踢登录
    return Boolean(getSession())
  }
}

export async function signIn(username: string, password: string) {
  const { token, expiresAt } = await request<Session>('POST', '/api/v1/auth/login', {
    data: { username, password },
  })
  if (!token || !(Date.parse(expiresAt) > Date.now())) throw new Error('登录响应无效')
  wx.setStorageSync(storageKey, { token, expiresAt })
}

export async function signOut() {
  const session = getSession()
  if (session) {
    try {
      await request('POST', '/api/v1/auth/logout', { data: {}, token: session.token, timeout: 3000 })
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
