import ChatApp from '@/components/ChatApp'

type Props = {
  params: Promise<{ conversationId: string }>
}

/**
 * 选中会话后的地址：/chat/<会话id>
 * 刷新或直接打开这个地址时，把会话 id 交给 ChatApp，登录恢复后再校验并加载消息。
 */
export default async function ConversationPage({ params }: Props) {
  const { conversationId } = await params
  return <ChatApp initialConversationId={conversationId} />
}
