import type { SessionUser } from '@/lib/auth'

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

/**
 * 会话数据的唯一入口，SSR 时由页面调用。
 * 现在返回写死的示例，接后端时把这里换成 `GET /conversations` 即可（记得带 user 的凭证）。
 */
export async function getConversations(
  user: SessionUser | null,
): Promise<Conversation[]> {
  // 没登录就没有会话，列表必须是空的
  if (!user) return []

  // TODO(接后端)：换成真实请求，服务端取数用绝对地址 AGENT_API_BASE
  return DEMO_CONVERSATIONS
}

const DEMO_CONVERSATIONS: Conversation[] = [
  {
    id: 'c_demo_1',
    title: 'Next.js 的 SSR 和 CSR 区别',
    updatedAtLabel: '今天 10:24',
    messages: [
      {
        id: 'm1',
        role: 'user',
        content: 'SSR 和 CSR 到底差在哪？',
      },
      {
        id: 'm2',
        role: 'assistant',
        content:
          'SSR 是服务端把 HTML 拼好再发给浏览器，首屏就有内容；CSR 是先发一个空壳，再由浏览器里的 JS 取数据渲染。首屏速度和 SEO 上 SSR 更稳，交互起来之后两者都是客户端在跑。',
      },
    ],
  },
  {
    id: 'c_demo_2',
    title: 'FastAPI 里怎么读 Cookie',
    updatedAtLabel: '昨天 21:07',
    messages: [
      {
        id: 'm3',
        role: 'user',
        content: '后端怎么从请求里拿到前端写的 Cookie？',
      },
      {
        id: 'm4',
        role: 'assistant',
        content:
          'FastAPI 用 `Cookie` 参数声明就能读：`def me(session: str | None = Cookie(default=None))`。注意 httpOnly 的 Cookie 浏览器脚本读不到，但会随请求自动带上，所以校验要放在服务端做。',
      },
    ],
  },
  {
    id: 'c_demo_3',
    title: 'Docker 数据卷怎么选',
    updatedAtLabel: '12-07',
    messages: [
      {
        id: 'm5',
        role: 'user',
        content: 'postgres 的数据该用命名卷还是 bind mount？',
      },
      {
        id: 'm6',
        role: 'assistant',
        content:
          '数据用命名卷更省事，备份和迁移都简单；配置文件和 nginx 的 conf 用 bind mount，改完重启就生效。',
      },
    ],
  },
]
