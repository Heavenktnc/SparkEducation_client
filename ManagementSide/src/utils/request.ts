import axios, {type AxiosRequestConfig, type AxiosResponse} from 'axios'
import {apiPrefix, timeoutMs} from '../../../config/http.json'
import {notify} from '@/utils/notify'
import {getToken, IDLE_LOGOUT_MESSAGE, isTokenExpired, SESSION_EXPIRED_MESSAGE, setToken} from './auth'
import {exitSession} from './session'

/** 与后端统一响应体保持一致，业务状态码与 HTTP 状态码分别处理。 */
export interface Result<T> {
    code: number
    message: string
    data: T
    traceId: string
    timestamp: number
}

/** 这些认证接口本身用于登录、退出或改密，不保存它们响应头里可能附带的续签令牌。 */
const RENEWAL_EXCLUDED = new Set(['/admin/login', '/admin/logout', '/admin/password'])

/** 登录失效时区分闲置超时和普通凭证失效，带上原因返回登录页。 */
function expireSession(token: string) {
    exitSession(isTokenExpired(token) ? IDLE_LOGOUT_MESSAGE : SESSION_EXPIRED_MESSAGE)
}

/**
 * 读取网关随响应头返回的续签令牌，响应头名由浏览器统一转为小写。
 * 没有该响应头或值不是字符串时返回 null。
 */
function readRenewedToken(headers: AxiosResponse['headers']): string | null {
    const value = (headers as unknown as Record<string, unknown>)['x-refreshed-token']
    return typeof value === 'string' && value ? value : null
}

// 两端共用请求前缀和毫秒级超时。生产环境由站点反向代理转发，避免访问终端本机的网关。
const http = axios.create({baseURL: apiPrefix, timeout: timeoutMs})

/**
 * 成功时仅返回业务数据，失败时将异常交给调用方处理。
 * 网关会在令牌剩余有效期不足三分之一时续签，并通过响应头返回新令牌，这里负责替换本地保存的令牌。
 * @param config 请求配置，接口路径相对于网关的统一前缀。
 * @param silent 是否关闭全局错误提示。
 */
export async function request<T>(config: AxiosRequestConfig, silent = false, renew = true): Promise<T> {
    // 登录无需旧令牌。记录本次发送的令牌，防止迟到的 401 清除刚建立的新会话。
    const token = config.url === '/admin/login' ? null : getToken()
    // 会话检查由路由守卫负责清理并展示失败原因，避免全页跳转丢失提示。
    const expireIfCurrent = () => {
        if (config.url !== '/admin/session' && token && token === getToken()) {
            expireSession(token)
        }
    }
    const headers = token ? {...config.headers, Authorization: `Bearer ${token}`} : config.headers
    try {
        const {data: result, headers: responseHeaders} = await http.request<Result<T>>({...config, headers})
        // 部分接口通过响应体报告登录失效，网关直接返回的 HTTP 401 在下方异常分支处理。
        if (result.code === 401) {
            expireIfCurrent()
        }
        if (result.code !== 200) throw new Error(result.message || '接口响应异常')
        // 仅当本次请求携带的令牌仍是当前令牌时才保存续签结果，避免迟到的响应覆盖新令牌或退出后的空状态。
        if (renew && token && !RENEWAL_EXCLUDED.has(config.url ?? '')) {
            const renewed = readRenewedToken(responseHeaders)
            if (renewed && getToken() === token) {
                setToken(renewed)
            }
        }
        return result.data
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
            expireIfCurrent()
        }
        if (!silent) notify.error(error instanceof Error ? error.message : '请求失败')
        throw error
    }
}
