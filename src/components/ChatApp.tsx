'use client'

import { useEffect, useRef, useState } from 'react'
import type { SessionUser } from '@/lib/auth'
import {
  ClientApiError,
  deleteConversation,
  fetchConversations,
  fetchMe,
  fetchMessages,
  sendMessage,
} from '@/lib/client-api'
import { clearToken, getToken } from '@/lib/client-auth'
import { mapMessage } from '@/lib/conversations'
import type { ChatMessage, Conversation } from '@/lib/conversations'
import ConfirmDialog from './ConfirmDialog'
import LoginDialog from './LoginDialog'
import Sidebar from './Sidebar'

/** 会话在地址栏里的路径：/chat/<会话id>；新对话是 /chat */
const CHAT_PATH = '/chat'
const CHAT_PATH_PREFIX = '/chat/'

function readConversationIdFromPath(): string | null {
  if (typeof window === 'undefined') return null
  const match = window.location.pathname.match(/^\/chat\/([^/]+)\/?$/)
  if (!match) return null
  try {
    return decodeURIComponent(match[1]) || null
  } catch {
    return null
  }
}

/** 把当前选中的会话同步到地址栏路径；传 null 表示新对话，回到 /chat */
function writeConversationIdToUrl(id: string | null) {
  if (typeof window === 'undefined') return
  const target = id ? `${CHAT_PATH_PREFIX}${encodeURIComponent(id)}` : CHAT_PATH
  if (window.location.pathname === target) return
  window.history.replaceState(window.history.state, '', target)
}

type Props = {
  /** 地址栏是 /chat/<id> 时由页面传入；/chat 新对话不传 */
  initialConversationId?: string | null
}

