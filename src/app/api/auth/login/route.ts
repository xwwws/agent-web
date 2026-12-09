import { NextResponse } from 'next/server'
import { AuthError, loginWithPassword, startSession } from '@/lib/auth'

export async function POST(request: Request) {
  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ message: '请求格式有误' }, { status: 400 })
  }

  const body = payload as { email?: unknown; password?: unknown }
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  if (!email || !password) {
    return NextResponse.json({ message: '请输入邮箱和密码' }, { status: 400 })
  }

  try {
    const user = await loginWithPassword({ email, password })
    await startSession(user)
    return NextResponse.json({ user })
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ message: error.message }, { status: 401 })
    }
    console.error('[login]', error)
    return NextResponse.json({ message: '登录失败，请稍后再试' }, { status: 500 })
  }
}
