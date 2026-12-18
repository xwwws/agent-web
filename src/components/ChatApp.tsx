'use client'

import { useEffect, useRef, useState, type ClipboardEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { SessionUser } from '@/lib/auth'
import {
  ClientApiError,
  deleteConversation,
  fetchConversations,
  fetchMe,
  fetchMessages,
  streamChat,
} from '@/lib/client-api'
import { clearToken, getToken } from '@/lib/client-auth'
import { formatTimeLabel, mapMessage } from '@/lib/conversations'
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

/** 粘贴到输入框里的图片（DataURL 预览，暂存本地） */
type PastedImage = {
  id: string
  name: string
  url: string
  size: number
}

function createImageId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export default function ChatApp({ initialConversationId = null }: Props) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [items, setItems] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState<string | null>(initialConversationId)
  // 每个会话的消息按会话 id 缓存；选中会话时按需从后端查询
  const [threads, setThreads] = useState<Record<string, ChatMessage[]>>({})
  const [draft, setDraft] = useState('')
  const [images, setImages] = useState<PastedImage[]>([])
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
    setImages([])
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
  // local_ 前缀是前端乐观创建的临时会话，后端不存在，跳过
  useEffect(() => {
    if (!user || !activeId) return
    if (activeId.startsWith('local_')) return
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

  // 流式增量时消息条数不变、只有最后一条内容在增长，所以把内容长度也放进依赖
  const lastMessageLength = messages[messages.length - 1]?.content.length ?? 0
  useEffect(() => {
    const node = scrollRef.current
    if (node) node.scrollTop = node.scrollHeight
  }, [messages.length, lastMessageLength, activeId])

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const clipboard = event.clipboardData
    if (!clipboard) return

    const files: File[] = []
    for (const item of Array.from(clipboard.items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) files.push(file)
      }
    }
    if (files.length === 0) return
    // 剪贴板里同时带文字（比如从网页复制）时，按普通文本粘贴，不拦截
    if (clipboard.getData('text/plain').trim()) return

    event.preventDefault()
    for (const file of files) {
      const reader = new FileReader()
      reader.onload = () => {
        const url = typeof reader.result === 'string' ? reader.result : ''
        if (!url) return
        setImages((prev) => [
          ...prev,
          {
            id: createImageId(),
            name: file.name || '粘贴的图片',
            url,
            size: file.size,
          },
        ])
      }
      reader.readAsDataURL(file)
    }
  }

  function removeImage(id: string) {
    setImages((prev) => prev.filter((image) => image.id !== id))
  }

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

    // 新对话：前端先乐观创建一个 local_ 前缀的临时会话，用户立刻进入这个会话页面
    const isNewChat = activeId === null
    const localId = isNewChat ? `local_${createImageId()}` : null
    const sessionKey = localId ?? activeId as string

    if (localId) {
      const nowLabel = formatTimeLabel(new Date().toISOString())
      setItems((prev) => [
        { id: localId, title: text, updatedAtLabel: nowLabel, messages: [] },
        ...prev,
      ])
      setActiveId(localId)
      writeConversationIdToUrl(localId)
    }

    const userMessage: ChatMessage = {
      id: createImageId(),
      role: 'user',
      content: text,
    }
    const assistantId = createImageId()
    let resolvedId: string | null = activeId
    setThreads((prev) => ({
      ...prev,
      [sessionKey]: [
        ...(prev[sessionKey] ?? []),
        userMessage,
        { id: assistantId, role: 'assistant', content: '' },
      ],
    }))

    try {
      // 新对话给后端传 null，让后端创建真实会话；local_ id 只在前端本地用
      await streamChat(isNewChat ? null : activeId, text, {
        onConversation: (conversation) => {
          const conversationId = conversation.id
          resolvedId = conversationId
          // 首帧拿到真实会话（id + 后端生成或已有的标题）
          if (localId) {
            // 1. threads：临时 key → 真实 id
            setThreads((prev) => {
              const pending = prev[localId] ?? []
              const { [localId]: _removed, ...rest } = prev
              return {
                ...rest,
                [conversationId]: [...(rest[conversationId] ?? []), ...pending],
              }
            })
            // 2. 侧栏会话项：local_ id → 真实 id，标题和更新时间以服务端为准
            // （乐观项标题先放的是用户消息原文，这里换成后端生成的会话标题）
            setItems((prev) =>
              prev.map((item) =>
                item.id === localId
                  ? {
                      ...item,
                      id: conversationId,
                      title: conversation.title,
                      updatedAtLabel: conversation.updatedAtLabel,
                    }
                  : item,
              ),
            )
          } else {
            // 已有会话：后端同样回传 conversationInfo，以服务端标题刷新侧栏项
            setItems((prev) =>
              prev.map((item) =>
                item.id === conversationId
                  ? {
                      ...item,
                      title: conversation.title,
                      updatedAtLabel: conversation.updatedAtLabel,
                    }
                  : item,
              ),
            )
          }
          setActiveId(conversationId)
          writeConversationIdToUrl(conversationId)
        },
        onDelta: (delta) => {
          const targetId = resolvedId ?? sessionKey
          setThreads((prev) => ({
            ...prev,
            [targetId]: (prev[targetId] ?? []).map((m) =>
              m.id === assistantId ? { ...m, content: m.content + delta } : m,
            ),
          }))
        },
        onDone: (message) => {
          const saved = mapMessage(message)
          const targetId = resolvedId ?? sessionKey
          // 用落库后的真实消息替换临时 assistant 消息（拿到真实 id 和内容）
          setThreads((prev) => ({
            ...prev,
            [targetId]: (prev[targetId] ?? []).map((m) =>
              m.id === assistantId ? saved : m,
            ),
          }))
        },
      })
    } catch (error) {
      // 发送失败：移除乐观插入的会话项和消息，把内容还给输入框
      const failedKey = resolvedId ?? sessionKey
      setThreads((prev) => ({
        ...prev,
        [failedKey]: (prev[failedKey] ?? []).filter(
          (m) => m.id !== userMessage.id && m.id !== assistantId,
        ),
      }))
      if (localId) {
        setItems((prev) => prev.filter((item) => item.id !== failedKey))
        setActiveId(null)
        writeConversationIdToUrl(null)
      }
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
    setImages([])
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
            {!user && hydrated ? (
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
              <div className="mt-16 flex flex-col items-center text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-linear-to-br from-brand to-brand-2 text-2xl text-white shadow-[0_16px_36px_-20px_rgba(79,70,229,0.9)]">
                  ✦
                </span>
                <h2 className="mt-5 text-xl font-medium text-ink">
                  {user ? `你好，${user.name}` : '开始和 Agent 聊聊'}
                </h2>
                <p className="mt-2 max-w-sm text-[14px] leading-6 text-ink-2">
                  {user
                    ? '输入消息开始新对话，后端会自动创建会话并保存消息。模型回复还没接入。'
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
                    <div className="md-body max-w-[80%] rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-2.5 text-[15px] leading-6 text-ink">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {message.content}
                      </ReactMarkdown>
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

            <div className="rounded-2xl border border-line bg-white p-2 shadow-[0_10px_30px_-24px_rgba(17,24,39,0.5)] focus-within:border-brand/40 focus-within:ring-4 focus-within:ring-brand/10">
              {images.length > 0 ? (
                <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
                  {images.map((image) => (
                    <div
                      key={image.id}
                      title={image.name}
                      className="group relative size-16 overflow-hidden rounded-xl border border-line bg-canvas"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={image.url}
                        alt={image.name}
                        className="size-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(image.id)}
                        aria-label="移除图片"
                        className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-ink/60 text-white opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100"
                      >
                        <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                        </svg>
                      </button>
                    </div>
                  ))}
                  <span className="text-[12px] leading-5 text-ink-3">
                    图片已粘贴到输入框，暂存本地；后端还没接图片上传接口，发送时只发文字
                  </span>
                </div>
              ) : null}

              <div className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onPaste={handlePaste}
                onKeyDown={(event) => {
                  // 输入法合成期间（中文选字等）按 Enter 是确认候选词，不是发送
                  if (event.nativeEvent.isComposing) return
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
