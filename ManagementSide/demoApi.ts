import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { Connect, Plugin } from 'vite'

// 密码文件位于项目外，避免经 Vite 静态资源或版本库公开。
function localPassword() {
  if (process.env.SPARK_ADMIN_PASSWORD) return process.env.SPARK_ADMIN_PASSWORD
  const file = join(homedir(), '.spark-education-admin.txt')
  if (!existsSync(file)) {
    writeFileSync(file, randomBytes(12).toString('base64url'), { flag: 'wx', mode: 0o600 })
  }
  const password = readFileSync(file, 'utf8').trim()
  if (!password) throw new Error('本地演示密码文件为空，请检查 ' + file)
  console.info('本地演示账号 admin，密码文件', file)
  return password
}

// 仅限本机 Vite 开发与预览。两个项目各自运行，通过 SQLite 共享示例课程。
function install(server: { middlewares: Connect.Server }) {
  if (process.env.SPARK_DEMO === '0') return
  const db = new DatabaseSync(process.env.SPARK_DEMO_DB || join(homedir(), '.spark-education-demo.sqlite'))
  db.exec(`CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY, title TEXT, topic TEXT, lessons INTEGER, level TEXT, status TEXT
  )`)
  const password = localPassword()
  const sessions = new Map<string, number>()

  server.middlewares.use(async (req, res, next) => {
    const path = req.url?.split('?')[0]
    if (!path?.startsWith('/api/admin/')) return next()
    function reply(code: number, data: unknown = null, message = '') {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ code, data, message }))
    }
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return reply(403)
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) return reply(403)
    try {
      let body = ''
      if (req.method === 'POST') {
        if (!req.headers['content-type']?.startsWith('application/json')) return reply(415)
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 4096) return reply(413)
        }
      }
      const input = JSON.parse(body || '{}')
      const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1] ?? ''
      const now = Date.now()
      for (const [id, expiry] of sessions) if (expiry <= now) sessions.delete(id)
      if (path === '/api/admin/login' && req.method === 'POST') {
        if (input.username !== 'admin' || input.password !== password) return reply(401, null, process.env.SPARK_ADMIN_PASSWORD
          ? '账号或密码错误，请检查本地配置的演示密码。'
          : '账号或密码错误。演示账号为 admin，密码见用户主目录下的 .spark-education-admin.txt。')
        const accessToken = randomBytes(32).toString('hex')
        sessions.set(accessToken, now + 2 * 3600_000)
        return reply(200, { accessToken })
      }
      if (!sessions.has(token)) return reply(401)
      if (path === '/api/admin/session' && req.method === 'GET') return reply(200, { username: 'admin', roles: ['ADMIN'] })
      if (path === '/api/admin/logout' && req.method === 'POST') {
        sessions.delete(token)
        return reply(200)
      }
      if (path !== '/api/admin/submissions') return reply(404)
      if (req.method === 'POST') {
        if (!['已发布', '已退回'].includes(input.status)) return reply(400)
        db.prepare("UPDATE submissions SET status = ? WHERE id = ? AND status = '待审核'").run(input.status, input.id)
      }
      if (!['GET', 'POST'].includes(req.method ?? '')) return reply(405)
      reply(200, db.prepare('SELECT * FROM submissions ORDER BY rowid DESC').all())
    } catch {
      reply(400)
    }
  })
}

export function demoApi(): Plugin {
  return { name: 'local-demo', configureServer: install, configurePreviewServer: install }
}
