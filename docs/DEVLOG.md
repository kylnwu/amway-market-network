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
  - 会员只看祖先链+子树（测试会员只看到根和自己）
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

- 登录页渲染、登录提交、树加载（测试会员账号，自己居中）
- 节点点击抽屉（测试会员资料）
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
- 浏览器实测：根有 12 个孩子时显示 10 个 +“还有 2 个”；点一次变 11 个；搜索“测试会员”返回结果并打开抽屉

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
  - 复测：删除测试 = pending、暂缓测试 = grace，两者在画布上均为灰色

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
- 截图：`docs/assets/admin-tree.png`

### 当前问题 / 下一步

- 管理端刷新保持登录：新增 `amway-admin-session` 标记；管理员登录后刷新不再回登录页
- 职级管理、审计日志接口和界面还没做
- 管理员资料“编辑资料”还没做；会员自己改资料也还没做
- 管理端全树 10k 节点性能未压测


---

## 2026-12-31 17:15 · M5 职级管理、审计日志、资料编辑

### 后端

- 新增 `GET /api/ranks`（会员/管理员都可读，供资料页选职级）
- 管理端职级：
  - `GET /api/admin/ranks` 列出 23 级、人数、默认职级
  - `POST /api/admin/ranks` 新增（名称/颜色唯一）
  - `PATCH /api/admin/ranks/{id}` 改名/改色/排序（颜色唯一）
  - `DELETE /api/admin/ranks/{id}?replacement_id=` 删除并把所有使用该职级会员（含已删除）批量改为替代职级；默认职级会自动改到替代职级
- 资料编辑：
  - `PATCH /api/me` 改昵称/性别/微信/城市/加入日期/职级/备注，不能改手机号；`pending`/`grace`/`deleted` 不能改
  - `PATCH /api/admin/members/{id}` 可改全部资料含手机号；手机号改后同步登录邮箱并 `token_version+1`
  - 校验加入日期不晚于今天、职级存在、昵称不超过 40 字符
- 审计：
  - `GET /api/admin/audit?limit=&offset=&action=`，返回 actor/target 名称、before/after、创建时间
  - 旧 `audit_logs` 已补 `actor_label` / `target_label` 解析；删除职级用 before.name 回填显示名
- 新增审计动作：`member.update`、`member.rank_change`、`member.phone_change`、`rank.create`、`rank.update`、`rank.delete`

### 前端

- 管理端齿轮菜单补齐：
  - 职级管理：列表、人数、默认标记、新增/编辑弹窗（颜色选择器 + hex + 排序）、删除时强制选替代职级
  - 审计日志：按动作筛选、上一页/下一页；显示操作者、动作、目标、字段前后变化
- 管理端抽屉「编辑资料」：可编辑昵称/性别/手机号/微信/城市/加入日期/职级/备注
- 会员端抽屉「编辑资料」：本人可编辑昵称/性别/微信/城市/加入日期/职级/备注，手机号只读
- 新组件 `web/src/app/ProfileModal.tsx`，会员端和管理端共用
- 新截图：`docs/assets/admin-ranks.png`、`admin-audit.png`

### 验证

- 接口：23 个职级加载；新增测试职级 → 改名改色 → 删除并替换成功；重复颜色 409
- 会员 `PATCH /api/me` 改名/城市/备注成功；管理员 `PATCH /api/admin/members/:id` 改名成功
- 浏览器：会员自己改城市「北京 → 上海」保存成功，抽屉即时更新
- 浏览器：管理员改回「上海 → 北京」成功，抽屉即时更新
- 浏览器：职级管理 23 行；编辑弹窗、删除弹窗正常打开；审计日志 41 条
- `pnpm lint / typecheck / test / build` 全绿（13 个测试）

### 当前问题 / 下一步

- 头像上传（成员/管理员）还没做；节点和抽屉目前不显示头像
- 管理员重置密码、会员修改密码还没做
- 审计分页用 offset 翻页，没有做搜索框；日志量大时再优化
- 管理端刷新保持登录；token 过期/被踢还没统一处理
- 下一步：重置密码/修改密码、头像上传、PWA


---

## 2026-12-31 17:30 · 修改密码 / 重置密码 + PWA

### 后端

- `POST /api/auth/change-password`
  - 会员和管理员都可调用；校验原密码、新密码强度（≥8 位含字母数字）、新旧不能相同
  - 改密后 `refreshTokenKey()`，旧 token 立即失效；返回新 token
  - 会员改密后清除 `must_change_password`
  - 写审计 `member.password_change` / `admin.password_change`
