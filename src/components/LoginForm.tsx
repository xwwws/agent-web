'use client'

import { useEffect, useState } from 'react'
import type { SessionUser } from '@/lib/auth'
import { saveToken } from '@/lib/client-auth'

type Props = {
  /** 登录成功后的回调：token 已写入 localStorage，把用户信息交给上层更新界面 */
  onSuccess: (user: SessionUser | null) => void
}

type ApiPayload = {
  code?: number
  msg?: string
  data?: unknown
}

export default function LoginForm({ onSuccess }: Props) {
  const [email, setEmail] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [devCode, setDevCode] = useState<string | null>(null)
  const [countdown, setCountdown] = useState(0)
  const [sending, setSending] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setTimeout(() => setCountdown((value) => value - 1), 1000)
    return () => clearTimeout(timer)
  }, [countdown])

  async function handleSendCode() {
    if (sending || countdown > 0) return
    const trimmed = email.trim()
    if (!trimmed) {
      setError('请输入邮箱')
      return
    }

    setError(null)
    setSending(true)
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: trimmed }),
      })
      const data = (await res.json().catch(() => null)) as ApiPayload | null

      if (!res.ok) {
        setError(data?.msg ?? '发送验证码失败，请稍后再试')
        return
      }

      // 开发环境下后端会把验证码放在 data 里直接返回，方便本地联调
      const code = typeof data?.data === 'string' ? data.data : null
      setDevCode(code)
      if (code) setOtpCode(code)
      setCountdown(60)
    } catch {
      setError('网络异常，请确认服务已经启动')
    } finally {
      setSending(false)
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    // 浏览器自动填充有时不触发 onChange，提交时以 DOM 里的实际值为准
    const formData = new FormData(event.currentTarget)
    const submittedEmail = String(formData.get('email') ?? '').trim()
    const submittedCode = String(formData.get('otpCode') ?? '').trim()

    if (!submittedEmail) {
      setError('请输入邮箱')
      return
    }
    if (!/^\d{6}$/.test(submittedCode)) {
      setError('请输入 6 位数字验证码')
      return
    }

    setError(null)
    setPending(true)

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: submittedEmail,
          otpCode: submittedCode,
        }),
      })
      const data = (await res.json().catch(() => null)) as ApiPayload | null

      if (!res.ok) {
        setError(data?.msg ?? '登录失败，请稍后再试')
        return
      }

      const result = data?.data as
        | { token?: string; user?: SessionUser }
        | undefined
      if (result?.token) saveToken(result.token)

      onSuccess(result?.user ?? null)
    } catch {
      setError('网络异常，请确认服务已经启动')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="email"
          className="text-[13px] font-medium text-ink-2"
        >
          邮箱
        </label>
        <input
          id="email"
          name="email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={pending}
          className="h-11 rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink outline-none transition placeholder:text-ink-3 focus:border-brand/50 focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="otpCode"
          className="text-[13px] font-medium text-ink-2"
        >
          验证码
        </label>
        <div className="flex gap-2">
          <input
            id="otpCode"
            name="otpCode"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6 位数字"
            value={otpCode}
            onChange={(event) =>
              setOtpCode(event.target.value.replace(/\D/g, '').slice(0, 6))
            }
            disabled={pending}
            className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-white px-3.5 text-[15px] tracking-[0.2em] text-ink outline-none transition placeholder:tracking-normal placeholder:text-ink-3 focus:border-brand/50 focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
          />
          <button
            type="button"
            onClick={handleSendCode}
            disabled={sending || pending || countdown > 0 || !email.trim()}
            className="h-11 shrink-0 rounded-xl border border-line bg-white px-3.5 text-[13px] text-ink-2 transition hover:border-brand/40 hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending
              ? '发送中…'
              : countdown > 0
                ? `${countdown}s 后重发`
                : '获取验证码'}
          </button>
        </div>
      </div>

      {devCode ? (
        <p className="rounded-xl border border-dashed border-line bg-canvas px-3.5 py-2.5 text-[12px] leading-5 text-ink-3">
          开发环境验证码：<span className="font-mono text-ink-2">{devCode}</span>
          （已自动填入，5 分钟内有效）
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-600"
        >
          {error}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-brand to-brand-2 text-[15px] font-medium text-white shadow-[0_10px_24px_-12px_rgba(79,70,229,0.8)] transition hover:brightness-105 active:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? (
          <>
            <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            正在登录
          </>
        ) : (
          '登录'
        )}
      </button>
    </form>
  )
}
