# 部署（宝塔 + Nginx + Let's Encrypt）

目标目录：`/opt/partner-tree`。以下命令以 Ubuntu/Debian 为例。

## 1. 准备目录

```bash
sudo mkdir -p /opt/partner-tree /opt/partner-tree/pb_data /opt/partner-tree/backups
sudo chown -R www-data:www-data /opt/partner-tree
```

把仓库放到 `/opt/partner-tree`（`git clone` 或 rsync），然后构建前端：

```bash
cd /opt/partner-tree
pnpm install --frozen-lockfile
pnpm build
```

> 构建产物在 `/opt/partner-tree/web/dist`，Nginx 直接指向它。当前会员端和管理端共用同一个 `index.html`，所以不需要 `admin.html`；`/admin` 由 SPA 路由处理。

PocketBase 二进制放到 `server/bin/pocketbase`（0.40.6），或直接用 `scripts/download-pocketbase.sh` 下载。

## 2. systemd

```bash
sudo cp deploy/partner-tree.service /etc/systemd/system/partner-tree.service
sudo systemctl daemon-reload
sudo systemctl enable --now partner-tree
sudo systemctl status partner-tree --no-pager
```

首次启动会自动执行 `server/pb_migrations` 下的迁移并写入 23 个职级。

## 3. 创建超级管理员

```bash
cd /opt/partner-tree
sudo -u www-data server/bin/pocketbase superuser upsert admin@example.com '换成强密码' \
  --dir=/opt/partner-tree/pb_data
```

登录 `https://your-domain.com/admin`，创建根节点。

也可以创建应用管理员（`admins` 集合，走 `partnerctl`，需要服务已启动）：

```bash
cd /opt/partner-tree
PB_ADMIN_EMAIL=<superuser-email> PB_ADMIN_PASSWORD=<superuser-password> \
  bin/partnerctl admin create --username <name> --email <name>@admin.local
```

`partnerctl counts` 可以随时查看各表数量；`partnerctl reset --confirm RESET-ALL` 会先备份再清空业务数据（保留管理员），**只用于重新初始化**。

## 4. Nginx（宝塔）

1. 宝塔 → 网站 → 添加站点，域名填 `your-domain.com`，根目录填 `/opt/partner-tree/web/dist`。
2. 申请 Let's Encrypt 证书。
3. 把 `deploy/nginx.conf` 合并进站点配置，替换域名和证书路径。
4. 重载 Nginx：`sudo nginx -t && sudo nginx -s reload`。

验证：

```bash
curl -I https://your-domain.com/
curl -s https://your-domain.com/api/health
```

## 5. 备份

```bash
sudo -u www-data /opt/partner-tree/deploy/backup.sh
```

cron 每天 03:30：

```cron
30 3 * * * /opt/partner-tree/deploy/backup.sh >> /var/log/partner-tree-backup.log 2>&1
```

恢复：停服务 → 解压备份覆盖 `pb_data`（保留属主）→ 启动 → 登录验证。

```bash
sudo systemctl stop partner-tree
sudo tar -xzf backups/partner-tree-YYYYMMDD-HHMMSS.tar.gz -C /opt/partner-tree/pb_data
sudo chown -R www-data:www-data /opt/partner-tree/pb_data
sudo systemctl start partner-tree
```

## 6. 升级

```bash
cd /opt/partner-tree
sudo systemctl stop partner-tree
sudo -u www-data deploy/backup.sh
git pull
pnpm install --frozen-lockfile && pnpm build
sudo systemctl start partner-tree
```

升级后冒烟：登录、看树、发注册链接、注册、发起删除、恢复。
