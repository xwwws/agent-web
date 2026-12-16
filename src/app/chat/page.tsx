import ChatApp from '@/components/ChatApp'

// 新对话：/chat（不带路径参数）
// 登录态存在浏览器 localStorage，SSR 阶段拿不到 token，
// 页面先渲染空壳，由 ChatApp 在客户端恢复用户与会话列表
export default function ChatPage() {
  return <ChatApp />
}
