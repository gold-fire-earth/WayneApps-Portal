# id.wayne-apps.online — 最小统一身份服务

零第三方依赖：只用 Python 标准库（`http.server` + `sqlite3` + `hashlib.scrypt`）。
不需要 venv、不需要 pip install，`python3` 直接跑。

## 跑起来

```bash
cd id
ID_DB=./data/id.db \
ID_BASE=http://127.0.0.1:8100 \
ID_OWNER_USERNAME=wayne \
ID_OWNER_PASSWORD='换成你自己的' \
ID_BOOTSTRAP_CLIENT_ID=fapiaohe \
ID_BOOTSTRAP_CLIENT_SECRET='dev-secret-change-me' \
ID_BOOTSTRAP_REDIRECT_URI='http://127.0.0.1:8000/auth/callback' \
ID_PORT=8100 \
python3 serve.py
```

- `/` 健康检查
- `/register` 申请入住（注册即入住，自动分房）
- `/admin` 岛主后台（住户列表 + 入住窗口开关）
- `/authorize` `/api/token` `/api/me` `/logout` 是给子应用用的契约

## 契约

| 端点 | 用途 |
|---|---|
| `GET /authorize` + `POST /authorize` | 授权码 + PKCE S256；未登录时先渲染登录页 |
| `POST /api/token` | 用 code + verifier 换 access_token（15 分钟） |
| `GET /api/me` | 返回 `sub / resident_no / apartment / role / tier / entitlements` |
| `GET /logout` | 服务端销毁会话后跳回 |

安全要点：code 一次性、60 秒过期、client_id + redirect_uri 精确匹配、token 只存哈希。

## 产品语义

- **注册即入住**：自动批准，自动分配最低楼层的最小空房
- **编号永不复用**：`seq` 单调递增，"第 7 位住户"是事实不是座位号
- **窗口可关**：`CLOSED / OPEN / MAINTENANCE` + 名额，关闭时注册返回 409
- 没有空房也能入住，`apartment` 为 null（前台显示"暂住"）

## 测试

```bash
cd id && python3 -m unittest -v
```

12 条全绿：完整授权码流程、code 复用、PKCE 错误、redirect 不匹配、缺 state、
自动分房、编号不复用、窗口关闭、登出销毁会话、管理员权限、无效 token。

## 部署提醒

门户仓库根目录是 Caddy `file_server` 直发的，**这个目录会被公开下载**。
上线时二选一：

1. 在 Caddy 里屏蔽：`@idpath path /id/*` → `respond 404`
2. 或者部署时只把 `id/` 拷到服务器别处，网关单独 reverse_proxy

```caddyfile
id.wayne-apps.online {
    reverse_proxy 127.0.0.1:8100
}
```

## 给子应用注册 client

服务端用环境变量注册（启动时 upsert，改了就生效）：

```bash
ID_BOOTSTRAP_CLIENT_ID=fapiaohe
ID_BOOTSTRAP_CLIENT_SECRET=换成随机串
ID_BOOTSTRAP_REDIRECT_URI=http://127.0.0.1:8000/auth/callback
```

## 端到端验证

对着**真实运行中的服务**跑一遍完整授权码流程（模拟浏览器登录 + 发票盒服务端换 token）：

```bash
python3 e2e_flow.py http://127.0.0.1:8100 wayne 你的密码
```

输出五步：authorize 返回登录页 → 提交账号拿到 code（state 一致）→ Basic 认证 + PKCE
换到 Bearer token → /api/me 返回 sub / resident_no / apartment / entitlements →
重放同一个 code 被拒（invalid_grant）。


## 门户与子应用读取登录态

- `GET /login` / `POST /login`：独立账号登录（表单字段 `username` / `password` / `next`），
  成功后写 `id_sid` Cookie；`next` 只允许站内相对路径或 `ID_ALLOWED_ORIGINS` 内的源。
- `GET /api/session`：用 Cookie 读取当前身份（`preferred_username` / `resident_no` /
  `role` / `tier` / `apartment`），未登录返回 401。对 `ID_ALLOWED_ORIGINS` 中的源
  放行 CORS（`Access-Control-Allow-Origin` + `Allow-Credentials: true`），
  供 www 门户与 health.wayne-apps.online 跨子域读取登录态（`credentials: "include"`）。
- `GET /`：已登录显示账号页（住户编号、公寓、后台入口、退出）；未登录 302 到 `/login`。
- 子应用 OAuth 流程不变：`/authorize` → `/api/token` → `/api/me`（Bearer）。
- 新增环境变量：`ID_HOST`（容器内设 `0.0.0.0`）、`ID_ALLOWED_ORIGINS`（逗号分隔）、`ID_PORTAL_URL`（默认 `https://wayne-apps.online/`）。

## GitHub OAuth 登录（可选，零第三方依赖）

支持通过 GitHub OAuth App 登录门户与全部已接入子应用（包含 `/login`、`/register`、`/authorize`），以及老账号在账号中心 `/` 绑定/解绑 GitHub：

1. 在 GitHub `Settings → Developer settings → OAuth Apps` 新建应用：
   - **Homepage URL**：`https://id.wayne-apps.online`
   - **Authorization callback URL**：`https://id.wayne-apps.online/auth/github/callback`
2. 在服务环境变量中配置：
   ```bash
   ID_GITHUB_CLIENT_ID=你的_client_id
   ID_GITHUB_CLIENT_SECRET=你的_client_secret
   ```
   未配置时页面自动隐藏 GitHub 登录按钮，不影响本地开发与现有密码登录。
3. 权限与注册开关规则：
   - 已有管理员/老用户：先用密码登录，在 `https://id.wayne-apps.online/` 点击「绑定 GitHub」，之后即可直接用 GitHub 一键登录并保持原角色（如 `owner`）。
   - 首次使用 GitHub 登录的新用户：严格遵循 `/admin` 的注册窗口开关与名额限制；窗口开放时自动创建 `resident` 并分配编号，窗口关闭时返回 409 提示先用已有账号登录后绑定。

服务器部署见 `/srv/edge/README.md`；`id/` 代码由 `/srv/apps/portal` 挂载进 `id` 容器，
`git pull` 后需 `cd /srv/apps/id && sudo docker compose restart`。
