# 火花教育前端

本仓库包含两个独立的 Vue 项目。分别在对应子目录安装依赖、启动和构建，根目录只管理项目文件和版本记录。

| 项目 | 开发入口 | 使用者 |
| --- | --- | --- |
| [UserSide](UserSide/README.md) | [用户首页](http://localhost:5173/) | 学生、教师 |
| [ManagementSide](ManagementSide/README.md) | [管理员登录](http://localhost:5174/login) | 平台管理员 |

## 共享网关和请求超时

用户端和管理端统一读取 [config/http.json](config/http.json)。修改后重启两端的开发或预览服务，生产环境修改前缀或超时后需重新构建。

| 字段 | 说明 |
| --- | --- |
| `gatewayUrl` | Vite 开发和预览代理的目标网关，也用于本地课程审核的会话校验。填写协议、主机和端口，不带接口路径。 |
| `apiPrefix` | 两端浏览器请求共用的同源接口前缀。代理保留此前缀，需与网关路由一致。 |
| `timeoutMs` | 毫秒数，当前为 1,800,000（30 分钟）。适用于 Axios、Vite 代理和管理端本地课程审核的会话校验。 |
| `heartbeatMs` | 通知心跳间隔，默认 25000 毫秒，须短于网关空闲时限。 |
| `reconnectMaxMs` | 断线重连等待上限，默认 30000 毫秒。两项均为正整数。 |

生产站点需将 `apiPrefix` 对应的路径反向代理到正式网关。前端请求超时独立于网关、反向代理、后端服务的超时和登录令牌有效期。

## 本地运行

使用 Node.js 24 和 pnpm 11。在仓库根目录打开两个 PowerShell 终端，分别执行以下命令。

```powershell
Set-Location 'UserSide'
pnpm install --frozen-lockfile
pnpm dev
```

```powershell
Set-Location 'ManagementSide'
pnpm install --frozen-lockfile
pnpm dev
```

用户端没有管理端入口。管理端通过后端网关独立登录，账号由 `sparkschool.sa_system_user` 管理。启动前请按 [管理端联调说明](ManagementSide/README.md) 启动认证服务和网关。

在各项目目录执行 `pnpm build`，分别部署各自的 `dist/`。
