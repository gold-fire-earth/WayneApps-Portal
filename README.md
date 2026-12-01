# WayneApps Portal

`www.wayne-apps.online` 的门户页：一个纯静态的单页工具索引。
没有框架、没有构建步骤，改完文件刷新即生效。

## 它和发票盒是什么关系

**两个独立项目，互不依赖代码。** 门户只负责“展示入口”，发票盒自己是一个完整应用。

```
浏览器
  │
  ▼
https://www.wayne-apps.online        https://fapiaohe.wayne-apps.online
  │                                   │
  ▼                                   ▼
共享 Caddy 网关（/srv/edge，不在本仓库）
  │                                   │
  ├─ file_server ──► 本仓库静态文件      └─ reverse_proxy ──► docker 容器 fapiaohe:8000
  │                                                            （源码仓库：Invoice_Management）
  ▼
index.html + tools.json
```

| | 本仓库（门户） | Invoice_Management（发票盒） |
|---|---|---|
| 角色 | 导航首页 | 业务应用 |
| 产物 | 纯静态 HTML/CSS/JS | Docker 镜像（FastAPI + Vue 构建产物） |
| 运行方式 | Caddy `file_server` 直接读文件 | 独立容器，接入 `edge` 网络 |
| 域名 | `www.wayne-apps.online` / 裸域 | `fapiaohe.wayne-apps.online` |
| 数据 | 只有 `tools.json` 清单 | SQLite + 附件，挂在 `/srv/apps/fapiaohe/data` |
| 部署 | `git pull` | `docker compose up -d` |

两边的唯一耦合是 `tools.json` 里的一条链接：

```json
{
  "name": "发票盒",
  "url": "//fapiaohe.wayne-apps.online",
  "status": "live"
}
```

门户不 import 发票盒的任何代码；发票盒也不依赖门户。任何一个挂掉，另一个照常访问。

共享的部分只有网关：`/srv/edge/Caddyfile` 同时为两个域名做路由和 HTTPS，
它既不在本仓库，也不在发票盒仓库，是本机的部署层。

## 文件

```
index.html    页面结构 + 内联样式 + 渲染逻辑（读 tools.json 画卡片）
tools.json    工具清单：名称、描述、链接、状态、分类、图标字、排序
DESIGN.md     设计 token 与约束，改动视觉前先看
```

## 本地预览

`tools.json` 是 `fetch` 加载的，直接双击 `index.html` 会被浏览器拦，
起一个静态服务即可：

```bash
cd WayneApps-Portal
python3 -m http.server 8080
# 打开 http://localhost:8080
```

## 加一个工具

只改 `tools.json`，不用动 HTML：

| 字段 | 说明 |
|---|---|
| `name` | 工具名 |
| `desc` | 一句话说明 |
| `url` | 链接；用协议相对写法 `//<name>.wayne-apps.online`，http/https 都能用 |
| `status` | `live` 才可点击；`soon` 渲染成虚线占位卡 |
| `tag` | 分类标签，可省略 |
| `glyph` | 左上角方框里的一个字/符号 |
| `order` | 数字，越小越靠前 |

改完刷新即可，页面用了 `cache: "no-store"` 取清单，不受缓存影响。

## 部署（服务器侧）

约定 checkout 在 `/srv/apps/portal`；Caddy 容器把它只读挂载为 `/srv/portal`：

```yaml
# /srv/edge/compose.yml
volumes:
  - /srv/apps/portal:/srv/portal:ro
```

```bash
cd /srv/apps/portal && git pull
# 纯静态，无需重启；Caddy 的 www 站点直接读挂载目录
```

Caddy 侧（`/srv/edge/Caddyfile`，不在本仓库）：

```caddyfile
www.wayne-apps.online, wayne-apps.online {
	handle /fapiaohe* {
		uri strip_prefix /fapiaohe
		redir * //fapiaohe.wayne-apps.online{uri} 302
	}
	handle {
		root * /srv/portal
		file_server
	}
}
```

## 约定

1. 资源路径用根路径（`/assets/...`），站点部署在域名根，不做子路径。
2. 不引入组件库；样式集中在 `index.html` 的内联 `<style>`（必要时再拆 CSS）。
3. 视觉规范见 [DESIGN.md](DESIGN.md)。
4. 本仓库不放任何服务端代码、密钥或业务数据。
