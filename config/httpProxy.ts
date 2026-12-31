import {apiPrefix, gatewayUrl, timeoutMs} from './http.json'

// 两端共用的 Vite 开发和预览代理。网关地址只包含协议、主机和端口，转发时保留 API 前缀。
const gateway = new URL(gatewayUrl)
if (!['http:', 'https:'].includes(gateway.protocol) || gateway.href !== gateway.origin + '/') {
    throw new Error('config/http.json 中的 gatewayUrl 必须是无路径、无凭据的 HTTP(S) 地址')
}
if (!/^\/[\w-]+(?:\/[\w-]+)*$/.test(apiPrefix)) {
    throw new Error('config/http.json 中的 apiPrefix 必须以 / 开头且末尾不带 /')
}
if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) {
    throw new Error('config/http.json 中的 timeoutMs 必须是正整数，单位为毫秒')
}

/** 代理两侧的超时都与 Axios 保持一致，避免代理先于客户端断开长请求。 */
export const gatewayProxy = {
    target: gateway.origin,
    timeout: timeoutMs,
    proxyTimeout: timeoutMs,
}
