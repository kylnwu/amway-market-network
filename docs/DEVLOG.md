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

---

## 2026-12-31 16:30 · M4 删除申请状态机（后端 + 基础前端）

### 完成

后端 `server/pb_hooks`：

- 删除申请：
  - `POST /api/deletion-requests` 会员对直接下级发起
  - `GET /api/deletion-requests` 我发起的 / 针对我的
  - `POST /api/deletion-requests/{id}/respond` 同意 / 暂缓 30|60 天 / 拒绝
  - `POST /api/deletion-requests/{id}/withdraw` 发起人撤回
- 状态联动：
  - 发起即 `pending`，目标变灰、链接失效、发通知
  - 同意立即软删除，进回收站
  - 暂缓写 `grace_days`、`deadline_at`
  - 拒绝恢复 `normal`，3 天内同一发起人不能再对同一目标发起
  - 撤回恢复 `normal`，不冷却
- 删除上移：
  - 删除节点整块移出，孩子第一个顶替槽位，其余追加末尾
  - 删除节点 `parent` 指向自己（避免 `(parent, order_index)` 唯一索引冲突），`sponsor` 不变
  - 恢复按 `sponsor` 收回整棵子树；已删除后代跳过，不改其状态
  - 恢复时按 `birth_order` 重建兄弟顺序
- 管理员：
  - `POST /api/admin/members/{id}/force-delete`
  - `POST /api/admin/members/{id}/restore`
  - `GET /api/admin/recycle`
  - `GET /api/admin/members`
  - `GET /api/admin/deletion-requests`
  - `POST /api/admin/deletion-sweep`
- 自动任务：`cronAdd('deletion_sweep', '*/1 * * * *', ...)` 扫描到期申请
- 前端：
  - 删除申请横幅（同意 / 暂缓 30 / 暂缓 60 / 拒绝）
  - 节点抽屉里，对直接下级显示“申请删除”
  - 待确认/暂缓节点灰显

### 验证

- 发起 → 目标同意 → `state=deleted`，根的子节点顺序重排，0 唯一索引错误
- 恢复删除节点 → `state=normal`，回原 `birth_order` 位置
- 删除父节点（有子）→ 子节点上移；恢复父节点 → 子树回来
- 暂缓 30 天 → 拒绝 → 再发起返回 429 `DELETE_COOLDOWN`
- 手工把 deadline 改到过去 → `/api/admin/deletion-sweep` 自动删除 1 条
- 浏览器：目标登录看到删除横幅；点“拒绝”后横幅消失、节点恢复

### 当前问题

- 删除节点的 `parent` 是它自己（内部约定），管理端显示时要注意；`sponsor` 才是恢复依据。
- 管理员页面还没有回收站/成员/删除申请界面，只有 API。
- 自动删除的 cron 还没在真实时间上等 60 天验证，只验证了 sweep 逻辑。
- 撤销申请后旧链接不恢复，这个按规格实现。

### 下次开始

1. 管理端：全树画布 + 回收站 + 成员列表 + 删除申请
2. 会员资料编辑（姓名/性别/头像/微信/城市/加入日期/职级）
3. 职级管理 / 审计日志 / PWA


---

## 2026-12-31 16:55 · 昵称、抽屉层级、灰态修复 + 管理端第一版

### 修复 / 调整

- 姓名 → 昵称：
  - 数据库 `members.name` 迁移为 `members.nickname`（新增迁移 `1798700010_rename_member_name_to_nickname.js`，复制旧数据后删旧字段）
  - API 字段统一 `nickname`；删除申请里的 `requester_nickname` / `target_nickname`
  - 注册、管理端创建根、管理端新增节点、搜索、抽屉、搜索框文案全部改“昵称”
  - 接口兼容旧客户端：注册/创建类接口仍接受 `body.name` 兜底
- 会员资料抽屉新增“层级”：
  - 当前登录会员 = 0 层；向上 / 向下每远一层 +1
  - 显示格式：`0 层（我）`、`N 层（上级）`、`N 层（下级）`
  - 新文件 `web/src/features/tree/level.ts` + 3 个单元测试
- 灰态：
  - `pending` / `grace` 节点加 `member-node--gray`，头像 `grayscale(1) saturate(0)` + 透明度 0.58
  - 整个节点 opacity 0.78，职级/子孙文字变灰，展开按钮同步变灰
  - 小地图对 pending/grace 节点用灰色
  - 复测：删除测试 = pending、暂缓测试 = grace，两者在画布上均为灰色（截图 `docs/assets/tree-level.png`）

### 管理端第一版（M5 进行中）

- 登录后进入全屏画布，默认加载全树（根为 0 层，深度 30 / 宽度 10 折叠）
- 顶部只有一颗齿轮，菜单：成员管理、回收站、删除申请、职级管理（待做）、审计日志（待做）、退出
- 成员管理面板：昵称/手机号搜索，显示职级与状态；点成员打开管理员资料抽屉
- 管理员资料抽屉：状态、手机号、性别、微信号、城市、加入日期、父节点、推荐人；可“新建下级”或“强制删除”
- 新建下级：昵称/手机号/初始密码/性别，只能挂在 normal 节点
- 回收站面板：列出已删除节点，可恢复（恢复按推荐关系收回原子树）
- 删除申请面板：列出全部申请及状态，可手动触发“立即执行到期扫描”
- 前端 API 新增：adminMembers / adminRecycle / adminDeletionRequests / adminForceDelete / adminRestore / adminSweep
- 折叠状态存 `localStorage: amway-admin:expand`

### 验证

- `pnpm lint / typecheck / test / build` 全绿（13 个测试）
- 浏览器实测：管理员登录 → 全树画布 11 个节点（根 + 10 个默认子节点）→ 菜单 → 成员管理 20 人 → 点成员看资料 → 回收站 1 人 → 删除申请 5 条
- 截图：`docs/assets/admin-tree.png`、`docs/assets/admin-members.png`

### 当前问题 / 下一步

- 管理端刷新保持登录：新增 `amway-admin-session` 标记；管理员登录后刷新不再回登录页
- 职级管理、审计日志接口和界面还没做
- 管理员资料“编辑资料”还没做；会员自己改资料也还没做
- 管理端全树 10k 节点性能未压测
