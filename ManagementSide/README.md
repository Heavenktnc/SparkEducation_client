# 火花教育平台管理端

唯一公开页面为 [管理员登录](http://localhost:5174/login)。本地演示账号为 `admin`，首次启动时随机生成密码并保存到用户主目录下的 `.spark-education-admin.txt`。重启后密码保留，会话失效。也可在启动前通过进程环境变量 `SPARK_ADMIN_PASSWORD` 指定本地密码，请勿使用生产凭据。会话有效期为两小时。

使用 Node.js 24 和 pnpm 11，在本项目目录执行以下命令。

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

运行 `pnpm build` 执行类型检查并生成独立的 `dist/`，运行 `pnpm preview` 预览。部署时将本站的前端路由回退到本站 `index.html`，单独代理 `/api` 到正式网关。

## 本地联调

开发和预览模式下，`demoApi.ts` 仅接受本机演示请求。两个项目使用相同的 Node 用户主目录下的 `.spark-education-demo.sqlite` 共享示例课程，刷新或重新聚焦页面可看到新记录。可以通过环境变量 `SPARK_DEMO_DB` 指定数据库文件。旧版浏览器中的示例提交不会自动导入。

启动前设置 `$env:SPARK_DEMO = '0'` 可关闭演示接口，改用网关。生产构建不包含演示服务。

## 正式接口约定

当前 Java 服务尚未提供以下接口。正式部署需要网关和认证服务支持，管理接口必须由服务端独立验证管理员角色。响应使用统一的 `{ code, message, data }` 结构，成功码为 200。

| 请求 | 约定 |
| --- | --- |
| POST /api/admin/login | 输入 username、password，返回 accessToken |
| GET /api/admin/session | 使用 Bearer 令牌获取 username 和包含 ADMIN 的 roles |
| POST /api/admin/logout | 撤销会话 |
| GET /api/admin/submissions | 查询课程提交记录 |
| POST /api/admin/submissions | 输入 id、status，审核并返回更新后的记录 |