- `POST /api/admin/members/{id}/reset-password`
  - 管理员重置为 10 位临时密码，设置 `must_change_password = true`
  - `refreshTokenKey()` 踢掉旧会话；写审计 `member.password_reset`
  - 返回一次性临时密码给管理员转交

### 前端

- 会员端：
  - 抽屉里「修改密码」按钮；`PasswordModal` 原密码 + 新密码 + 确认
  - 管理员重置后登录会看到顶部黄色提示条，按钮直接打开改密弹窗
  - 改密后替换本地 token，不掉登录
- 管理端：
  - 齿轮菜单新增「修改管理员密码」（同样走 `change-password`）
  - 管理员抽屉新增「重置密码」，确认后弹出临时密码卡片，可复制
- 新组件 `web/src/app/PasswordModal.tsx`

### PWA

- 接入 `vite-plugin-pwa`：
  - `registerType: autoUpdate`，Workbox generateSW
  - manifest：名称「安利市场网络图」、短名「市场网络图」、standalone、主题/背景 `#070b13`
  - 图标：192 / 512 / maskable 512 / apple-touch-icon 180，已生成到 `web/public/icons/`
  - 预缓存 17 个文件（703.77 KiB）；`/api` 走 NetworkOnly，不缓存数据
  - `navigateFallback: /index.html`；离线时 App 壳、登录页、资源仍能打开
- 新增 `web/public/offline.html` 离线说明页
- App 顶部增加离线提示条（`online` / `offline` 事件）
- `index.html` 增加 apple-touch-icon 和 iOS standalone meta
- Vite preview 也加了 `/api` 代理，方便本地验证 PWA 构建产物

### 验证

- 密码接口：原密码错误 400 `PASSWORD_WRONG`；改密成功；旧 token 访问 `/api/me` 返回 401；新 token 可用；再改回原密码成功
- 管理员重置：返回 10 位临时密码；用临时密码登录成功；提示条出现；改回原密码后提示条消失
- PWA 构建：`dist/sw.js`、`manifest.webmanifest`、`registerSW.js`、`offline.html` 生成；precache 17 entries
- 浏览器（preview 4173）：`navigator.serviceWorker.controller === true`；manifest link 存在；缓存 11 条资源
- 离线测试：Network 置 offline 后刷新，页面仍加载登录页，显示离线提示条
- `pnpm lint / typecheck / test / build` 全绿（13 个测试）

### 当前问题 / 下一步

- 头像上传还没做（数据库字段已有，上传 UI 未做）
- 管理端与会员端仍是同一入口，还没拆 `admin.html` 独立 bundle
- 三端适配、视觉打磨、10k 压测、宝塔部署、备份脚本、`partnerctl` 还没做
- GitHub remote 仍未配置


---

## 2026-12-31 17:35 · 头像上传 + 部署配置 + 移动端微调

### 头像

- 后端：
  - `POST /api/me/avatar`（multipart `file`）：本人上传头像，`pending`/`grace`/`deleted` 不能改
  - `POST /api/admin/members/{id}/avatar`：管理员改任意会员头像
  - 限制 jpg/png/webp、≤2MB；写入 `members.avatar`
  - `GET /api/avatar/{id}`：公开读取头像文件（`e.blob`），供 `<img>` 直接加载
  - `GET /api/nodes/{id}` 新增 `avatar_url`
  - 写审计 `member.avatar`
- 前端：
  - 会员抽屉 / 管理员抽屉头部显示头像；没有头像显示昵称首字占位圆
  - 资料编辑弹窗增加头像预览 +「选择头像」，选完立即上传，预览即时刷新
  - 新 API：`uploadAvatar`、`adminUploadAvatar`
- 验证：curl 上传 192 PNG 成功、512 PNG 成功，`/api/avatar/{id}` 返回 image/png；浏览器上传 192 PNG 后 `avatar_url` 立即变化

### 部署配置

- 新增 `deploy/`：
  - `partner-tree.service`：systemd，`server/bin/pocketbase serve`，带 migrations/hooks 目录
  - `nginx.conf`：80→443、`/api` 反代、SPA fallback、静态缓存、`sw.js` 不缓存、屏蔽 `/_/`
  - `backup.sh`：用 Python 内置 sqlite3 `.backup` 在线备份 `data.db`/`auxiliary.db` + `storage`，打包保留 14 天
  - `README.md`：宝塔建站、证书、初始化超管、备份/恢复、升级步骤
- `deploy/backup.sh` 实测：对 `/tmp/pb-test` 副本备份成功，包内含 data.db、auxiliary.db、storage
- 说明：当前管理端和会员端共用 `index.html`，部署时 `/admin` 由 SPA fallback 处理；后续再拆独立 admin 入口

