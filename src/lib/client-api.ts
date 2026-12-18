import type { SessionUser } from '@/lib/auth'
import { getToken } from '@/lib/client-auth'
import {
  mapConversation,
  mapMessage,
  type ApiConversation,
  type ApiMessage,
  type ChatMessage,
  type Conversation,
} from '@/lib/conversations'

/**
 * 浏览器端调用本项目 /api/* 代理接口的统一入口。
 *
 * 自动从 localStorage 取 token 拼上 `Authorization: Bearer <token>`，
 * 拆掉 {code, msg, data} 外壳；失败时抛 ClientApiError，code 供调用方区分 401。
 */

export class ClientApiError extends Error {
  code: number

  constructor(message: string, code = 500) {
    super(message)
    this.name = 'ClientApiError'
    this.code = code
  }
}

type Envelope<T> = {
  code?: number
  msg?: string
  data?: T
}

async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let res: Response
  try {
    res = await fetch(url, { ...init, headers, cache: 'no-store' })
  } catch {
    throw new ClientApiError('无法连接服务，请确认服务已经启动', 0)
  }

  let payload: Envelope<T> | null = null
  try {
    payload = (await res.json()) as Envelope<T>
  } catch {
    // 非 JSON 响应，下面按 HTTP 状态报错
  }

  if (!res.ok) {
    throw new ClientApiError(
      payload?.msg ?? `请求失败（${res.status}）`,
      payload?.code ?? res.status,
    )
  }
  if (payload && typeof payload.code === 'number' && payload.code !== 200) {
    throw new ClientApiError(payload.msg ?? '请求失败', payload.code)
  }
  return (payload?.data ?? null) as T
}

export function fetchMe(): Promise<SessionUser> {
  return request<SessionUser>('/api/auth/me')
}

export async function fetchConversations(): Promise<Conversation[]> {
  const list = await request<ApiConversation[]>('/api/conversation')
  return (list ?? []).map(mapConversation)
}

/** 删除会话（会话下的消息由后端级联删除） */
export function deleteConversation(conversationId: string): Promise<null> {
  return request<null>(
    `/api/conversation?conversationId=${encodeURIComponent(conversationId)}`,
    { method: 'DELETE' },
  )
}

/** 查询某个会话的全部消息（按时间升序） */
export async function fetchMessages(
  conversationId: string,
): Promise<ChatMessage[]> {
  const list = await request<ApiMessage[]>(
    `/api/message?conversationId=${encodeURIComponent(conversationId)}`,
  )
  return (list ?? []).map(mapMessage)
}

/**
 * 发送消息：conversationId 传 null 时不带会话 id，后端会自动创建新会话，
 * 返回的 message.conversation_id 就是新会话的 id。
 */
export function sendMessage(
  conversationId: string | null,
  content: string,
): Promise<ApiMessage> {
  return request<ApiMessage>('/api/message', {
    method: 'POST',
    body: JSON.stringify({ conversationId: conversationId ?? undefined, content }),
  })
}

/** 后端流式事件的类型值（对应 chat_schema.streamResType） */
type StreamEvent = {
  type: 'message_down_DB' | 'delta' | 'model_down_db'
  /** 首帧 message_down_DB：会话信息（id、标题、时间），新会话时标题由模型生成 */
  conversationInfo?: ApiConversation
  delta?: string
  message?: ApiMessage
}

/** 流式会话的回调集合 */
export type StreamChatHandlers = {
  /** 首帧：拿到会话信息（新会话靠它替换临时 id 并更新标题，已有会话也可刷新标题） */
  onConversation?: (conversation: Conversation) => void
  /** 每个增量文本块 */
  onDelta: (text: string) => void
  /** 末帧：模型回复整段落库后的消息 */
  onDone?: (message: ApiMessage) => void
}

/**
 * 流式发送消息：POST /api/chat，逐块读取后端标准 SSE 流（data: <json>\n\n）。
 */
export async function streamChat(
  conversationId: string | null,
  content: string,
  handlers: StreamChatHandlers,
): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch('/api/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify({ conversationId, content }),
      cache: 'no-store',
    })
  } catch {
    throw new ClientApiError('无法连接服务，请确认服务已经启动', 0)
  }

  // 非 2xx：和普通请求一样读 {code, msg} 外壳报错
  if (!res.ok) {
    let payload: { code?: number; msg?: string } | null = null
    try {
      payload = await res.json()
    } catch {
      // ignore
    }
    throw new ClientApiError(
      payload?.msg ?? `请求失败（${res.status}）`,
      payload?.code ?? res.status,
    )
  }

  if (!res.body) throw new ClientApiError('服务未返回数据流', 500)

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  const handleEvent = (block: string) => {
    // 标准 SSE：一个事件块里取所有 data: 行，拼起来（这里每帧只有一行）
    const dataLines = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
    if (dataLines.length === 0) return
    const data = dataLines.join('\n').trim()
    if (!data) return
    let payload: StreamEvent
    try {
      payload = JSON.parse(data) as StreamEvent
    } catch {
      return
    }
    // 后端帧里没有 event 行，按 payload.type 分发
    if (payload.type === 'message_down_DB' && payload.conversationInfo) {
      handlers.onConversation?.(mapConversation(payload.conversationInfo))
    } else if (payload.type === 'delta' && typeof payload.delta === 'string') {
      handlers.onDelta(payload.delta)
    } else if (payload.type === 'model_down_db' && payload.message) {
      handlers.onDone?.(payload.message)
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      // 标准 SSE 用空行（\n\n）分隔事件；兼容 \r\n\r\n
      let idx = buffer.indexOf('\n\n')
      while (idx === -1 && buffer.includes('\r\n\r\n')) idx = buffer.indexOf('\r\n\r\n')
      while (idx !== -1) {
        const sep = buffer.startsWith('\r\n\r\n', idx) ? '\r\n\r\n' : '\n\n'
        handleEvent(buffer.slice(0, idx))
        buffer = buffer.slice(idx + sep.length)
        idx = buffer.indexOf('\n\n')
        while (idx === -1 && buffer.includes('\r\n\r\n')) idx = buffer.indexOf('\r\n\r\n')
      }
    }
    // 流结束后处理残留的最后一个事件
    buffer += decoder.decode()
    handleEvent(buffer)
  } finally {
    reader.releaseLock()
  }
}
