import {apiPrefix, heartbeatMs, reconnectMaxMs} from './http.json'

/** 每个标签页独立连接。只在首帧和令牌更新后发送凭证，心跳不续签。 */
export function connectInbox(getToken: () => string | null, refresh: () => void) {
    const url = new URL(apiPrefix + '/ws/notifications', location.origin)
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    let socket: WebSocket | undefined
    let retry = 0
    let timer = 0
    let pending = 0
    let stopped = false

    function reconnect() {
        if (stopped || !getToken()) {
            return
        }
        const delay = Math.min(reconnectMaxMs, 1000 * 2 ** retry++)
        timer = window.setTimeout(open, delay * (0.75 + Math.random() / 4))
    }

    function open() {
        if (stopped || !getToken() || socket) {
            return
        }
        window.clearTimeout(timer)
        let ws: WebSocket
        try {
            ws = new WebSocket(url)
        } catch {
            reconnect()
            return
        }
        socket = ws
        let sent = ''
        let waiting = false

        function heartbeat() {
            const token = getToken()
            if (!token || waiting || ws.readyState !== WebSocket.OPEN) {
                ws.close()
                return
            }
            ws.send(sent === token ? 'PING' : token)
            sent = token
            waiting = true
        }

        timer = window.setInterval(heartbeat, heartbeatMs)
        ws.onopen = heartbeat
        ws.onmessage = ({data}) => {
            if (stopped) {
                return
            }
            if (data === 'READY' || data === 'PONG') {
                waiting = false
                retry = 0
            }
            // 重连补拉和短时间内的多次变更共用一次查询。
            if (['READY', 'CREATED', 'READ', 'DELETED'].includes(data) && !pending) {
                pending = window.setTimeout(() => {
                    pending = 0
                    if (!stopped && getToken()) {
                        refresh()
                    }
                }, 150)
            }
        }
        ws.onclose = ({code}) => {
            if (code === 1008 && getToken() === sent) {
                stopped = true
            }
            window.clearInterval(timer)
            socket = undefined
            reconnect()
        }
    }

    open()
    window.addEventListener('online', open)
    return () => {
        stopped = true
        window.removeEventListener('online', open)
        window.clearTimeout(timer)
        window.clearTimeout(pending)
        socket?.close()
    }
}
