import { NextResponse } from 'next/server'

/**
 * 登出：token 存在浏览器 localStorage，由前端自行清除。
 * 这里只顺手清掉旧版本留下的 httpOnly Cookie，避免升级后残留。
 */
export async function POST() {
  const response = NextResponse.json({ code: 200, msg: 'ok', data: null })
  response.cookies.delete('agent_session')
  return response
}
