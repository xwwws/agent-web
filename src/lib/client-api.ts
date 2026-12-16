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
