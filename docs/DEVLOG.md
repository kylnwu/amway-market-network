# 开发日志

> 每次开发做完就记一笔；下次先看这里，再看 ROADMAP。
> 不记密钥、不记真实手机号。

---

## 2026-12-31 16:05 · M2 后端起步

### 完成

- 下载 PocketBase 0.40.6（`scripts/download-pocketbase.sh`，二进制不入库）
- 第一个迁移：`server/pb_migrations/1798700000_init.js`
  - 9 个集合：`ranks`、`settings`、`members`(auth)、`admins`(auth)、`invite_links`、`deletion_requests`、`notifications`、`audit_logs`、`role_permissions`
  - 23 级职级初始数据（顺序、颜色）
  - 默认设置：`default_rank_id`、`root_member_id`、`schema_version`
- JS hooks：`server/pb_hooks/main.pb.js` + `server/pb_hooks/lib.js`
  - `POST /api/auth/member/login` 手机号+密码
  - `POST /api/auth/admin/login` 用户名+密码（兼容 PocketBase superuser 启动）
  - `POST /api/register` 邀请链接注册、自动挂到创建人、自动登录
  - `GET /api/me`、`GET /api/me/tree`
  - `GET/POST/DELETE /api/invite-links`
  - `GET /api/nodes/{id}` 按可见性裁剪
  - `POST /api/admin/root`、`POST /api/admin/nodes`、`GET /api/admin/tree`
- 本地跑通：
  - 管理员登录
  - 创建根节点（创始人）
  - 根发邀请链接
  - 同一链接注册 5 个会员，`birth_order` 0..4
  - 会员只看祖先链+子树（李娜只看到根和自己）
  - 查询兄弟节点返回 404 `NOT_VISIBLE`
  - 直接上级/直接下级可见手机号

### 当前命令

```bash
./server/bin/pocketbase serve \
  --http=127.0.0.1:8090 \
  --dir=./server/pb_data \
  --migrationsDir=./server/pb_migrations \
  --hooksDir=./server/pb_hooks
```

初始化管理员（开发用，直接建 PocketBase superuser）：

```bash
./server/bin/pocketbase superuser upsert you@example.com 'your-password' --dir=./server/pb_data
```

### 已知问题 / 下一步

- `admins` 集合已建，但还没有 `partnerctl` 创建管理员；目前开发用 PocketBase superuser 登录 `/api/auth/admin/login`。
- 前端还停留在 demo 数据，下一步接真实 API：登录、注册页、`/api/me/tree`。
- 删除申请状态机、回收站、审计页面、PWA 还没做。
- `token_version` 字段已建，但还没在每次请求中校验；等做改手机号/重置密码时一起接。

### 下次开始

1. 前端 `api/client.ts` + 登录页 + `/i/:token` 注册页
2. 用真实 `/api/me/tree` 替换 `demoData.ts`
3. 抽屉/资料编辑
4. 删除申请状态机
