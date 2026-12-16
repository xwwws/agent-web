import { NextResponse } from 'next/server'

import { fetchCurrentUser, getBearerToken } from '@/lib/auth'
import { toErrorPayload } from '@/lib/backend'

/** 当前登录用户：浏览器带 Authorization: Bearer 调这里，用来恢复登录态 */
export async function GET(request: Request) {
  const token = getBearerToken(request)
  if (!token) {
    return NextResponse.json(
      { code: 401, msg: '请先登录', data: null },
      { status: 401 },
    )
  }

  try {
    const user = await fetchCurrentUser(token)
    return NextResponse.json({ code: 200, msg: 'ok', data: user })
  } catch (error) {
    const { code, msg } = toErrorPayload(error)
    return NextResponse.json({ code, msg, data: null }, { status: code })
  }
}
