# 安利市场网络图

**Amway Market Network** — 盛和团队内部使用的安利事业伙伴层级可视化工具。

> 真实会员、真实推荐关系、单棵树。帮团队成员记住自己的市场网络：上面是谁，下面有谁，谁在什么位置。

[![Status](https://img.shields.io/badge/status-MVP-green)](#当前状态)
[![Docs](https://img.shields.io/badge/docs-v0.4-blue)](docs/00-README.md)
[![License](https://img.shields.io/badge/license-Apache_2.0-blue)](#license)

---

## 这是什么

给盛和系统内部伙伴使用的 Web 应用：

- 每个会员是树里的一个节点，查看自己的祖先链和自己的子树
- 上级发注册链接，新人自己注册，自动挂到发链接的人下面
- 每个人只看自己可见的上下级；管理员看全树
- 树可无限平移、矢量缩放，默认以当前会员为中心
- 删除走申请、确认、暂缓、自动删除流程；回收站可恢复
- 手机 / 平板 / 桌面自适应；浏览器优先；可安装 PWA

不是安利官方系统，不是业绩/佣金系统，不是多团队 SaaS。

![手机端界面参考](docs/assets/bottom-sheet-mockup.png)

---

## 当前状态

- 规格 v0.4 已确认（2026-12-31），不再改需求
- 仓库已按 GitHub 标准初始化
- 布局算法核心已实现（TypeScript + Vitest；含 10,000 节点 / 1,000 层测试）
- PocketBase 后端：迁移、注册、登录、邀请链接、可见性、管理员建根/建节点
- 前端已接真实 API：登录、邀请注册、树、节点抽屉、发注册链接
- 折叠（深度 30/+10、宽度 10/+1、祖先链 30/+10）和搜索已接
- 删除申请状态机、回收站、恢复、管理员拒绝待确认申请
- 管理端：全树、成员、回收站、删除申请、职级、审计、资料编辑、重置密码已接
- PWA 已接：可安装、离线壳缓存、离线提示
- 头像上传、部署配置（`deploy/`）、`partnerctl` 已接
- 所有视图支持「重新折叠」

![真实 API 画布](docs/assets/tree-real.png)

看板：[ROADMAP.md](ROADMAP.md)

---

## 核心规则（只列最容易记错的）

| 项 | 规则 |
|---|---|
| 树 | 全站一棵树，一个根；根是真实会员 |
| 视角 | 会员只看祖先链 + 自己子树；管理员看全树 |
| 中轴 | 根的第一个孩子链，永远 `x = 0`；左右不越界 |
| 孩子排法 | 第 1 个正下方；第 2 个左 1；第 3 个右 1；第 4 个左 2；第 5 个右 2 |
| 让位 | 子树块重排，整块向中轴外侧平移，撞了继续移；父块递归；根不动 |
| 删除 | 会员对直接下级发起 → 对方变灰 → 同意/暂缓/拒绝；60 天无操作自动删 |
| 改挂 | 任何人（含管理员）不能改挂；只有系统在删除/恢复时动 `parent_id` |
| 恢复 | 按 `sponsor_id` 收回整棵子树；已删除后代仍保持删除 |
| 数据 | 软删除；永久保留；无清空/永久删除；只有初始化脚本能清库 |
| 节点显示 | 昵称（圆内，最多 3 字）+ 职级色 + 职级名称 + 子孙 N；折叠只显示“+”；资料抽屉显示相对层级 |

完整规则见 [01-产品说明](docs/01-产品说明.md) 和 [02-规格文档](docs/02-规格文档.md)。

---

## 技术栈

| 层 | 选型 |
|---|---|
| 前端 | React 19 + TypeScript + Vite |
| 画布 | React Flow (`@xyflow/react`) |
| 状态 | Zustand + TanStack Query |
| 后端 | PocketBase（Go + SQLite WAL） |
| 部署 | 宝塔 Nginx + systemd + Let's Encrypt |
| PWA | vite-plugin-pwa |
| 测试 | Vitest（布局、层级、折叠） |
| 仓库 | pnpm + GitHub Actions + GitHub Flow |

---

## 快速开始

前置：Node 24+、pnpm 10+。

```bash
git clone https://github.com/kylnwu/amway-market-network.git
cd amway-market-network
pnpm install
pnpm dev
```

打开 http://localhost:5173。

更多说明见 [03-开发文档](docs/03-开发文档.md)。

---

## 仓库结构

```
.
├── .github/                 # CI、Issue/PR 模板、Dependabot
├── docs/                    # 产品、规格、开发、决策记录
│   ├── 00-README.md
│   ├── 01-产品说明.md
│   ├── 02-规格文档.md
│   ├── 03-开发文档.md
│   ├── 04-决策记录.md
│   └── assets/
├── web/                     # 前端（成员端 + 管理端）
├── server/                  # PocketBase 迁移与 hooks
├── bin/                     # partnerctl 运维脚本
├── deploy/                  # systemd、Nginx、备份脚本、部署说明
└── scripts/                 # PocketBase 下载脚本
```

---

## 开发流程

本项目按 GitHub 仓库标准开发：

- 分支：`main` 保护，所有改动走 PR；分支名 `feat/`、`fix/`、`docs/`、`chore/`
- 提交：Conventional Commits（`feat: ...`、`fix: ...`、`docs: ...`）
- PR：关联 Issue、说明改动、跑 CI、附截图（涉及 UI 时）
- 合并：Squash merge；至少 1 个 Review；CI 全绿
- 发布：SemVer 标签 + CHANGELOG
- 安全：不提交密钥、`.env`、`pb_data`
- 细节见 [CONTRIBUTING.md](CONTRIBUTING.md)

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

---

## License

Apache License 2.0 — 见 [LICENSE](LICENSE)。

Copyright 2026 盛和系统，见 [NOTICE](NOTICE)。