### 移动端

- 390×844 实测：登录页、树、底部抽屉均无横向溢出
- 手机端小地图改成 112×84，缩放控件略缩小，避免遮住画布
- 截图：`docs/assets/mobile-tree.png`

### 下一步

- 10k 节点压测（前端布局 + 渲染）
- admin.html 独立入口（按规格可选）
- 真实服务器上线验证


---

## 2026-12-31 17:55 · partnerctl、压测与平板复验

### partnerctl

- 新增 `bin/partnerctl`（Python 3，无第三方依赖）
  - `counts`：直接读 SQLite，打印 admins/_superusers/members/ranks/links/requests/notifications/audit/settings 数量
  - `admin create --username --email [--password-stdin]`：通过 PB API 写入 `admins` 集合（PB 负责密码哈希），同名拒绝
  - `admin reset-password --username [--password-stdin]`：改密并把 `token_version + 1`
  - `reset --confirm RESET-ALL`：打印将清空数量 → 备份 `pb_data` 到 `backups/pre-reset-*.tar.gz` → 清空业务表 → 重建 23 个职级和默认 settings；保留管理员；提示重新创建根
- 实测：
  - `counts` 正常
  - `admin create` / `admin reset-password` 对本地 8090 成功，新管理员可用新密码登录
  - `reset` 对数据副本成功：members/links/requests/notifications/audit 清零，ranks=23，settings=3，admins 保留

### 压测

- 布局单测耗时（vitest）：
  - 10,000 随机节点：约 70ms
  - 1,000 层链：约 195ms
  - 2,000 节点（碰撞检查）：约 25ms
- 树接口 10,000 节点（临时副本 + 单独 8091 端口）：
  - 压测数据 10,000 个节点挂在测试会员下面，root 视角 10,019 节点
  - 优化前 `GET /api/me/tree` 约 0.91-0.99s，响应 2.14MB
  - 优化后约 0.38-0.40s，响应 2.14MB（仍略高于规格 300ms 目标，但显著改善）
- 优化内容：
  - `buildTree` 只构建一次 `childrenMap`
  - `visibleIds` 复用 `live` 和 `childMap`，祖先链改内存遍历，不再每层查库
  - 职级信息一次性缓存，避免每个节点查一次 `ranks`
- 说明：0.4s 主要花在 2.1MB JSON 序列化；后续如要 <300ms，可考虑精简节点字段或分批返回

### 平板复验

- 820×1180 视口：
  - 登录页、树页面无横向溢出
  - 抽屉仍为右侧面板（340px），不遮住主画布中心
  - 小地图在右下正常
- 截图：`docs/assets/tablet-tree.png`
- 调试用 headless Chrome 已全部关闭并删除临时 profile

### 下一步

- 真实服务器上线验证（宝塔、systemd、证书、备份 cron）
- 管理端独立入口（按规格可选）
- 10k 节点浏览器渲染性能复测


---

## 2026-12-31 18:05 · 管理员拒绝删除申请 + 重新折叠

### 管理员拒绝删除申请

- 后端新增 `POST /api/admin/deletion-requests/{id}/reject`
  - 只允许 `pending` / `grace` 状态；已结束返回 409 `REQUEST_DONE`
  - 目标节点 `state` 恢复 `normal`；申请状态写 `rejected`，`resolved_by = admin:<id>`
  - 通知发起人和目标；写审计 `deletion.admin_reject`
  - 使用现有 `recentRejection` 逻辑：管理员拒绝后发起人同样 3 天冷却
- 管理端：
  - 删除申请面板每行在待确认/暂缓中时显示「拒绝申请」按钮
  - 管理员资料抽屉在目标有待确认/暂缓申请时显示「拒绝删除申请」按钮
  - 已拒绝申请如果是管理员操作，状态显示「管理员已拒绝」
  - 审计动作标签新增「管理员拒绝删除」
- 验证：
  - 管理员拒绝待确认申请：目标从 pending 恢复 normal，再点返回 409
  - 管理员拒绝暂缓申请：目标从 grace 恢复 normal
  - 浏览器：管理员抽屉「拒绝删除申请」、删除申请列表「拒绝申请」按钮均工作
  - 面板验证用临时 pending 申请（测试3）完成后状态显示「管理员已拒绝」

### 重新折叠

- 会员端画布底部按钮「重新折叠」；管理员端画布底部同样有，齿轮菜单里也有一项
- 点击后：
  - 清空 `branchBudget` / `widthCount`
  - 会员 `ancestorBudget` 回 30；管理员回 9999（根向下默认全部）
  - 视角回到当前会员（管理员回到根）
