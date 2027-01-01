import {isAxiosError} from 'axios'
import {SESSION_EXPIRED_MESSAGE} from '@/utils/auth'
import {request} from '@/utils/request'

interface LoginToken {
    accessToken: string
    tokenType: 'Bearer'
    expiresIn: number
}

interface SessionProfile {
    username: string
    roles: string[]
    permissions?: string[]
    /** 登录账号，对应 sa_system_user.ACCOUNT。 */
    account?: string | null
    /** 联系电话，对应 sa_system_user.PHONE_NUMBER。 */
    phoneNumber?: string | null
    /** 电子邮箱，对应 sa_system_user.MAIL。 */
    mail?: string | null
    /** 联系地址，对应 sa_system_user.ADDRESS。 */
    address?: string | null
}

/** 网关连接失败、业务服务不可用和凭证错误需要分别提示。 */
export function authErrorMessage(cause: unknown, session = false): string {
    if (isAxiosError(cause)) {
        if (cause.code === 'ECONNABORTED' || cause.code === 'ETIMEDOUT' || cause.response?.status === 504) {
            return '后端服务响应超时，请检查服务状态和网络连接。'
        }
        if (!cause.response || cause.response.data?.error === 'GATEWAY_UNREACHABLE') {
            return '无法连接后端网关，请检查 spark-gateway 是否已启动及网关地址是否正确。'
        }
        switch (cause.response.status) {
            case 400:
                return '请检查账号和密码格式。'
            case 401:
                return session ? SESSION_EXPIRED_MESSAGE : '账号或密码错误，请重新输入。'
            case 403:
                return '当前请求无权访问管理台。'
            case 404:
                return '找不到管理台认证接口，请检查网关路由和接口地址。'
            case 429:
                return '登录尝试次数过多，请稍后再试。'
            case 500:
            case 502:
            case 503:
                return '后端认证服务不可用，请检查 spark-master 是否已启动及其依赖是否正常。'
        }
    }
    return '管理台认证接口响应异常，请检查后端服务。'
}

/** 仅提交账号和原始密码，登录身份域由管理台入口确定。 */
export function loginAdmin(username: string, password: string) {
    return request<LoginToken>({
        url: '/admin/login',
        method: 'POST',
        data: {username, password},
    }, true)
}

/** 从服务端确认当前账号和角色，页面刷新后也需重新校验。 */
export function getAdminSession() {
    return request<SessionProfile>({url: '/admin/session', method: 'GET'}, true)
}

/** 由后端从令牌确定当前管理员，确认密码仅用于前端校验。 */
export function changeAdminPassword(currentPassword: string, newPassword: string) {
    return request<null>({
        url: '/admin/password',
        method: 'POST',
        data: {currentPassword, newPassword},
    }, true)
}

/** 改密不会自动重试。连接中断时无法确定提交结果，提示用户核对新密码。 */
export function passwordErrorMessage(cause: unknown): string {
    if (isAxiosError(cause)) {
        switch (cause.response?.status) {
            case 400:
                return '请检查当前密码是否正确，新密码需为 8 至 128 个字符。'
            case 401:
                return SESSION_EXPIRED_MESSAGE
            case 403:
                return '当前账号没有修改权限。'
            case 404:
            case 405:
                return '修改密码接口不可用，请检查认证服务版本。'
            case 429:
                return '修改尝试过于频繁，请稍后再试。'
        }
    }
    return '无法确认修改结果，请检查网络和服务状态，或使用新密码重新登录。'
}

/** 请求后端撤销当前令牌，不影响同账号的其他会话。 */
export function logoutAdmin() {
    return request<null>({url: '/admin/logout', method: 'POST'}, true)
}
