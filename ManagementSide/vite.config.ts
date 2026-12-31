import {fileURLToPath, URL} from 'node:url'
import {defineConfig, type ProxyOptions} from 'vite'
import vue from '@vitejs/plugin-vue'
import {apiPrefix} from '../config/http.json'
import {gatewayProxy} from '../config/httpProxy'
import {demoApi} from './demoApi'

export default defineConfig(() => {
    const proxy: Record<string, ProxyOptions> = {
        [apiPrefix]: {
            ...gatewayProxy,
            configure(server) {
                // Vite 默认将连接失败转换为空的 500，单独标识代理错误以便与业务异常区分。
                server.on('error', (_error, _request, response) => {
                    if (response && 'writeHead' in response && !response.headersSent && !response.writableEnded) {
                        response.writeHead(502, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'})
                        response.end(JSON.stringify({code: 502, error: 'GATEWAY_UNREACHABLE'}))
                    }
                })
            },
        },
    }
    return {
        plugins: [vue(), demoApi(gatewayProxy.target)],
        resolve: {alias: {'@': fileURLToPath(new URL('./src', import.meta.url))}},
        server: {port: 5174, strictPort: true, proxy},
        preview: {port: 4174, strictPort: true, proxy},
    }
})
