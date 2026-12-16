import { BackendError, requestBackend } from './backend'

/**
 * 认证相关的服务端逻辑（只在 Route Handler 中使用）。
 *
 * 浏览器把后端签发的 JWT 存在 localStorage，每次请求 /api/* 时带
 * `Authorization: Bearer <token>`；Route Handler 用 getBearerToken 取出后
 * 转发给后端。服务端不再读写 Cookie，也不再承担 SSR 登录态。
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type SessionUser = {
  id: string
  name: string
  email: string
}

export type LoginInput = {
  email: string
  otpCode: string
}

/** 可以直接把 message 抛给用户看的认证错误 */
export class AuthError extends Error {
  code: number

  constructor(message: string, code = 400) {
    super(message)
    this.name = 'AuthError'
    this.code = code
  }
}

type BackendUser = {
  id: string
  email: string
  status: number
  created_at: string
}

function toSessionUser(user: BackendUser): SessionUser {
  return {
    id: user.id,
    name: user.email.split('@')[0] || '用户',
    email: user.email,
  }
}

function toAuthError(error: unknown): Error {
  if (error instanceof BackendError) {
    return new AuthError(error.message, error.code)
  }
  return error instanceof Error ? error : new AuthError('请求失败，请稍后再试')
}

/** 从请求头里取 `Authorization: Bearer <token>` */
export function getBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization') ?? ''
  if (!header.toLowerCase().startsWith('bearer ')) return null
  const token = header.slice(7).trim()
  return token || null
}

/** 用 token 调后端 /api/auth/getUser 校验并拿到当前用户 */
export async function fetchCurrentUser(token: string): Promise<SessionUser> {
  const user = await requestBackend<BackendUser>('/api/auth/getUser', { token })
  return toSessionUser(user)
}

/** 发送验证码：开发环境下后端直接把验证码放在 data 里返回 */
export async function requestOtpCode(email: string): Promise<string> {
  const trimmed = email.trim()
  if (!EMAIL_RE.test(trimmed)) {
    throw new AuthError('请输入正确的邮箱地址')
  }

  try {
    return await requestBackend<string>('/api/auth/sendOTPCode', {
      query: { email: trimmed },
    })
  } catch (error) {
    throw toAuthError(error)
  }
}

/** 邮箱 + 验证码登录；后端查不到用户会自动注册，返回 token 和用户信息 */
export async function loginWithOtp({
  email,
  otpCode,
}: LoginInput): Promise<{ token: string; user: SessionUser }> {
  const trimmedEmail = email.trim()
  const trimmedCode = otpCode.trim()

  if (!EMAIL_RE.test(trimmedEmail)) {
    throw new AuthError('请输入正确的邮箱地址')
  }
  if (!/^\d{6}$/.test(trimmedCode)) {
    throw new AuthError('请输入 6 位数字验证码')
  }

  try {
    const result = await requestBackend<{
      token: string
      jti: string
      user: BackendUser
    }>('/api/auth/login', {
      method: 'POST',
      body: { email: trimmedEmail, otpCode: trimmedCode },
    })
    return { token: result.token, user: toSessionUser(result.user) }
  } catch (error) {
    throw toAuthError(error)
  }
}
