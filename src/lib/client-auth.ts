/**
 * 浏览器端的登录凭证存储（只在 Client Component 中使用）。
 *
 * 后端登录接口返回的 JWT 存在 localStorage 的 `agent_token` 里：
 *   - 登录成功：LoginForm 调 saveToken 写入
 *   - 页面刷新：ChatApp 读 localStorage 里的 token 调 /api/auth/me 恢复登录态
 *   - 登出 / 401：clearToken 清掉
 *
 * 请求后端代理接口时统一由 client-api.ts 拼上 Authorization: Bearer 头。
 */

export const TOKEN_KEY = 'agent_token'

export function getToken(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(TOKEN_KEY)
  } catch {
    // 浏览器禁用了存储（隐私模式等）时按未登录处理
    return null
  }
}

export function saveToken(token: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(TOKEN_KEY, token)
  } catch {
    // 存不进去就只保留本次会话内存里的状态，不抛错
  }
}

export function clearToken(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(TOKEN_KEY)
  } catch {
    // 忽略
  }
}
