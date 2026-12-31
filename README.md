<p align="center">
  <img src="web/public/icons/icon-512.png" width="92" height="92" alt="安利市场网络图" />
</p>

<h1 align="center">安利市场网络图</h1>

<p align="center">
  <strong>把一张记在脑子里的市场网络，变成一棵随时能看的树。</strong><br />
  <code>Amway Market Network</code> · 给盛和团队用的伙伴关系可视化工具<br />
  <sub>An open-source visual network tree for Amway business partners.</sub>
</p>

<p align="center">
  <a href="https://github.com/kylnwu/amway-market-network/actions/workflows/ci.yml"><img src="https://github.com/kylnwu/amway-market-network/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-blue.svg" alt="License: Apache 2.0" /></a>
  <a href="web/package.json"><img src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white" alt="React 19" /></a>
  <a href="web/package.json"><img src="https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="server"><img src="https://img.shields.io/badge/PocketBase-0.40-46b0a5" alt="PocketBase 0.40" /></a>
  <a href="web/vite.config.ts"><img src="https://img.shields.io/badge/PWA-ready-5A0FC8" alt="PWA ready" /></a>
</p>

<p align="center">
  <img src="docs/assets/tree-real.png" width="880" alt="会员视图：树形网络、节点抽屉和迷你地图" />
</p>

## 为什么要做这个

在一个靠推荐关系连接起来的团队里，最难维护的不是名单，而是关系：

- 新人不知道自己的推荐人上面还有谁；
- 老人换手机、离队之后，一条关系链就断了；
- 团队大了以后，谁在谁下面、谁还在、谁是什么职级，全靠记忆和微信群；
- 表格能存数据，但看不到一棵树的形状。

**安利市场网络图** 就是为了解决这件事：每个会员是树上的一个节点，登录后看到自己的祖先链和子树；管理员能看到整棵树，并且所有操作都有痕迹、可恢复。

> [!NOTE]
> 这是一个给盛和团队内部使用的开源复刻版，**不是安利官方系统**，也不处理业绩、佣金、订单或多团队 SaaS 场景。

---

## 一眼看懂的功能

- **🌳 树形网络画布** — 根固定在中轴，孩子按“正下方、左 1、右 1、左 2、右 2……”展开；子树块碰撞时整块向外让位，父块递归重排；支持无限平移、矢量缩放、迷你地图。
- **🧭 只看该看的** — 会员只能看到自己的祖先链和子树；管理员看全树；搜索同样只返回可见范围内的节点。
- **🔗 邀请注册** — 上级发注册链接，7 天有效、可多人使用、最多 10 条；新人自己填资料，提交后自动挂到创建人下面并自动登录。
- **🗑 删除有状态机** — 待确认 → 暂缓 30/60 天 → 同意 / 拒绝 / 撤回 / 到期自动删除；管理员可以拒绝待确认申请，也可以强制删除和恢复。
- **🛠 管理端** — 全树画布、成员管理、回收站、删除申请、职级管理、全站注册链接、默认职级、审计日志、资料编辑、重置密码；另有独立入口 `/admin.html`。
- **🔔 站内通知** — 删除申请流转会写入通知；会员端可查看未读数、逐条已读或全部已读。
- **🪪 会员资料** — 昵称、头像、性别、微信、城市、加入日期、职级、备注；会员自己可改，手机号仅管理员可改；头像 ≤2MB，服务端会裁剪重编码为 256×256 JPEG 并去掉 EXIF。
- **📱 PWA + 三端** — 手机底部抽屉，桌面右侧面板；可安装、离线壳缓存、离线提示；不缓存 API 数据。
- **⚡ 跑得动 10,000 个节点** — 布局单测覆盖 10,000 节点 / 1,000 层；树接口约 0.4 秒；大画布布局走 Web Worker，只渲染视口内节点，生产构建 10k 全展开首屏约 2.6 秒。

---

## 给开发者的看点

这不只是一个“树形 Demo”，而是一个完整的小型产品样本：

