# server

PocketBase 后端（0.40.x）：

- `pb_migrations/`：集合、索引、23 级默认职级
- `pb_hooks/`：注册、邀请链接、可见性、删除状态机、审计、头像、密码、定时任务
- 本地运行：

```bash
server/bin/pocketbase serve --http=127.0.0.1:8090 --dir=/tmp/pb-test \
  --migrationsDir=server/pb_migrations --hooksDir=server/pb_hooks
```

先看 [docs/02-规格文档.md](../docs/02-规格文档.md) 和 [docs/03-开发文档.md](../docs/03-开发文档.md)。
