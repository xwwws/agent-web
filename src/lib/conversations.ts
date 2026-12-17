export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
}

export type Conversation = {
  id: string
  title: string
  updatedAtLabel: string
  messages: ChatMessage[]
}

/** 后端 GET /api/conversation 返回的结构 */
export type ApiConversation = {
  id: string
  user_id: string
  title: string
  created_at: string
  updated_at: string
}

/** 后端 POST /api/message 返回的结构 */
export type ApiMessage = {
  id: string
  conversation_id: string
  content: string
  role: 'user' | 'assistant'
  created_at: string
  metadata_json?: Record<string, unknown> | null
}

/** 把 ISO 时间转成侧栏显示用的短标签：今天 10:24 / 昨天 21:07 / 12-07 */
export function formatTimeLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''

  const pad = (value: number) => String(value).padStart(2, '0')
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  const now = new Date()

  if (date.toDateString() === now.toDateString()) {
    return `今天 ${time}`
  }
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) {
    return `昨天 ${time}`
  }
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function mapConversation(raw: ApiConversation): Conversation {
  return {
    id: raw.id,
    title: raw.title || '新的会话',
    updatedAtLabel: formatTimeLabel(raw.updated_at || raw.created_at),
    messages: [],
  }
}

/** 后端 GET/POST /api/message 返回的消息 → 界面用的 ChatMessage */
export function mapMessage(raw: ApiMessage): ChatMessage {
  const role = raw.role === 'assistant' ? 'assistant' : 'user'
  return {
    id: raw.id,
    role,
    content: raw.content,
  }
}
