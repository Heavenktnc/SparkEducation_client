import axios, {type AxiosRequestConfig} from 'axios'
import {apiPrefix, timeoutMs} from '../../../config/http.json'
import {notify} from '@/utils/notify'
import {getToken} from './auth'
import {useUserStore} from '@/stores/user'

/** 与后端统一响应体保持一致，业务状态码与 HTTP 状态码分别处理。 */
export interface Result<T> {
    code: number
    message: string
    data: T
    traceId: string
    timestamp: number
}

function expireSession() {
    useUserStore().signOut()
    if (location.pathname !== '/login') location.replace('/login')
}

// 两端共用请求前缀和毫秒级超时。生产环境由站点反向代理转发，避免访问终端本机的网关。
const http = axios.create({baseURL: apiPrefix, timeout: timeoutMs})

/**
 * 成功时仅返回业务数据，失败时将异常交给调用方处理。
 * @param config 请求配置，接口路径相对于网关的统一前缀。
 * @param silent 是否关闭全局错误提示。
 */
export async function request<T>(config: AxiosRequestConfig, silent = false): Promise<T> {
    // 登录无需旧令牌。记录本次发送的令牌，防止迟到的 401 清除刚建立的新会话。
    const token = config.url === '/admin/login' ? null : getToken()
    // 会话检查由路由守卫负责清理并展示失败原因，避免全页跳转丢失提示。
    const expireIfCurrent = () => {
        if (config.url !== '/admin/session' && token && token === getToken()) {
            expireSession()
        }
    }
    const headers = token ? {...config.headers, Authorization: `Bearer ${token}`} : config.headers
    try {
        const {data: result} = await http.request<Result<T>>({...config, headers})
        // 部分接口通过响应体报告登录失效，网关直接返回的 HTTP 401 在下方异常分支处理。
        if (result.code === 401) {
            expireIfCurrent()
        }
        if (result.code !== 200) throw new Error(result.message || '接口响应异常')
        return result.data
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
            expireIfCurrent()
        }
        if (!silent) notify.error(error instanceof Error ? error.message : '请求失败')
        throw error
    }
}
