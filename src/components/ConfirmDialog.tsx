'use client'

import { useEffect, type ReactNode } from 'react'

type Props = {
  open: boolean
  title: string
  description: ReactNode
  confirmText?: string
  cancelText?: string
  /** 确认操作进行中：按钮转圈、禁止重复点击和关闭弹窗 */
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmText = '确认',
  cancelText = '取消',
  loading = false,
  onConfirm,
  onCancel,
}: Props) {
  useEffect(() => {
    if (!open) return
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !loading) onCancel()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, loading, onCancel])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-ink/30 backdrop-blur-sm"
        onClick={() => {
          if (!loading) onCancel()
        }}
        aria-hidden="true"
      />

      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="relative w-full max-w-[380px] rounded-3xl border border-line bg-surface p-6 shadow-[0_40px_90px_-50px_rgba(17,24,39,0.7)]"
      >
        <div className="flex items-start gap-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-red-50 text-red-500">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 7h14M10 11v6M14 11v6" strokeLinecap="round" />
              <path d="M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>

          <div className="min-w-0 flex-1">
            <h2
              id="confirm-dialog-title"
              className="text-[16px] font-semibold tracking-tight text-ink"
            >
              {title}
            </h2>
            <div
              id="confirm-dialog-desc"
              className="mt-1.5 text-[13px] leading-5 text-ink-2"
            >
              {description}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            autoFocus
            className="h-9 rounded-xl border border-line bg-white px-4 text-[13px] text-ink-2 transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="inline-flex h-9 min-w-[76px] items-center justify-center gap-1.5 rounded-xl bg-red-500 px-4 text-[13px] font-medium text-white shadow-[0_10px_24px_-14px_rgba(239,68,68,0.9)] transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading ? (
              <span className="size-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : null}
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  )
}
