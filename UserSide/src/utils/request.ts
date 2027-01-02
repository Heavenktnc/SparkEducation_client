import axios, {type AxiosRequestConfig} from 'axios'
import {apiPrefix, timeoutMs} from '../../../config/http.json'
import {ElMessage} from 'element-plus'
import {getToken, setToken} from './auth'
import {useUserStore} from '@/stores/user'

/** 与后端统一响应体保持一致，业务状态码与 HTTP 状态码分别处理。 */
export interface Result<T> {
    code: number
    message: string
    data: T
    traceId: string
    timestamp: number
}

// 两端共用请求前缀和毫秒级超时。生产环境由站点反向代理转发，避免访问终端本机的网关。
const http = axios.create({baseURL: apiPrefix, timeout: timeoutMs})

/**
 * 成功时仅返回业务数据，失败时将异常交给调用方处理。
 * @param config 请求配置，接口路径相对于网关的统一前缀。
 * @param silent 是否关闭全局错误提示。
 */
export async function request<T>(config: AxiosRequestConfig, silent = false, renew = true): Promise<T> {
    const token = config.url === '/auth/login' ? null : getToken()
    const headers = token ? {...config.headers, Authorization: 'Bearer ' + token} : config.headers
    const expire = () => {
        if (token && token === getToken()) useUserStore().signOut()
    }
    try {
        const {data: result, headers: response} = await http.request<Result<T>>({...config, headers})
        // 部分接口通过响应体报告登录失效，网关直接返回的 HTTP 401 在下方异常分支处理。
        if (result.code === 401) expire()
        if (result.code !== 200) throw new Error(result.message || '接口响应异常')
        const renewed = response['x-refreshed-token']
        if (renew && token && token === getToken() && typeof renewed === 'string' && renewed) {
            setToken(renewed)
        }
        return result.data
    } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) expire()
        if (!silent) ElMessage.error(error instanceof Error ? error.message : '请求失败')
        throw error
    }
}
