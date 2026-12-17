/**
 * 服务端访问后端的唯一入口。
 *
 * 只在 Server Component 和 Route Handler 中使用；浏览器永远只请求本项目的 /api/*，
 * 不直接访问后端，也就不会碰到跨域和 CORS。
 */

const API_BASE = (
  process.env.AGENT_API_BASE ?? 'http://127.0.0.1:8000'
).replace(/\/+$/, '')

export type ApiEnvelope<T> = {
  code: number
  msg: string
  data: T
}

export class BackendError extends Error {
  code: number

  constructor(message: string, code: number) {
    super(message)
    this.name = 'BackendError'
    this.code = code
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  token?: string | null
  query?: Record<string, string | undefined | null>
  body?: unknown
}

/**
 * 请求后端接口，拆掉 {code, msg, data} 外壳直接返回 data。
 * 后端非 2xx 或 code != 200 时抛 BackendError，message 取后端的 msg。
 */
export async function requestBackend<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', token, query, body } = options

  const url = new URL(`${API_BASE}${path}`)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, value)
      }
    }
  }

  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    })
  } catch {
    throw new BackendError('无法连接后端服务，请确认后端已启动', 502)
  }

  let payload: ApiEnvelope<T> | null = null
  try {
    payload = (await res.json()) as ApiEnvelope<T>
  } catch {
    // 后端返回的不是 JSON（例如 nginx 502 页面），下面按状态码报错
  }

  if (!res.ok) {
    throw new BackendError(
      payload?.msg ?? `请求失败（${res.status}）`,
      payload?.code ?? res.status,
    )
  }
  if (payload && typeof payload.code === 'number' && payload.code !== 200) {
    throw new BackendError(payload.msg || '请求失败', payload.code)
  }

  return (payload?.data ?? null) as T
}

/**
 * 流式请求后端：只返回原始 Response，不读 body。
 * 供 Route Handler 把后端的 SSE 流透传给浏览器。
 */
export async function streamBackend(
  path: string,
  options: {
    method?: 'GET' | 'POST'
    token?: string | null
    body?: unknown
  } = {},
): Promise<Response> {
  const { method = 'POST', token, body } = options
  const headers: Record<string, string> = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  try {
    return await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    })
  } catch {
    throw new BackendError('无法连接后端服务，请确认后端已启动', 502)
  }
}

/** 把后端异常转成可以放进 NextResponse 的 {code, msg}。 */
export function toErrorPayload(error: unknown): { code: number; msg: string } {
  if (error instanceof BackendError) {
    return {
      code: error.code >= 400 && error.code < 600 ? error.code : 500,
      msg: error.message,
    }
  }
  return { code: 500, msg: '服务器内部错误' }
}
