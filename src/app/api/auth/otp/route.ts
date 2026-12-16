import { NextResponse } from 'next/server'

import { AuthError, requestOtpCode } from '@/lib/auth'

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

  const email =
    typeof (payload as { email?: unknown })?.email === 'string'
      ? (payload as { email: string }).email.trim()
      : ''
  if (!email) {
    return NextResponse.json(
      { code: 400, msg: '请输入邮箱', data: null },
      { status: 400 },
    )
  }

  try {
    const code = await requestOtpCode(email)
    return NextResponse.json({ code: 200, msg: 'ok', data: code })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json(
        { code: error.code, msg: error.message, data: null },
        { status: error.code >= 400 && error.code < 600 ? error.code : 400 },
      )
    }
    console.error('[auth/otp]', error)
    return NextResponse.json(
      { code: 500, msg: '发送验证码失败，请稍后再试', data: null },
      { status: 500 },
    )
  }
}
