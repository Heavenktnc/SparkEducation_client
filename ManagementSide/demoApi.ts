import {homedir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import type {Connect, Plugin} from 'vite'
import {apiPrefix, timeoutMs} from '../config/http.json'

// 仅限本机 Vite 开发与预览。两个项目各自运行，通过 SQLite 共享示例课程。
function install(server: { middlewares: Connect.Server }, gateway: string) {
    if (process.env.SPARK_DEMO === '0') {
        return
    }
    const db = new DatabaseSync(process.env.SPARK_DEMO_DB || join(homedir(), '.spark-education-demo.sqlite'))
    db.exec(`CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY, title TEXT, topic TEXT, lessons INTEGER, level TEXT, status TEXT
  )`)

    server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0]
        if (path !== `${apiPrefix}/admin/submissions`) {
            return next()
        }

        function reply(code: number, data: unknown = null, message = '') {
            res.writeHead(code, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'})
            res.end(JSON.stringify({code, data, message}))
        }

        if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) return reply(403)
        if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) return reply(403)
        // 示例课程也向共享配置指定的网关校验真实会话，禁止跟随重定向转发令牌。
        const authorization = req.headers.authorization
        if (!authorization?.startsWith('Bearer ')) {
            return reply(401)
        }
        try {
            const session = await fetch(`${gateway}${apiPrefix}/admin/session`, {
                headers: {Authorization: authorization},
                signal: AbortSignal.timeout(timeoutMs),
                redirect: 'error',
            })
            if (!session.ok) {
                return reply([401, 403].includes(session.status) ? session.status : 503)
            }
            const result = await session.json() as { code: number; data?: { roles?: string[] } }
            if (result.code !== 200 || !Array.isArray(result.data?.roles) || !result.data.roles.includes('ADMIN')) {
                return reply(403)
            }
        } catch {
            return reply(503, null, '管理员会话校验暂时不可用')
        }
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

export function demoApi(gateway: string): Plugin {
    return {
        name: 'local-course-demo',
        configureServer: server => install(server, gateway),
        configurePreviewServer: server => install(server, gateway),
    }
}
