# web-demo

环信 UIKit 5.x（`@emkit/vue`）Web 端示例工程，基于 Vue 3 + Vite + TypeScript + `easemob-websdk` 5.x。

## 功能展示

- **真实接入**：由 demo 初始化 `easemob-websdk` 5.x `ChatClient` 并注册所需 managers，调用 `defaultKit.setup(client, { tokenProvider })` 接入 UIKit。
- **AppServer 对接**：通过 `server-demo` 完成账号注册/登录与环信 IM Token 签发、自动续期（同时支持无服务器离线预览模式）。
- **双布局与双主题**：支持自适应 / 桌面三栏 / 移动单栏布局切换，以及浅色 / 深色主题切换。
- **扩展点演示**：
  - 加号面板通过 `actions.extend` 追加“红包”“投票”“收藏”自定义按钮，展示网格分页与自定义点击。
  - 监听 `feature.unavailable` 提示“下期见”，监听 `feature.custom` / `feedback` / `connection.changed` 统一由宿主 Toast 提示。
  - 通过 `override(Ops.contactSearchUser)` 演示业务侧搜索能力覆写。

## 本地运行

```bash
# 1. 先构建本地 @emkit/vue（在仓库根目录执行）
npm --prefix .. run build:vue

# 2. 启动配套 AppServer（可选，离线预览模式可跳过；详见 https://github.com/Easemob-Community/server-demo）
# cp .env.example .env -> 填写环信凭证 -> npm install && npm run dev（监听 http://localhost:3000）

# 3. 安装依赖并启动 demo
npm install
npm run dev
```
