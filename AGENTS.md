# AGENTS.md

给在本仓库干活的 AI 助手看的说明。

> 文件底部两个 `BEGIN:nextjs-agent-*` 区块是 Next.js 自己写入的「托管块」，`next dev` / `next build`
> 时会被自动覆盖（见 `node_modules/next/dist/server/lib/generate-agent-files.js`）。
> **不要手改托管块**，要补规则就写在这个文件的上半部分。

## 这是什么项目

`agent-web` 是「agent-chat」的前端：一个跑在自己服务器上的网页版聊天 Agent。
首页就是聊天页：左栏会话列表、中间消息区、底部输入框；未登录也能看，只是发消息时会弹登录。

## 技术栈

Next 16.5（App Router）+ React 19 + TypeScript + Tailwind 4。
没有 UI 组件库，也没有状态管理库，样式全部是 Tailwind 原子类 + `globals.css` 里的几个自定义类。

## 目录

```
src/app/page.tsx              首页＝聊天页，Server Component，读登录态和会话列表
src/app/api/auth/login/       登录 Route Handler（校验 → 写 httpOnly Cookie）
src/app/api/auth/logout/      登出（删 Cookie）
src/components/ChatApp.tsx    客户端壳：消息、草稿、弹窗、侧栏状态都在这里
src/components/Sidebar.tsx    左栏会话列表（md 以上常驻，小屏抽屉）
src/components/LoginDialog.tsx 登录弹窗（遮罩 / Esc / 关闭按钮）
src/components/LoginForm.tsx  登录表单（弹窗内复用）
src/lib/auth.ts               登录态的唯一接缝
src/lib/conversations.ts      会话数据的唯一接缝
```

## 两条接缝：接后端只改这两个文件

- `src/lib/auth.ts` —— `getSessionUser` / `loginWithPassword` / `startSession` / `destroySession`
  - 后端直接返回 `Set-Cookie`：把 `startSession` 改成转发后端响应头
  - 后端返回 token：`loginWithPassword` 拿 token，`startSession` 写进 Cookie，`getSessionUser` 再拿它查 `/auth/me`
- `src/lib/conversations.ts` —— `getConversations(user)`：未登录返回空数组，登录返回示例数据；接后端时换成 `GET /conversations`

## 渲染与取数（硬约束）

- 首屏 HTML 由 Server Component 出；Client Component 只负责输入、发送、弹窗和本地状态，边界从叶子往上划
- 不用 `output: 'export'`（读 Cookie 要 Node 运行时，部署走 `next start`），不用 Pages Router
- 服务端取数用绝对地址 `AGENT_API_BASE`（compose 里的服务名），浏览器请求走相对路径 `/api/*`，两套 base 不要混用
- 现在是本地模拟登录：任意邮箱 + 6 位以上密码通过，Cookie 是 base64url(JSON) 且**没有签名**，不能带到生产

## 约定

- 界面文案、代码注释、文档一律中文
- 改完不启动 dev server，只跑 `npx next build` 做类型和构建校验
- 不要自动 `git add` / `git commit`，等用户明确说提交
- 浏览器会自动填充密码框，表单提交要从 `FormData` 读值，不要只信 React state

## 关于这份 Next.js（托管块的中文摘要）

这份 Next.js 的 API、约定和文件结构可能和模型训练数据里的不一样：**写代码前先读
`node_modules/next/dist/docs/` 里对应的文档**，并留意废弃警告。升级提示按 CLI 的说明处理，
除非用户明确表示不想升级。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
