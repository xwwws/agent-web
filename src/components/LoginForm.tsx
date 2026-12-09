'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

type Props = {
  /** 登录成功后的回调：由弹窗负责关闭自己，再让服务端重新渲染 */
  onSuccess: () => void
}

export default function LoginForm({ onSuccess }: Props) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    // 浏览器自动填充有时不触发 onChange，state 里可能还是空串；
    // 提交时以 DOM 里的实际值为准，避免「看起来填了却提交空值」。
    const formData = new FormData(event.currentTarget)
    const submittedEmail = String(formData.get('email') ?? '').trim()
    const submittedPassword = String(formData.get('password') ?? '')

    setError(null)
    setPending(true)

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: submittedEmail,
          password: submittedPassword,
        }),
      })
      const data = (await res.json().catch(() => null)) as
        | { message?: string }
        | null

      if (!res.ok) {
        setError(data?.message ?? '登录失败，请稍后再试')
        return
      }

      onSuccess()
      // 让服务端重新渲染：会话列表、侧栏用户信息都靠它刷新
      router.refresh()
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
          placeholder=""
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={pending}
          className="h-11 rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink outline-none transition placeholder:text-ink-3 focus:border-brand/50 focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="password"
          className="text-[13px] font-medium text-ink-2"
        >
          密码
        </label>
        <input
          id="password"
          name="password"
          type="password"
          placeholder="至少 6 位"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={pending}
          className="h-11 rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink outline-none transition placeholder:text-ink-3 focus:border-brand/50 focus:ring-4 focus:ring-brand/10 disabled:bg-canvas"
        />
      </div>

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
