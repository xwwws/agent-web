import { NextResponse } from 'next/server'

import { getBearerToken } from '@/lib/auth'
import { requestBackend, toErrorPayload } from '@/lib/backend'
import type { ApiMessage } from '@/lib/conversations'

/** 查询某个会话的消息列表：GET /api/message?conversationId=xxx */
export async function GET(request: Request) {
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
    const list = await requestBackend<ApiMessage[]>('/api/message', {
      token,
      query: { conversationId },
    })
    return NextResponse.json({ code: 200, msg: 'ok', data: list ?? [] })
  } catch (error) {
    const { code, msg } = toErrorPayload(error)
    return NextResponse.json({ code, msg, data: null }, { status: code })
  }
}

/** 发送消息：POST /api/message，body { conversationId?, content } */
export async function POST(request: Request) {
  const token = getBearerToken(request)
  if (!token) {
    return NextResponse.json(
      { code: 401, msg: '请先登录', data: null },
      { status: 401 },
    )
  }

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json(
      { code: 400, msg: '请求格式有误', data: null },
      { status: 400 },
    )
  }

  const body = payload as { conversationId?: unknown; content?: unknown }
  const conversationId =
    typeof body.conversationId === 'string' ? body.conversationId.trim() : ''
  const content = typeof body.content === 'string' ? body.content.trim() : ''
  if (!content) {
    return NextResponse.json(
      { code: 400, msg: '消息内容不能为空', data: null },
      { status: 400 },
    )
  }

  try {
    const message = await requestBackend<ApiMessage>('/api/message', {
      method: 'POST',
      token,
      query: {
        conversation_id: conversationId || undefined,
        content,
      },
    })
    return NextResponse.json({ code: 200, msg: 'ok', data: message })
  } catch (error) {
    const { code, msg } = toErrorPayload(error)
    return NextResponse.json({ code, msg, data: null }, { status: code })
  }
}