| 看点 | 在哪里 |
|---|---|
| React Flow 上的确定性树布局：中轴墙、子树块碰撞、递归让位 | [`web/src/features/tree/layout.ts`](web/src/features/tree/layout.ts) |
| 10,000 节点 / 1,000 层布局单测 | [`web/src/features/tree/layout.test.ts`](web/src/features/tree/layout.test.ts) |
| 折叠预算：深度 30/+10、宽度 10/+1、祖先链 30/+10 | [`web/src/features/tree/collapse.ts`](web/src/features/tree/collapse.ts) |
| 用 PocketBase `pb_hooks` 写完整业务状态机 | [`server/pb_hooks/main.pb.js`](server/pb_hooks/main.pb.js) |
| 软删除、按 `sponsor` 恢复整棵子树 | [`server/pb_hooks/lib.js`](server/pb_hooks/lib.js) |
| 大画布：Web Worker 布局、`onlyRenderVisibleElements`、小地图阈值 | [`web/src/features/tree/useTreeLayout.ts`](web/src/features/tree/useTreeLayout.ts) |
| PWA、离线页、Service Worker 预缓存 | [`web/vite.config.ts`](web/vite.config.ts) |
| 部署：systemd + Nginx + 备份脚本 + `partnerctl` | [`deploy/`](deploy/) / [`bin/partnerctl`](bin/partnerctl) |

如果你正在研究 **React Flow 大规模树、PocketBase 自定义路由、邀请注册、软删除状态机或 PWA**，这个仓库可以直接当参考实现。

---

## 截图

| 管理端全树 | 职级管理 |
|---|---|
| <img src="docs/assets/admin-tree.png" width="420" alt="管理端全树画布" /> | <img src="docs/assets/admin-ranks.png" width="420" alt="职级管理" /> |

| 审计日志 | 重新折叠后的会员视图 |
|---|---|
| <img src="docs/assets/admin-audit.png" width="420" alt="审计日志" /> | <img src="docs/assets/member-refold.png" width="420" alt="会员视图" /> |

| 手机端 | 平板 |
|---|---|
| <img src="docs/assets/mobile-tree.png" width="260" alt="手机端树形画布" /> | <img src="docs/assets/tablet-tree.png" width="420" alt="平板端树形画布" /> |

---

## 核心规则（只列最容易记错的）

| 项 | 规则 |
|---|---|
| 树 | 全站一棵树，一个根；根是真实会员，不是虚拟节点 |
| 视角 | 会员只看祖先链 + 自己子树；管理员看全树 |
| 中轴 | 根的第一个孩子链永远 `x = 0`；左右分支不越界、不穿越中轴 |
| 孩子排法 | 第 1 个正下方；第 2 个左 1；第 3 个右 1；第 4 个左 2；第 5 个右 2 |
| 让位 | 子树块重排，整块向中轴外侧平移，撞了继续移；父块递归；根不动 |
| 删除 | 会员只能对直接下级发起 → 目标变灰 → 同意/暂缓/拒绝；60 天无操作自动删 |
| 改挂 | 任何人（含管理员）不能改挂；只有系统在删除/恢复时动 `parent_id` |
| 恢复 | 按 `sponsor_id` 收回整棵子树；已删除后代仍保持删除 |
| 数据 | 软删除；永久保留；回收站不提供“清空”；只有初始化脚本能清库 |
| 节点显示 | 昵称（圆内最多 3 字）+ 职级色 + 职级名称 + 子孙 N；折叠只显示“+”；资料抽屉显示相对层级 |

完整规则见 [01-产品说明](docs/01-产品说明.md) 和 [02-规格文档](docs/02-规格文档.md)。

---

## 架构

```mermaid
flowchart LR
    subgraph Client["浏览器 / PWA"]
        UI["React 19<br/>React Flow + Zustand + TanStack Query"]
    end
    subgraph Server["PocketBase 0.40"]
        API["/api/*<br/>自定义路由"]
        Hooks["pb_hooks<br/>权限 / 树 / 删除状态机 / 审计"]
        DB[("SQLite WAL")]
        Files["头像存储"]
    end
    UI -->|"fetch /api"| API
    API --> Hooks
    Hooks --> DB
    Hooks --> Files
```

| 层 | 选型 |
|---|---|
| 前端 | React 19 + TypeScript + Vite |
| 画布 | React Flow (`@xyflow/react`) |
| 状态 | Zustand + TanStack Query |
| 后端 | PocketBase 0.40（Go 单二进制）+ SQLite WAL |
| PWA | `vite-plugin-pwa` |
| 测试 | Vitest（布局 / 折叠 / 层级） |
| 部署 | 宝塔 Nginx + systemd + Let's Encrypt |
| 工具链 | pnpm + GitHub Actions + GitHub Flow |

---

## 快速开始

前置：**Node 24+、pnpm 10+、Python 3**（仅 `partnerctl` 需要）。

```bash
git clone https://github.com/kylnwu/amway-market-network.git
cd amway-market-network
pnpm install
```

### 1. 启动 PocketBase 后端