- 根节点同样可见；只清浏览器 localStorage，不改服务器数据
- 验证：
  - 会员：默认显示 10 个孩子 + 「还有 6 个」；展开一次变成 11 个 + 「还有 5 个」；点「重新折叠」回到 10 个 + 「还有 6 个」，localStorage 变回默认
  - 管理员：同样 10 → 11 → 10，节点数 11 → 12 → 11
- 截图：`docs/assets/member-refold.png`、`docs/assets/admin-refold.png`

### 测试

- `pnpm lint / typecheck / test / build` 全绿（13 个测试）

### 下一步

- 真实服务器上线验证
- 管理端独立入口（可选）
- 10k 节点浏览器渲染复测

---

## 2026-12-31 20:05 · 补开发文档缺口 + 自动化测试

### 通知

- 新增 `GET /api/me/notifications`（返回 `notifications` + `unread`）、`PATCH /api/me/notifications/{id}/read`、`POST /api/me/notifications/read-all`
- 会员端顶栏新增「通知」按钮和未读数角标，面板中可逐条标为已读或全部标为已读
- 修复通知集合没有创建时间的问题：新增迁移 `1798700020_notifications_created.js`，加 `created` autodate 并回填旧记录

### 注册链接与管理员设置

- 会员「注册链接」面板新增「撤销」按钮，撤销后立即失效
- 新增 `GET /api/admin/invite-links`、`DELETE /api/admin/invite-links/{id}`
- 管理端齿轮菜单新增「注册链接」面板：全站链接、创建人、状态、使用次数、撤销
- 新增 `GET /api/invite-links/{id}/registrations`，创建人/超管可看通过该链接注册的会员（昵称、加入时间、创建时间）
- 新增 `GET/PATCH /api/admin/settings`；职级管理面板新增「新会员默认职级」下拉
- `members` 增加不可变 `created` 字段（迁移 `1798700030_members_created.js`），注册明细按注册时间排序，旧数据用 `joined_at` 回填

### 服务端退出

- 新增 `POST /api/auth/logout`，对当前账号执行 `refreshTokenKey()` 并写审计
- 注意：PocketBase 每个账号只有一个 tokenKey，所以退出会同时失效该账号所有设备上的 token；已在规格文档注明

### 头像

- 服务端上传后使用 `createThumb(originalKey, tempKey, '256x256')` 生成 256×256 方形 JPEG，再用 `getReuploadableFile()` 替换原文件
- 解码重编码会去掉 EXIF；实测 800×400、带 Artist/Camera EXIF 的 JPEG 上传后：文件 256×256 JPEG、EXIF 为 0，旧原图已清理

### 布局 Worker 与大画布渲染

- 新增 `layout.worker.ts` / `layoutClient.ts` / `useTreeLayout.ts`
- ≤1,500 个可见节点主线程同步布局；超过 1,500 交给 Web Worker；Worker 失败回退主线程
- 会员端和管理端 React Flow 开启 `onlyRenderVisibleElements`，只挂载视口内节点
- 小地图在可见节点 ≤3,000 时显示，更大自动隐藏（否则 10k 节点会生成 1 万个 SVG 矩形）
- 10,000 节点 4 叉树实测：
  - 布局算法（vitest）73ms
  - 树接口（临时 PocketBase）0.36s，10,000 节点
  - 生产构建 + Chrome 首屏节点 2.6s，Worker 请求命中，DOM 实际只挂 4 个节点

### 独立管理入口

- 新增 `web/admin.html` + `web/src/admin-main.tsx`，Vite 多页构建同时输出 `index.html` 和 `admin.html`
- `/admin.html` 可直接打开管理端登录；原有 `/admin` SPA 路由保留

### 测试

- `pnpm lint` 0 warning / 0 error
- `pnpm typecheck` 通过
- `pnpm test` 13 tests 通过
- `pnpm build` 通过；PWA 预缓存 21 个文件（约 721KB）
- 接口实测：创建链接 → 注册 → 注册明细 → 管理员链接列表 → 管理员撤销 → 默认职级切换/恢复 → logout 后旧 token 401，全部通过
- Playwright E2E：`pnpm test:e2e` 2 条通过（会员通知 + 链接创建/撤销；管理员独立入口 + 链接面板 + 默认职级）
- 并发压测（本地 22 节点测试库，`pnpm test:load`）：
  - 200 并发读 `/api/me/tree`：200/200 成功，P95 245ms，P99 251ms
  - 100 并发写 `PATCH /api/me`：100/100 成功，P95 187ms，P99 189ms

### 下一步

- 真实服务器上线验证（宝塔、systemd、证书、备份 cron）