export default function ChatApp({ initialConversationId = null }: Props) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [items, setItems] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(initialConversationId)
  // 每个会话的消息按会话 id 缓存；选中会话时按需从后端查询
  const [threads, setThreads] = useState<Record<string, ChatMessage[]>>({})
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [loadingThread, setLoadingThread] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  // 等待用户确认删除的会话；非 null 时展示确认弹窗
  const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null)
  const [hydrated, setHydrated] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginHint, setLoginHint] = useState<string | null>(null)

  const pendingDraft = useRef<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const loadSeq = useRef(0)

  const active = items.find((item) => item.id === activeId) ?? null
  const messages: ChatMessage[] = activeId ? (threads[activeId] ?? []) : []

  function expireSession(hint?: string) {
    loadSeq.current += 1
    clearToken()
    setUser(null)
    setItems([])
    setActiveId(null)
    writeConversationIdToUrl(null)
    setThreads({})
    setDeletingId(null)
    setDeleteTarget(null)
    setLoadingThread(false)
    if (hint) {
      setLoginHint(hint)
      setLoginOpen(true)
    }
  }

  async function loadMessages(conversationId: string) {
    const seq = ++loadSeq.current
    setLoadingThread(true)
    try {
      const list = await fetchMessages(conversationId)
      if (seq !== loadSeq.current) return
      setThreads((prev) => ({ ...prev, [conversationId]: list }))
    } catch (error) {
      if (seq !== loadSeq.current) return
      if (error instanceof ClientApiError && error.code === 401) {
        expireSession('登录已过期，请重新登录')
      } else {
        setActionError(
          error instanceof Error ? error.message : '加载消息失败，请稍后再试',
        )
      }
    } finally {
      if (seq === loadSeq.current) setLoadingThread(false)
    }
  }

  // 启动时从 localStorage 取 token 恢复登录态，并拉取会话列表
  useEffect(() => {
    let cancelled = false

    async function restore() {
      if (!getToken()) {
        setHydrated(true)
        return
      }

      try {
        const me = await fetchMe()
        if (cancelled) return
        setUser(me)

        const list = await fetchConversations()
        if (cancelled) return
        setItems(list)
        // 默认进入新对话；只有地址栏是 /chat/<id> 且该会话存在时才选中它
        const fromUrl = readConversationIdFromPath()
        const hit = fromUrl ? list.find((item) => item.id === fromUrl) : undefined
        if (hit) {
          setActiveId(hit.id)
        } else {
          setActiveId(null)
          if (fromUrl) writeConversationIdToUrl(null)
        }
      } catch (error) {
        if (error instanceof ClientApiError && error.code === 401) {
          clearToken()
        }
      } finally {
        if (!cancelled) setHydrated(true)
      }
    }

    void restore()
    return () => {
      cancelled = true
    }
  }, [])

  // 浏览器前进/后退时，按地址栏里的路径切换会话
  useEffect(() => {
    function onPopState() {
      const id = readConversationIdFromPath()
      if (!id) {
        loadSeq.current += 1
        setLoadingThread(false)
        setActiveId(null)
        return
      }
      if (items.some((item) => item.id === id)) {
        setActiveId(id)
      } else {
        loadSeq.current += 1
        setLoadingThread(false)
        setActiveId(null)
        writeConversationIdToUrl(null)
      }
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [items])

  // 选中会话后如果还没加载过消息，就去后端查一次
  useEffect(() => {
    if (!user || !activeId) return
    if (threads[activeId]) return
    void loadMessages(activeId)
  }, [user, activeId, threads])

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

  async function handleSend() {
    const text = draft.trim()
    if (!text || sending) return

    if (!user) {
      // 没登录：不发送，先弹登录，把这句话暂存起来
      pendingDraft.current = text
      setLoginHint('登录后才能发送消息，这句话会留在输入框里')
      setLoginOpen(true)
      return
    }

    setActionError(null)
    setDraft('')
    setSending(true)

    try {
      const convoId = activeId
      // 没有选中会话时不传会话 id，后端会自动创建新会话并返回 conversation_id
      const message = await sendMessage(convoId, text)
      const targetId = message.conversation_id || convoId
      if (!targetId) throw new Error('后端未返回会话 id')

      const saved = mapMessage(message)
      setThreads((prev) => ({
        ...prev,
        [targetId]: [...(prev[targetId] ?? []), saved],
      }))
      setActiveId(targetId)
      writeConversationIdToUrl(targetId)

      // 刷新侧栏：新会话会出现在列表里，已有会话的 updated_at 也会更新
      try {
        const list = await fetchConversations()
        setItems(list)
      } catch {
        // 列表刷新失败不影响消息已经发出
      }
    } catch (error) {
      // 发送失败：把内容还给输入框，避免用户重打
      setDraft(text)
      if (error instanceof ClientApiError && error.code === 401) {
        pendingDraft.current = text
        expireSession('登录已过期，请重新登录，这句话会留在输入框里')
      } else {
        setActionError(
          error instanceof Error ? error.message : '发送失败，请稍后再试',
        )
      }
    } finally {
      setSending(false)
    }
  }

  function handleDelete(id: string) {
    if (!user || deletingId) return
    const target = items.find((item) => item.id === id)
    if (target) setDeleteTarget(target)
  }

  async function confirmDelete() {
    const target = deleteTarget
    if (!user || !target || deletingId) return

    setActionError(null)
    setDeletingId(target.id)
    try {
      await deleteConversation(target.id)
      const rest = items.filter((item) => item.id !== target.id)
      setItems(rest)
      setThreads((prev) => {
        const next = { ...prev }
        delete next[target.id]
        return next
      })
      if (activeId === target.id) {
        // 删的是当前会话：取消正在进行的消息加载，切到剩下的第一个会话（没有就回到新对话）
        loadSeq.current += 1
        setLoadingThread(false)
        const nextId = rest[0]?.id ?? null
        setActiveId(nextId)
        writeConversationIdToUrl(nextId)
      }
      setDeleteTarget(null)
    } catch (error) {
      setDeleteTarget(null)
      if (error instanceof ClientApiError && error.code === 401) {
        expireSession('登录已过期，请重新登录')
      } else {
        setActionError(
          error instanceof Error ? error.message : '删除会话失败，请稍后再试',
        )
      }
    } finally {
      setDeletingId(null)
    }
  }

  function handleNew() {
    // 后端不允许直接建空会话：清空选中，下一条消息发出时自动创建
    setSidebarOpen(false)
    loadSeq.current += 1
    setLoadingThread(false)
    setActiveId(null)
    writeConversationIdToUrl(null)
    setDraft('')
    setActionError(null)
  }

  async function handleLoginSuccess(nextUser: SessionUser | null) {
    setLoginOpen(false)
    setLoginHint(null)
    setActionError(null)
    if (!nextUser) return

    setUser(nextUser)
    try {
      const list = await fetchConversations()
      setItems(list)
      // 登录后默认回到新对话；地址栏里的会话如果属于当前用户则保留选中
      const fromUrl = readConversationIdFromPath()
      const hit = fromUrl ? list.find((item) => item.id === fromUrl) : undefined
      if (hit) {
        setActiveId(hit.id)
      } else {
        setActiveId(null)
        if (fromUrl) writeConversationIdToUrl(null)
      }
    } catch (error) {
      if (error instanceof ClientApiError && error.code === 401) {
        expireSession()
      }
    }
  }

  async function handleLogout() {
    clearToken()
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null)
    loadSeq.current += 1
    setUser(null)
    setItems([])
    setActiveId(null)
    writeConversationIdToUrl(null)
    setThreads({})
    setDeletingId(null)
    setDeleteTarget(null)
    setDraft('')
    setLoadingThread(false)
    setActionError(null)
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
          writeConversationIdToUrl(id)
          setActionError(null)
          setSidebarOpen(false)
        }}
        onDelete={handleDelete}
        deletingId={deletingId}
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
            ) : hydrated ? (
              <button
                type="button"
                onClick={openLogin}
                className="rounded-lg border border-line bg-white px-3 py-1.5 text-[13px] text-ink-2 transition hover:bg-canvas"
              >
                登录
              </button>
            ) : null}
          </div>
        </header>

        <div ref={scrollRef} className="thin-scroll flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
            {!hydrated ? (
              <div className="mt-16 flex flex-col items-center text-center">
                <span className="size-6 animate-spin rounded-full border-2 border-line border-t-brand" />
                <p className="mt-3 text-[13px] text-ink-3">正在恢复登录状态…</p>
              </div>
            ) : loadingThread && messages.length === 0 ? (
              <div className="mt-16 flex flex-col items-center text-center">
                <span className="size-6 animate-spin rounded-full border-2 border-line border-t-brand" />
                <p className="mt-3 text-[13px] text-ink-3">正在加载消息…</p>
              </div>
            ) : messages.length === 0 ? (
              <p className="mt-24 text-center text-[13px] text-ink-3">
                {active ? '暂无消息' : '暂无会话'}
              </p>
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
            {actionError ? (
              <p
                role="alert"
                className="mb-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-[13px] text-red-600"
              >
                {actionError}
              </p>
            ) : null}

            <div className="flex items-end gap-2 rounded-2xl border border-line bg-white p-2 shadow-[0_10px_30px_-24px_rgba(17,24,39,0.5)] focus-within:border-brand/40 focus-within:ring-4 focus-within:ring-brand/10">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    void handleSend()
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
                onClick={() => void handleSend()}
                disabled={!draft.trim() || sending}
                aria-label="发送"
                className="grid size-9 shrink-0 place-items-center rounded-xl bg-linear-to-br from-brand to-brand-2 text-white transition hover:brightness-105 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {sending ? (
                  <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                ) : (
                  <svg viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M4 12h15" strokeLinecap="round" />
                    <path d="M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </button>
            </div>
            <p className="mt-2 text-center text-[12px] text-ink-3">
              {user
                ? '登录凭证保存在 localStorage，消息已落库（模型回复尚未接入）'
                : '未登录也能浏览界面，发送消息前需要先登录'}
            </p>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除会话"
        description={
          <>
            会话「
            <span className="font-medium text-ink">
              {deleteTarget?.title ?? '未命名'}
            </span>
            」里的消息会一起删除，删除后无法恢复。
          </>
        }
        confirmText="删除"
        loading={deleteTarget !== null && deletingId === deleteTarget.id}
        onConfirm={() => {
          void confirmDelete()
        }}
        onCancel={() => {
          if (!deletingId) setDeleteTarget(null)
        }}
      />

      <LoginDialog
        open={loginOpen}
        hint={loginHint ?? undefined}
        onClose={() => setLoginOpen(false)}
        onSuccess={(nextUser) => {
          void handleLoginSuccess(nextUser)
        }}
      />
    </div>
  )
}
