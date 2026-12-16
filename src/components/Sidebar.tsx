'use client'

import type { SessionUser } from '@/lib/auth'
import type { Conversation } from '@/lib/conversations'

type Props = {
  items: Conversation[]
  activeId: string | null
  user: SessionUser | null
  open: boolean
  onSelect: (id: string) => void
  onDelete: (id: string) => void
  deletingId: string | null
  onNew: () => void
  onLogin: () => void
  onLogout: () => void
  onClose: () => void
}

export default function Sidebar({
  items,
  activeId,
  user,
  open,
  onSelect,
  onDelete,
  deletingId,
  onNew,
  onLogin,
  onLogout,
  onClose,
}: Props) {
  return (
    <>
      {open ? (
        <div
          className="fixed inset-0 z-30 bg-ink/25 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-68 shrink-0 flex-col border-r border-line/80 bg-white/80 backdrop-blur transition-transform duration-200 md:static md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-7 place-items-center rounded-lg bg-linear-to-br from-brand to-brand-2 text-[13px] font-semibold text-white">
              A
            </span>
            <span className="text-[14px] font-medium text-ink">Agent Chat</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="收起侧栏"
            className="grid size-7 place-items-center rounded-lg text-ink-3 transition hover:bg-canvas hover:text-ink-2 md:hidden"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="px-3">
          <button
            type="button"
            onClick={onNew}
            className="flex h-10 w-full items-center gap-2 rounded-xl border border-dashed border-line px-3 text-[13px] text-ink-2 transition hover:border-brand/40 hover:bg-brand-soft hover:text-brand"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
            新对话
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between px-4">
          <span className="text-[11px] font-medium tracking-wide text-ink-3">
            全部会话
          </span>
          <span className="text-[11px] text-ink-3">{items.length}</span>
        </div>

        <div className="thin-scroll mt-1 flex-1 overflow-y-auto px-2 pb-2">
          {items.length === 0 ? (
            <div className="mx-2 mt-2 rounded-xl border border-dashed border-line px-3 py-6 text-center">
              <p className="text-[12px] text-ink-2">还没有会话</p>
              <p className="mt-1 text-[11px] leading-5 text-ink-3">
                {user ? '点上面「新对话」开始' : '登录后会显示历史对话'}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {items.map((item) => {
                const isActive = item.id === activeId
                const isDeleting = item.id === deletingId
                return (
                  <li key={item.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => onSelect(item.id)}
                      className={`w-full rounded-xl px-3 py-2 pr-9 text-left transition ${
                        isActive
                          ? 'bg-brand-soft text-brand'
                          : 'text-ink-2 hover:bg-canvas'
                      }`}
                    >
                      <span className="block truncate text-[13px] leading-5">
                        {item.title}
                      </span>
                      <span
                        className={`mt-0.5 block text-[11px] ${
                          isActive ? 'text-brand/70' : 'text-ink-3'
                        }`}
                      >
                        {item.updatedAtLabel}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      disabled={isDeleting}
                      aria-label={`删除会话 ${item.title}`}
                      title="删除会话"
                      className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-ink-3 opacity-0 transition hover:bg-red-50 hover:text-red-500 focus-visible:opacity-100 group-hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-100"
                    >
                      {isDeleting ? (
                        <span className="size-3.5 animate-spin rounded-full border-2 border-line border-t-brand" />
                      ) : (
                        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M5 7h14M10 11v6M14 11v6" strokeLinecap="round" />
                          <path d="M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-line/80 p-3">
          {user ? (
            <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-[13px] font-medium text-brand">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] text-ink">{user.name}</p>
                <p className="truncate text-[11px] text-ink-3">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="shrink-0 rounded-lg px-2 py-1 text-[12px] text-ink-3 transition hover:bg-canvas hover:text-ink-2"
              >
                退出
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onLogin}
              className="flex h-10 w-full items-center justify-center rounded-xl bg-linear-to-r from-brand to-brand-2 text-[13px] font-medium text-white shadow-[0_10px_24px_-14px_rgba(79,70,229,0.9)] transition hover:brightness-105"
            >
              登录
            </button>
          )}
        </div>
      </aside>
    </>
  )
}
