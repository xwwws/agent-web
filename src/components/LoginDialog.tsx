'use client'

import { useEffect } from 'react'
import type { SessionUser } from '@/lib/auth'
import LoginForm from './LoginForm'

type Props = {
  open: boolean
  hint?: string
  onClose: () => void
  onSuccess: (user: SessionUser | null) => void
}

export default function LoginDialog({ open, hint, onClose, onSuccess }: Props) {
  useEffect(() => {
    if (!open) return
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-ink/30 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-dialog-title"
        className="relative w-full max-w-[400px] rounded-3xl border border-line bg-surface p-6 shadow-[0_40px_90px_-50px_rgba(17,24,39,0.7)] sm:p-7"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="absolute top-4 right-4 grid size-8 place-items-center rounded-lg text-ink-3 transition hover:bg-canvas hover:text-ink-2"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          </svg>
        </button>

        <h2
          id="login-dialog-title"
          className="text-[20px] font-semibold tracking-tight text-ink"
        >
          登录
        </h2>
        <p className="mt-1.5 text-[13px] text-ink-2">
          登录后会话会保存到你的账号下
        </p>

        {hint ? (
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] text-amber-700">
            {hint}
          </p>
        ) : null}

        <div className="mt-5">
          <LoginForm onSuccess={onSuccess} />
        </div>

        <p className="mt-5 rounded-xl border border-dashed border-line bg-canvas px-3.5 py-2.5 text-[12px] leading-5 text-ink-3">
          输入邮箱获取验证码即可登录，未注册的邮箱会自动创建账号。验证码 5
          分钟内有效，开发环境会直接显示在表单里。
        </p>
      </div>
    </div>
  )
}
