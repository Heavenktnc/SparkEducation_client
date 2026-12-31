import {randomUUID} from 'node:crypto'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import type {Connect, Plugin} from 'vite'
import {apiPrefix} from '../config/http.json'

// 仅限本机 Vite 开发与预览。两个项目各自运行，通过 SQLite 共享示例课程。
function install(server: { middlewares: Connect.Server }) {
    if (process.env.SPARK_DEMO === '0') return
    const db = new DatabaseSync(process.env.SPARK_DEMO_DB || join(homedir(), '.spark-education-demo.sqlite'))
    db.exec(`CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY, title TEXT, topic TEXT, lessons INTEGER, level TEXT, status TEXT
  )`)

    server.middlewares.use(async (req, res, next) => {
        const path = req.url?.split('?')[0]
        if (path !== `${apiPrefix}/course/submissions`) {
            return next()
        }

        function reply(code: number, data: unknown = null, message = '') {
            res.writeHead(code, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'})
            res.end(JSON.stringify({code, data, message}))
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
            if (req.method === 'POST') {
                const {title, topic, lessons, level} = input
                if (typeof title !== 'string' || !title.trim() || title.length > 60 ||
                    typeof topic !== 'string' || !topic.trim() || topic.length > 12 ||
                    !Number.isInteger(lessons) || lessons < 1 || lessons > 999 ||
                    !['入门', '进阶', '高级'].includes(level)) return reply(400)
                db.prepare("INSERT INTO submissions VALUES (?, ?, ?, ?, ?, '待审核')").run(randomUUID(), title, topic, lessons, level)
            }
            if (!['GET', 'POST'].includes(req.method ?? '')) return reply(405)
            reply(200, db.prepare('SELECT * FROM submissions ORDER BY rowid DESC').all())
        } catch {
            reply(400)
        }
    })
}

export function demoApi(): Plugin {
    return {name: 'local-demo', configureServer: install, configurePreviewServer: install}
}
