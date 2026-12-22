# 火花教育前端

本仓库包含两个独立的 Vue 项目。分别在对应子目录安装依赖、启动和构建，根目录只管理项目文件和版本记录。

| 项目 | 开发入口 | 使用者 |
| --- | --- | --- |
| [UserSide](UserSide/README.md) | [用户首页](http://localhost:5173/) | 学生、教师 |
| [ManagementSide](ManagementSide/README.md) | [管理员登录](http://localhost:5174/login) | 平台管理员 |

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

用户端没有管理端入口。管理端需要独立登录，本地演示账号为 `admin`，启动时终端输出临时密码。正式环境须接入管理员认证接口。

在各项目目录执行 `pnpm build`，分别部署各自的 `dist/`。
