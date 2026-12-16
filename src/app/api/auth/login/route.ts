import { NextResponse } from 'next/server'

import { AuthError, loginWithOtp } from '@/lib/auth'

export async function POST(request: Request) {
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json(
      { code: 400, msg: '请求格式有误', data: null },
      { status: 400 },
    )
  }

  const body = payload as { email?: unknown; otpCode?: unknown }
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const otpCode = typeof body.otpCode === 'string' ? body.otpCode.trim() : ''

  if (!email || !otpCode) {
    return NextResponse.json(
      { code: 400, msg: '请输入邮箱和验证码', data: null },
      { status: 400 },
    )
  }

  try {
    const { token, user } = await loginWithOtp({ email, otpCode })
    // token 交给浏览器存 localStorage，服务端不写 Cookie
    return NextResponse.json({ code: 200, msg: 'ok', data: { token, user } })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { code: error.code, msg: error.message, data: null },
        { status: error.code >= 400 && error.code < 600 ? error.code : 400 },
      )
    }
    console.error('[auth/login]', error)
    return NextResponse.json(
      { code: 500, msg: '登录失败，请稍后再试', data: null },
      { status: 500 },
    )
  }
}
