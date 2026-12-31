import {fileURLToPath, URL} from 'node:url'
import {defineConfig} from 'vite'
import vue from '@vitejs/plugin-vue'
import {apiPrefix} from '../config/http.json'
import {gatewayProxy} from '../config/httpProxy'
import {demoApi} from './demoApi'

// 浏览器仅请求同源接口，由开发或预览服务器转发至共享配置中的网关。
const proxy = {[apiPrefix]: gatewayProxy}

export default defineConfig({
    plugins: [vue(), demoApi()],
    resolve: {alias: {'@': fileURLToPath(new URL('./src', import.meta.url))}},
    server: {
        port: 5173,
        strictPort: true,
        proxy,
    },
    preview: {port: 4173, strictPort: true, proxy},
})
