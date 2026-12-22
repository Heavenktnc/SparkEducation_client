import axios, { type AxiosRequestConfig } from 'axios'
import { ElMessage } from 'element-plus'
import { getToken } from './auth'
import { useUserStore } from '@/stores/user'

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

const http = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL, timeout: 8000 })
// 每次发送前读取当前令牌，避免登录状态变化后继续使用旧凭证。
http.interceptors.request.use(config => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
}, undefined, { synchronous: true })

/**
 * 成功时仅返回业务数据，失败时将异常交给调用方处理。
 * @param config 请求配置，接口路径相对于网关的统一前缀。
 * @param silent 是否关闭全局错误提示。
 */
export async function request<T>(config: AxiosRequestConfig, silent = false): Promise<T> {
  try {
    const { data: result } = await http.request<Result<T>>(config)
    // 部分接口通过响应体报告登录失效，网关直接返回的 HTTP 401 在下方异常分支处理。
    if (result.code === 401) expireSession()
    if (result.code !== 200) throw new Error(result.message || '接口响应异常')
    return result.data
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) expireSession()
    if (!silent) ElMessage.error(error instanceof Error ? error.message : '请求失败')
    throw error
  }
}
