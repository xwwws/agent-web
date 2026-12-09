# 只装产物，不在镜像里构建。
# 打镜像前必须先在本机跑一次 `npm run build`（产物在 .next/standalone 与 .next/static）。
# 少了产物 COPY 会直接失败 —— 这是故意的，别让镜像悄悄用旧代码。

FROM node:22-alpine

WORKDIR /app

ENV NODE_ENV=production \
  PORT=3000 \
  HOSTNAME=0.0.0.0 \
  NEXT_TELEMETRY_DISABLED=1

# 不用 root 跑应用
RUN addgroup -g 1001 -S nodejs \
  && adduser -S nextjs -u 1001

# standalone 自带精简过的 node_modules 和 server.js（等价于 next start）
COPY --chown=nextjs:nodejs .next/standalone ./
COPY --chown=nextjs:nodejs .next/static ./.next/static
COPY --chown=nextjs:nodejs public ./public

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

# standalone 产出的入口是 server.js（等价于 next start，但不需要全局 next）
CMD ["node", "server.js"]
