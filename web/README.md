# web

前端应用（成员端 + 管理端）。

在仓库根目录：

```bash
pnpm install
pnpm dev
```

- 项目文档：[../README.md](../README.md)
- 规格：[../docs/02-规格文档.md](../docs/02-规格文档.md)
- 开发说明：[../docs/03-开发文档.md](../docs/03-开发文档.md)

## 目录

```
src/
  app/         路由、布局、登录态
  api/         API client
  components/  通用组件
  features/
    tree/      画布、节点、布局算法
    member/    资料、头像、链接
    deletion/  删除申请
    admin/     管理端
  workers/     布局 Worker
  styles/
```

当前阶段：布局算法（`src/features/tree/layout.ts`）和测试。
