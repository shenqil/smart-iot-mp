import { API_ORIGIN } from '../config'

const storageKey = 'smart-iot.session'

interface Session {
  token: string
  expiresAt: string
}

export function getSession() {
  const session = wx.getStorageSync<Session | null>(storageKey)
  return session?.token && Date.parse(session.expiresAt) > Date.now() ? session : null
}

class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

function post<T>(path: string, data: Record<string, string>, token?: string): Promise<T> {
  return new Promise((resolve, reject) => {
    wx.request({
      url: API_ORIGIN + path,
      method: 'POST',
      data,
      header: token ? { Authorization: `Bearer ${token}` } : {},
      timeout: 15000,
      success({ statusCode, data: result }) {
        if (statusCode >= 200 && statusCode < 300) {
          resolve(result as T)
          return
        }
        const message = (result as { message?: unknown } | null)?.message
        reject(new RequestError(statusCode, typeof message === 'string' ? message : `请求失败（${statusCode}）`))
      },
      fail() {
        reject(new Error('无法连接服务，请稍后重试'))
      },
    })
  })
}

export async function signIn(username: string, password: string) {
  const { token, expiresAt } = await post<Session>('/api/v1/auth/login', { username, password })
  if (!token || !(Date.parse(expiresAt) > Date.now())) throw new Error('登录响应无效')
  wx.setStorageSync(storageKey, { token, expiresAt })
}

export async function signOut() {
  const session = getSession()
  if (session) {
    try {
      await post('/api/v1/auth/logout', {}, session.token)
    } catch (error) {
      if (!(error instanceof RequestError && error.status === 401)) throw error
    }
  }
  wx.removeStorageSync(storageKey)
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '操作失败，请重试'
}
