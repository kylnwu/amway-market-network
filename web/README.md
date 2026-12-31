# web

前端应用（成员端 + 管理端），React 19 + TypeScript + Vite + React Flow。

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
  app/              路由、页面、登录态、资料/密码弹窗
  api/              API client
  features/tree/    布局算法、折叠、层级、节点、连线
```

`pnpm test` 覆盖布局、折叠、层级；`pnpm build` 产出 PWA 资源。
