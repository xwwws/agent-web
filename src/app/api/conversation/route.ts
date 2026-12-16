import { NextResponse } from 'next/server'

import { getBearerToken } from '@/lib/auth'
import { requestBackend, toErrorPayload } from '@/lib/backend'
import { mapConversation, type ApiConversation } from '@/lib/conversations'

/** 获取当前用户会话列表：GET /api/conversation */
export async function GET(request: Request) {
  const token = getBearerToken(request)
  if (!token) {
    return NextResponse.json(
      { code: 401, msg: '请先登录', data: null },
      { status: 401 },
    )
  }

  try {
    const list = await requestBackend<ApiConversation[]>('/api/conversation', {
      token,
    })
    return NextResponse.json({
      code: 200,
      msg: 'ok',
      data: (list ?? []).map(mapConversation),
    })
  } catch (error) {
    const { code, msg } = toErrorPayload(error)
    return NextResponse.json({ code, msg, data: null }, { status: code })
  }
}

/** 删除会话：DELETE /api/conversation?conversationId=xxx */
export async function DELETE(request: Request) {
  const token = getBearerToken(request)
  if (!token) {
    return NextResponse.json(
      { code: 401, msg: '请先登录', data: null },
      { status: 401 },
    )
  }

  const conversationId = new URL(request.url).searchParams
    .get('conversationId')
    ?.trim()
  if (!conversationId) {
    return NextResponse.json(
      { code: 400, msg: '缺少会话 id', data: null },
      { status: 400 },
    )
  }

  try {
    await requestBackend<null>('/api/conversation', {
      method: 'DELETE',
      token,
      query: { conversationId },
    })
    return NextResponse.json({ code: 200, msg: 'ok', data: null })
  } catch (error) {
    const { code, msg } = toErrorPayload(error)
    return NextResponse.json({ code, msg, data: null }, { status: code })
  }
}
