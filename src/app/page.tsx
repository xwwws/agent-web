import { redirect } from 'next/navigation'

// 聊天页统一在 /chat：不带路径参数是新对话，/chat/<id> 是查看某个会话
export default function Page() {
  redirect('/chat')
}
