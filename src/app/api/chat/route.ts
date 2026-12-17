import { getBearerToken } from '@/lib/auth'
import { streamBackend, toErrorPayload } from '@/lib/backend'

/**
 * 流式会话代理：POST /api/chat
 * 鉴权后把请求转发到后端 /api/chat，并把 SSE 流原样透传给浏览器。
 */
export async function POST(request: Request) {
  const token = getBearerToken(request)
  if (!token) {
    return Response.json({ code: 401, msg: '请先登录', data: null }, { status: 401 })
  }

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return Response.json({ code: 400, msg: '请求格式有误', data: null }, { status: 400 })
  }

  const body = payload as { conversationId?: unknown; content?: unknown }
  const conversationId =
    typeof body.conversationId === 'string' ? body.conversationId.trim() : undefined
  const content = typeof body.content === 'string' ? body.content.trim() : ''
  if (!content) {
    return Response.json({ code: 400, msg: '消息内容不能为空', data: null }, { status: 400 })
  }

  let backendRes: Response
  try {
    backendRes = await streamBackend('/api/chat', {
      token,
      body: { conversationId: conversationId || null, content },
    })
  } catch (error) {
    const { code, msg } = toErrorPayload(error)
    return Response.json({ code, msg, data: null }, { status: code })
  }

  // 后端非 2xx：走的是全局异常处理，返回的是普通 JSON，直接透传状态码和 body
  if (!backendRes.ok || !backendRes.body) {
    let payload: unknown = null
    try {
      payload = await backendRes.json()
    } catch {
      // ignore
    }
    const envelope = payload as { code?: number; msg?: string } | null
    return Response.json(
      {
        code: envelope?.code ?? backendRes.status,
        msg: envelope?.msg ?? `请求失败（${backendRes.status}）`,
        data: null,
      },
      { status: backendRes.status },
    )
  }

  // 正常：把流原样透传，保留 text/event-stream 和禁缓存头
  return new Response(backendRes.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
