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

---

## 2026-12-31 16:15 · 前端接真实 API

### 完成

- 新增 API client：`web/src/api/client.ts`（登录、注册、树、节点详情、邀请链接、管理员建根/建节点）
- 新增页面：
  - `/login` 手机号+密码登录
  - `/i/:token` 邀请注册（姓名/手机号/密码/性别，自动登录）
  - `/` 会员树（真实 `/api/me/tree`，当前会员居中，祖先链在上方）
  - `/admin` 管理员登录 + 创建根节点（第一版）
- 节点抽屉：点节点拉出资料（手机号/微信按可见性），自己节点可发注册链接
- 邀请链接面板：新建、复制、列表、有效数 10 条上限
- 删除 demo 数据文件；README/ROADMAP/CHANGELOG 同步

### 本地验证

- 登录页渲染、登录提交、树加载（李娜账号，自己居中）
- 节点点击抽屉（李娜资料）
- 发注册链接面板（真实 link 列表）
- `pnpm lint / typecheck / test / build` 通过

### 当前问题

- `defaultViewport` 用 `window.innerWidth/2` 居中，窗口大小变化后不重算；后续用 `useReactFlow` 或响应式容器。
- 会员视图目前只显示祖先链 + 子树；祖先链折叠（30 层）还没做。
- 折叠/搜索/小地图已装上 React Flow 组件，但折叠逻辑、搜索接口、小地图交互还没做。
- 管理员页面只有登录和建根，管理端全树/成员/职级/回收站/审计还没做。

### 下次开始

1. 画布折叠（深度 30/+10、宽度 10/+1、祖先链 30/+10）并持久化
2. 搜索 API + 前端搜索
3. 删除申请状态机、回收站、恢复

---

## 2026-12-31 16:20 · M3 折叠 + 搜索

### 完成

- `web/src/features/tree/collapse.ts`
  - 深度折叠：每个顶层分支默认 30 层，点“+”整条分支 +10（方案 A）
  - 宽度折叠：每个节点默认 10 个直接孩子，点“还有 N 个”每次 +1
  - 祖先链：默认最近 30 个祖先，上方还有 N 层时可点“回根”全部展开
  - 折叠状态存 localStorage，按 viewer id 分开
- `MemberNode` 增加折叠控件
  - 深度折叠：节点右侧“+”按钮
  - 宽度折叠：节点下方“还有 N 个”按钮
- 后端 `GET /api/search?q=`
  - 会员只搜自己可见节点，按姓名
  - 管理员搜全树，按姓名/手机号
- 前端搜索面板
  - 顶部“搜索”按钮
  - 结果点击后打开抽屉并居中镜头
- “回根”展开全部祖先并定位根
- 单元测试：`collapse.test.ts`（深度、宽度、祖先链）
- 浏览器实测：根有 12 个孩子时显示 10 个 +“还有 2 个”；点一次变 11 个；搜索“李娜”返回结果并打开抽屉

### 当前问题

- 深度预算是按“viewer 的顶层分支”统一记的，不是每个节点各自 30 层；这是按 Q7 方案 A 的落地。
- 管理员全树页面还没接折叠；`/admin` 目前只有登录 + 创建根。
- 小地图是 React Flow 自带，缩放/拖动可用；点击小地图跳转没做。
- 搜索没有做防抖；输入每次请求，后续可加 200ms 防抖。

### 下次开始

1. 删除申请状态机：发起、同意、暂缓 30/60、拒绝、撤回、自动删除
2. 回收站与恢复
3. 管理员全树 / 成员列表 / 职级 / 审计
