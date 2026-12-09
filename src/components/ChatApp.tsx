'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { SessionUser } from '@/lib/auth'
import type { ChatMessage, Conversation } from '@/lib/conversations'
import LoginDialog from './LoginDialog'
import Sidebar from './Sidebar'

const PLACEHOLDER_REPLY =
  '这是回复占位。模型和聊天接口还没接，接上以后这里换成真实的流式输出。'

type Props = {
  user: SessionUser | null
  conversations: Conversation[]
}

export default function ChatApp({ user, conversations }: Props) {
  const router = useRouter()

  const [items, setItems] = useState<Conversation[]>(conversations)
  const [activeId, setActiveId] = useState<string | null>(
    conversations[0]?.id ?? null,
  )
  // 客户端追加的消息按会话 id 存，切换会话不丢
  const [threads, setThreads] = useState<Record<string, ChatMessage[]>>({})
  const [draft, setDraft] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginHint, setLoginHint] = useState<string | null>(null)

  const pendingDraft = useRef<string | null>(null)
  const wasLoggedIn = useRef(Boolean(user))
  const scrollRef = useRef<HTMLDivElement>(null)

  const active = items.find((item) => item.id === activeId) ?? null
  const messages: ChatMessage[] = activeId
    ? (threads[activeId] ?? active?.messages ?? [])
    : []

  // 服务端刷新后（登录/登出）用新的会话列表覆盖本地
  useEffect(() => {
    setItems(conversations)
  }, [conversations])

  useEffect(() => {
    if (!activeId && items.length > 0) setActiveId(items[0].id)
  }, [activeId, items])

  // 登出：把会话、输入全部清掉，侧栏回到空列表
  useEffect(() => {
    if (wasLoggedIn.current && !user) {
      setActiveId(null)
      setThreads({})
      setDraft('')
    }
    wasLoggedIn.current = Boolean(user)
  }, [user])

  // 登录成功：把刚才没发出去的那句话还给输入框
  useEffect(() => {
    if (user && pendingDraft.current) {
      setDraft(pendingDraft.current)
      pendingDraft.current = null
    }
  }, [user])

  useEffect(() => {
    const node = scrollRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length, activeId])

  function appendReply(convoId: string, base: ChatMessage[], text: string) {
    const now = Date.now()
    setThreads((prev) => ({
      ...prev,
      [convoId]: [
        ...(prev[convoId] ?? base),
        { id: `${now}-u`, role: 'user', content: text },
        { id: `${now}-a`, role: 'assistant', content: PLACEHOLDER_REPLY },
      ],
    }))
  }

  function handleSend() {
    const text = draft.trim()
    if (!text) return

    if (!user) {
      // 没登录：不发送，先弹登录，把这句话暂存起来
      pendingDraft.current = text
      setLoginHint('登录后才能发送消息，这句话会留在输入框里')
      setLoginOpen(true)
      return
    }

    setDraft('')

    if (!activeId) {
      const created: Conversation = {
        id: `local-${Date.now()}`,
        title: text.slice(0, 18),
        updatedAtLabel: '刚刚',
        messages: [],
      }
      setItems((prev) => [created, ...prev])
      setActiveId(created.id)
      appendReply(created.id, [], text)
      return
    }

    appendReply(activeId, active?.messages ?? [], text)
  }

  function handleNew() {
    setSidebarOpen(false)
    setDraft('')
    if (!user) {
      setActiveId(null)
      return
    }
    const created: Conversation = {
      id: `local-${Date.now()}`,
      title: '新对话',
      updatedAtLabel: '刚刚',
      messages: [],
    }
    setItems((prev) => [created, ...prev])
    setActiveId(created.id)
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.refresh()
  }

  function openLogin() {
    setLoginHint(null)
    setLoginOpen(true)
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-canvas">
      <Sidebar
        items={items}
        activeId={activeId}
        user={user}
        open={sidebarOpen}
        onSelect={(id) => {
          setActiveId(id)
          setSidebarOpen(false)
        }}
        onNew={handleNew}
        onLogin={openLogin}
        onLogout={handleLogout}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="page-glow flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line/80 bg-white/70 px-3 backdrop-blur sm:px-4">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            aria-label="打开会话列表"
            className="grid size-8 place-items-center rounded-lg text-ink-2 transition hover:bg-white md:hidden"
          >
            <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          </button>

          <h1 className="truncate text-[14px] font-medium text-ink">
            {active?.title ?? '新对话'}
          </h1>

          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <span className="hidden text-[12px] text-ink-3 sm:inline">
                {user.name}
              </span>
            ) : (
              <button
                type="button"
                onClick={openLogin}
                className="rounded-lg border border-line bg-white px-3 py-1.5 text-[13px] text-ink-2 transition hover:bg-canvas"
              >
                登录
              </button>
            )}
          </div>
        </header>

        <div ref={scrollRef} className="thin-scroll flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
            {messages.length === 0 ? (
              <div className="mt-16 flex flex-col items-center text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-linear-to-br from-brand to-brand-2 text-2xl text-white shadow-[0_16px_36px_-20px_rgba(79,70,229,0.9)]">
                  ✦
                </span>
                <h2 className="mt-5 text-xl font-medium text-ink">
                  {user ? `你好，${user.name}` : '开始和 Agent 聊聊'}
                </h2>
                <p className="mt-2 max-w-sm text-[14px] leading-6 text-ink-2">
                  {user
                    ? '消息区还是本地回声，模型接上之后换成真实流式输出。'
                    : '现在可以直接打字，发送时会提示登录；登录后会话才会保存。'}
                </p>
                {!user ? (
                  <button
                    type="button"
                    onClick={openLogin}
                    className="mt-6 inline-flex h-10 items-center rounded-xl bg-linear-to-r from-brand to-brand-2 px-5 text-[14px] font-medium text-white shadow-[0_12px_26px_-16px_rgba(79,70,229,0.9)] transition hover:brightness-105"
                  >
                    登录
                  </button>
                ) : null}
              </div>
            ) : (
              messages.map((message) =>
                message.role === 'user' ? (
                  <div key={message.id} className="flex justify-end">
                    <div className="max-w-[80%] rounded-2xl rounded-br-md bg-linear-to-br from-brand to-brand-2 px-4 py-2.5 text-[15px] leading-6 text-white shadow-[0_8px_20px_-14px_rgba(79,70,229,0.9)]">
                      {message.content}
                    </div>
                  </div>
                ) : (
                  <div key={message.id} className="flex justify-start">
                    <div className="max-w-[80%] rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-2.5 text-[15px] leading-6 text-ink">
                      {message.content}
                    </div>
                  </div>
                ),
              )
            )}
          </div>
        </div>

        <div className="shrink-0 border-t border-line/80 bg-white/70 backdrop-blur">
          <div className="mx-auto w-full max-w-3xl px-4 py-3">
            <div className="flex items-end gap-2 rounded-2xl border border-line bg-white p-2 shadow-[0_10px_30px_-24px_rgba(17,24,39,0.5)] focus-within:border-brand/40 focus-within:ring-4 focus-within:ring-brand/10">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    handleSend()
                  }
                }}
                rows={1}
                placeholder={
                  user
                    ? '发消息…（Enter 发送，Shift + Enter 换行）'
                    : '未登录，发送时会提示登录…'
                }
                className="thin-scroll max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-[15px] leading-6 text-ink outline-none placeholder:text-ink-3"
              />
              <button
                type="button"
                onClick={handleSend}
                disabled={!draft.trim()}
                aria-label="发送"
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand to-brand-2 text-white transition hover:brightness-105 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 12h15" strokeLinecap="round" />
                  <path d="M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
            <p className="mt-2 text-center text-[12px] text-ink-3">
              {user
                ? '登录态由服务端 Cookie 校验，消息暂未落库'
                : '未登录也能浏览界面，发送消息前需要先登录'}
            </p>
          </div>
        </div>
      </div>

      <LoginDialog
        open={loginOpen}
        hint={loginHint ?? undefined}
        onClose={() => setLoginOpen(false)}
        onSuccess={() => {
          setLoginOpen(false)
          setLoginHint(null)
        }}
      />
    </div>
  )
}
