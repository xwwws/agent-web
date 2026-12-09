import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // 刻意不配置 output: 'export' —— 登录态要在服务端读 Cookie，必须跑 Node 运行时（next start）。
  // standalone 是给容器用的：只把运行必需的文件收进 .next/standalone，镜像里不用塞整套 node_modules。
  output: 'standalone',
}

export default nextConfig
