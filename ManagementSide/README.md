# 火花教育平台管理端

唯一公开页面为 [管理员登录](http://localhost:5174/login)。开发、预览和生产环境均使用 Java 管理台认证接口。管理账号来自 `sparkschool.sa_system_user`，前端没有内置账号或密码。访问令牌保存在当前标签页的 sessionStorage，默认有效期 30 分钟：在页面上持续操作时，令牌剩余有效期不足三分之一会由网关随响应头自动续签并替换本地令牌；停止操作不再续签，令牌到期后自动退出登录并在登录页提示“长时间未操作，已自动退出登录，请重新登录。”，其他原因导致的登录失效仍提示“登录已失效，请重新登录。”；关闭标签页后需重新登录。进入管理页面时由后端校验会话和 ADMIN 角色。

“记住密码”默认关闭。勾选并成功验证管理员身份后，下次在同一浏览器、同一站点（协议、主机和端口一致）打开登录页会自动填入账号和密码，仍需点击登录。旧版仅保存了账号，升级后需手动输入一次密码并成功登录。

功能依赖 HTTPS 或 localhost、Web Crypto 和 IndexedDB。本站将两项凭证加密后与不可导出的密钥一起存在当前浏览器中。能使用该浏览器配置的人和同源脚本仍可获取回填的密码，请仅在私人设备使用。退出登录不会清除记住的凭证或延长令牌有效期。取消勾选会删除本站记录，浏览器密码管理器中的独立记录需另行管理。

使用 Node.js 24 和 pnpm 11，在本项目目录执行以下命令。

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

运行 `pnpm build` 执行类型检查并生成独立的 `dist/`，运行 `pnpm preview` 预览。部署时将本站的前端路由回退到本站 `index.html`，单独代理 `/api` 到正式网关。

## 本地联调

1. 启动 MySQL、Redis、spark-master 和 spark-gateway。网关与业务服务使用相同的 `SPARK_JWT_KEY` 和 Redis，网关监听 8080。认证数据源和密钥配置见后端 README。
2. 开发和预览服务与用户端共用 [网关地址、接口前缀和请求超时](../config/http.json)，字段含义见 [共享配置说明](../README.md#共享网关和请求超时)。前端不会启动后端或切换到备用服务。若本地 8100 被占用，需将 spark-master 的监听端口与 local 网关中的 spark-services 实例端口同步调整。
3. `demoApi.ts` 仅在本机开发和预览时处理课程审核接口 `/api/admin/submissions`，每次请求先通过网关验证管理员会话。两个项目通过 Node 用户主目录下的 `.spark-education-demo.sqlite` 共享示例课程，可用 `SPARK_DEMO_DB` 指定文件。

启动前设置 `$env:SPARK_DEMO = '0'` 可将课程审核也切换到网关。该开关不影响认证。生产构建不包含演示服务。

## 正式接口约定

Java 服务已提供登录、会话校验、修改密码和退出接口，课程审核接口仍待实现。响应使用统一的 `{ code, message, data }` 结构，成功码为 200。受保护请求接近令牌到期时，网关会在响应头 `X-Refreshed-Token` 返回续签后的令牌，前端请求层自动保存；页面有主动操作时还会定期通过 `GET /api/admin/session` 触发续期，无需额外刷新接口。页面闲置到令牌过期时会主动清理登录态并提示退出原因；接口返回 401 时请求层同样会带上原因返回登录页。

悬停右上角头像或名称，触屏点击头像，键盘聚焦后按方向下键，即可选择“修改密码”。新密码为 8 至 128 个字符，不能全为空白或与当前密码相同。成功后本站清除记住的凭证并返回登录页，其他设备的旧会话在下次校验时失效。

| 请求 | 约定 |
| --- | --- |
| POST /api/admin/login | 输入 username、password，返回 accessToken |
| GET /api/admin/session | 使用 Bearer 令牌获取 username 和包含 ADMIN 的 roles |
| POST /api/admin/password | 使用 Bearer 令牌及 currentPassword、newPassword 修改自己的密码 |
| POST /api/admin/logout | 撤销会话 |
| GET /api/admin/submissions | 查询课程提交记录 |
| POST /api/admin/submissions | 输入 id、status，审核并返回更新后的记录 |
