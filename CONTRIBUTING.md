# 贡献指南

感谢参与「安利市场网络图」。本项目按 GitHub 仓库标准开发：主分支保护、Issue 驱动、PR 合并、CI 门禁、SemVer 发布。

---

## 1. 开始之前

- 先读 [README](README.md) 和 [docs/02-规格文档](docs/02-规格文档.md)
- 任何需求变更先开 Issue，不要在 PR 里偷偷改需求
- 涉及数据模型、权限、删除状态机、布局算法，必须得到维护者确认

---

## 2. 分支模型

| 分支 | 用途 |
|---|---|
| `main` | 始终可发布；受保护，不允许直接 push |
| `feat/<short-desc>` | 新功能 |
| `fix/<short-desc>` | 修 bug |
| `docs/<short-desc>` | 文档 |
| `chore/<short-desc>` | 构建、依赖、CI |
| `release/<version>` | 可选，发布准备 |

命名示例：`feat/tree-layout-engine`、`fix/delete-cooldown`、`docs/node-display`。

---

## 3. 提交信息

使用 [Conventional Commits](https://www.conventionalcommits.org/)：

```
type(scope): subject

body

footer
```

常用 type：`feat`、`fix`、`docs`、`test`、`refactor`、`chore`、`perf`、`build`、`ci`。

示例：

```
feat(layout): implement block reflow with axis wall
fix(deletion): block duplicate pending requests
docs(spec): clarify restore semantics
test(layout): add random 2000-node collision tests
```

- 主题用祈使句，不超过 72 字
- 不写“update”“fix bug”这种空话
- 关联 Issue：`Closes #123`

---

## 4. Issue

- Bug：用 Bug report 模板，写清复现步骤、期望、实际、环境
- 功能：用 Feature request 模板，写清背景、方案、验收
- 大改动先开 `design` Issue，讨论后再写代码
- 标签：`bug`、`enhancement`、`docs`、`good first issue`、`blocked`

---

## 5. Pull Request

PR 必须满足：

- [ ] 关联 Issue（`Closes #...`）
- [ ] 标题符合 Conventional Commits
- [ ] 描述写清“改了什么、为什么、怎么验证”
- [ ] 有测试（布局、状态机、可见性、接口）
- [ ] 有截图/GIF（UI 改动）
- [ ] CI 全绿
- [ ] 至少 1 个 Review
- [ ] 不提交密钥、`.env`、`pb_data`、备份文件
- [ ] 文档同步更新（行为、接口、数据模型）

合并方式：Squash merge。合并后删除分支。

---

## 6. 本地检查

```bash
cd web
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

CI 会跑同样检查。不要跳过。

---

## 7. 代码风格

- TypeScript strict；不用 `any`，除非有注释说明
- 组件函数式；hooks 不写条件调用
- 文件命名：组件 PascalCase，工具 camelCase
- 布局算法用纯函数，输入输出可测试
- 时间存 UTC；显示按 Asia/Shanghai
- 中文文案；错误信息面向用户，技术细节写日志

---

## 8. 安全

- 不提交密钥、token、密码、真实手机号
- 生产数据不要带进测试
- 发现漏洞走 [SECURITY.md](SECURITY.md)，不要公开 Issue

---

## 9. 发布

- SemVer：`MAJOR.MINOR.PATCH`
- 每次发布更新 `CHANGELOG.md`
- 打标签 `vX.Y.Z`，写 Release Notes
- 先发 staging，再发 production

---

## 10. 需要帮助

开 Discussion 或找维护者。不要卡着不动。
