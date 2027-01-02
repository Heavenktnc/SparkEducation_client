# 火花教育用户端

[用户首页](http://localhost:5173/) 提供学生选课、搜索和收藏功能。[教师工作台](http://localhost:5173/teaching) 支持提交课程并查看审核结果。本项目独立运行，没有管理端入口或路由。收藏保存在浏览器内。点击导航栏「通知」后通过 /api/auth/login 登录，首次登录需按提示改密。站内信使用 /api/user/notifications，支持分页、单条已读、全部已读和确认后删除单条通知，退出登录时撤销当前会话。

使用 Node.js 24 和 pnpm 11，在本项目目录执行以下命令。

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

运行 `pnpm build` 执行类型检查并生成独立的 `dist/`，运行 `pnpm preview` 预览。部署时将本站的前端路由回退到本站 `index.html`，单独代理 `/api` 到正式网关。

## 本地联调

开发和预览服务与管理端共用 [网关地址、接口前缀和请求超时](../config/http.json)，字段含义见 [共享配置说明](../README.md#共享网关和请求超时)。

开发和预览模式下，`demoApi.ts` 仅接受本机演示请求。用户端教师工作台仍使用 Node 用户主目录下的 `.spark-education-demo.sqlite` 保存示例课程，这些示例提交不会触发管理台审核通知。登录和通知始终走真实网关。可以通过环境变量 `SPARK_DEMO_DB` 指定数据库文件。旧版浏览器中的示例提交不会自动导入。

启动前设置 `$env:SPARK_DEMO = '0'` 可关闭演示接口，改用网关。生产构建不包含演示服务。

用户端通过 `GET /api/course/submissions` 读取课程记录，通过同路径 POST 提交课程。本地所有人共享示例记录，正式服务需按账号隔离教师记录并向学生返回已发布课程。

勾选通知或全选本页后，可批量标为已读或确认后批量删除。翻页清空选择，新通知不会自动勾选。

登录后通过同源 `/api/ws/notifications` 同步新通知和已读状态。断线自动重连并补拉收件箱。生产代理需支持 WebSocket 升级，HTTPS 站点使用 WSS。心跳与重连配置见 [共享配置](../README.md)。