```bash
# 下载 PocketBase 0.40.6 到 server/bin/（脚本默认 Linux amd64）
./scripts/download-pocketbase.sh

./server/bin/pocketbase serve \
  --http=127.0.0.1:8090 \
  --dir=./server/pb_data \
  --migrationsDir=./server/pb_migrations \
  --hooksDir=./server/pb_hooks
```

### 2. 创建管理员（首次一次）

```bash
./server/bin/pocketbase superuser upsert admin@example.com 'ChangeMe123!' \
  --dir=./server/pb_data
```

### 3. 启动前端

```bash
pnpm dev
```

打开 <http://localhost:5173>；管理端在 <http://localhost:5173/admin>。

首次进入 `/admin`，用刚创建的超级管理员登录，创建根节点；之后由根节点发注册链接邀请会员。Vite 已把 `/api` 代理到 `127.0.0.1:8090`。

> 其它平台（macOS / Windows / arm64）请从 [PocketBase Releases](https://github.com/pocketbase/pocketbase/releases) 下载对应二进制，放到 `server/bin/pocketbase`。

验证本地质量：

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

浏览器 E2E 和并发压测（需要先启动本地 PocketBase 与 Vite）：

```bash
CHROME_BIN=/usr/bin/google-chrome pnpm test:e2e
LOAD_BASE_URL=http://127.0.0.1:8090 pnpm test:load
```

更多说明见 [03-开发文档](docs/03-开发文档.md)。

---

## 文档

| 文档 | 内容 |
|---|---|
| [00-README](docs/00-README.md) | 文档索引 |
| [01-产品说明](docs/01-产品说明.md) | 定位、角色、流程、权限、视觉 |
| [02-规格文档](docs/02-规格文档.md) | 数据模型、布局算法、删除状态机、接口 |
| [03-开发文档](docs/03-开发文档.md) | 技术选型、实现要点、部署、测试 |
| [04-决策记录](docs/04-决策记录.md) | 最终口径、修正/作废清单 |
| [ROADMAP](ROADMAP.md) | 里程碑与当前进度 |
| [部署说明](deploy/README.md) | 宝塔 + Nginx + systemd + Let's Encrypt + 备份 |
| [CONTRIBUTING](CONTRIBUTING.md) | 分支模型、提交规范、PR 要求 |
| [SECURITY](SECURITY.md) | 漏洞报告方式与安全边界 |

---

## 仓库结构

```
.
├── .github/                 # CI、Issue/PR 模板、Dependabot
├── docs/                    # 产品、规格、开发、决策记录、截图
├── web/                     # 前端（会员端 + 管理端）
├── server/                  # PocketBase 迁移与 hooks
├── bin/                     # partnerctl 运维脚本
├── deploy/                  # systemd、Nginx、备份脚本、部署说明
├── e2e/                     # Playwright 浏览器冒烟测试
└── scripts/                 # PocketBase 下载、并发压测脚本
```

---

## 当前状态

- ✅ **v0.1.0 MVP**：注册/登录、邀请链接、树、折叠、搜索、删除状态机、回收站、恢复、管理端、职级、审计、资料编辑、重置密码、头像、通知、独立管理端、PWA。
- 🧪 **已经验证**：本地 `lint / typecheck / test / build` 全绿；13 个单元测试；Playwright E2E 2 条；200 并发读 / 100 并发写压测 0 失败；10,000 节点布局与浏览器渲染压测；手机 / 平板 / 桌面浏览器实测。
- 🚧 **下一步**：真实服务器上线冒烟（宝塔 Nginx / systemd / HTTPS / 备份 cron）。

完整里程碑见 [ROADMAP.md](ROADMAP.md)；变更记录见 [CHANGELOG.md](CHANGELOG.md)。

---

## 参与贡献

- 发现 bug 或有新想法：直接开 [Issue](https://github.com/kylnwu/amway-market-network/issues)；
- 想改代码：Fork → 建 `feat/` / `fix/` / `docs/` 分支 → 提 PR，先读 [CONTRIBUTING.md](CONTRIBUTING.md)；
- 改动涉及权限、数据模型、删除状态机、布局算法时，请先在 Issue 里说清楚；
- 安全问题不要公开 Issue，按 [SECURITY.md](SECURITY.md) 私下报告；
- 如果这个项目对你有一点点帮助，点个 ⭐ **Star** 就是最好的支持。

---

## License

[Apache License 2.0](LICENSE) © 2026 盛和系统，见 [NOTICE](NOTICE)。
