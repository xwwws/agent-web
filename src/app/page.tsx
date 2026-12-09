import ChatApp from '@/components/ChatApp'
import { getSessionUser } from '@/lib/auth'
import { getConversations } from '@/lib/conversations'

export default async function Page() {
  // 首页就是聊天页：登录与未登录都渲染，区别只在会话列表和能不能发消息
  const user = await getSessionUser()
  const conversations = await getConversations(user)

  return <ChatApp user={user} conversations={conversations} />
}
