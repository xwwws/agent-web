import { cookies } from 'next/headers'

/**
 * 登录态的唯一边界。
 *
 * 现在登录接口还没定，这里先用「本地模拟」把链路跑通：
 *   表单 → POST /api/auth/login → loginWithPassword() → 写 httpOnly Cookie → SSR 读 Cookie
 *
 * 等后端接口定下来之后，只需要改本文件的三个函数（loginWithPassword / startSession / getSessionUser），
 * 页面和组件都不用动：
 *   - 若后端直接返回 Set-Cookie：把 startSession 换成转发后端响应头；
 *   - 若后端返回 token：loginWithPassword 拿 token，startSession 把它写进 Cookie，
 *     getSessionUser 再拿 Cookie 去查 /auth/me。
 */

export const SESSION_COOKIE = 'agent_session'

const SESSION_MAX_AGE = 60 * 60 * 24 * 7 // 7 天

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type SessionUser = {
  id: string
  name: string
  email: string
}

export type LoginInput = {
  email: string
  password: string
}

/** 可以直接把 message 抛给用户看的登录错误 */
export class AuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'AuthError'
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies()
  const raw = store.get(SESSION_COOKIE)?.value
  if (!raw) return null
  return decodeSession(raw)
}

export async function loginWithPassword({
  email,
  password,
}: LoginInput): Promise<SessionUser> {
  if (!EMAIL_RE.test(email)) {
    throw new AuthError('请输入正确的邮箱地址')
  }
  if (password.length < 6) {
    throw new AuthError('邮箱或密码不正确')
  }

  // TODO(接后端)：换成真实请求，例如
  //   const res = await fetch(`${AGENT_API_BASE}/auth/login`, { method: 'POST', ... })
  // 服务端取数用绝对地址（compose 里的服务名），浏览器请求走 /api 相对路径，两套 base 不要混。
  const name = email.split('@')[0] || '用户'

  return { id: 'u_demo', name, email }
}

export async function startSession(user: SessionUser): Promise<void> {
  const store = await cookies()
  store.set(SESSION_COOKIE, encodeSession(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
}

export async function destroySession(): Promise<void> {
  const store = await cookies()
  store.delete(SESSION_COOKIE)
}

/**
 * 模拟凭证：base64url(JSON)，没有签名，只用于本地把流程跑通。
 * 接后端后应该改成后端签发的 token（或干脆只存一个不透明 session id）。
 */
function encodeSession(user: SessionUser): string {
  return Buffer.from(JSON.stringify(user), 'utf8').toString('base64url')
}

function decodeSession(raw: string): SessionUser | null {
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    )
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as SessionUser).id === 'string' &&
      typeof (parsed as SessionUser).name === 'string' &&
      typeof (parsed as SessionUser).email === 'string'
    ) {
      return parsed as SessionUser
    }
    return null
  } catch {
    return null
  }
}
