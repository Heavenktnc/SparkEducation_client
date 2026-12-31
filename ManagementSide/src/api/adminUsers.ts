import {isAxiosError} from 'axios'
import {request} from '@/utils/request'

/** 角色编码，与后端 USER_ROLE 列一致：STUDENT 学生，TEACHER 教师。 */
export type UserRole = 'STUDENT' | 'TEACHER'

/** 管理台用户列表中的一条用户，对应后端 AdminUserVo，不包含密码哈希。 */
export interface AdminUser {
    userId: string
    displayName: string
    account: string
    mail: string | null
    phoneNumber: string | null
    address: string | null
    role: UserRole
    enabled: boolean
    created: string
}

/** 新增用户提交的数据：登录账号由服务端自动生成，password 留空时后端使用账号本身作为初始密码。 */
export interface CreateUserPayload {
    displayName: string
    mail: string
    /** 11 位手机号，选填；不填时不写入。 */
    phoneNumber?: string
    role: UserRole
    enabled: boolean
    /** 初始密码，选填；不填则与自动生成的登录账号一致。 */
    password?: string
}

/** 新增用户成功后返回的服务端生成信息，account 即登录账号。 */
export interface CreatedUser {
    userId: string
    account: string
}

/** 编辑用户提交的数据，包含资料字段；手机号不传时后端保持原号码不变，地址传空字符串表示清空。 */
export interface UpdateUserPayload {
    displayName: string
    account: string
    mail: string
    role: UserRole
    /** 新的 11 位手机号；留空时不传，后端不会修改原号码。 */
    phoneNumber?: string
    /** 联系地址；空字符串表示清空地址。 */
    address?: string
}

/** 查询用户管理页的全部用户，按创建时间倒序返回。 */
export function listAdminUsers() {
    return request<AdminUser[]>({url: '/admin/users', method: 'GET'})
}

/** 新增用户，登录账号由后端生成；失败时由调用方展示后端返回的具体原因。 */
export function createAdminUser(data: CreateUserPayload) {
    return request<CreatedUser>({url: '/admin/users', method: 'POST', data}, true)
}

/** 编辑指定用户的资料，失败时由调用方展示后端返回的具体原因。 */
export function updateAdminUser(userId: string, data: UpdateUserPayload) {
    return request<null>({url: `/admin/users/${encodeURIComponent(userId)}`, method: 'PUT', data}, true)
}

/** 启用或禁用指定用户。 */
export function updateAdminUserStatus(userId: string, enabled: boolean) {
    return request<null>({
        url: `/admin/users/${encodeURIComponent(userId)}/status`,
        method: 'PATCH',
        data: {enabled},
    }, true)
}

/** 取出后端返回的业务提示（如“该账号已存在”），取不到时使用调用方给的兜底文案。 */
export function userErrorMessage(cause: unknown, fallback = '操作失败，请稍后重试。'): string {
    if (isAxiosError(cause)) {
        const message = (cause.response?.data as { message?: unknown } | undefined)?.message
        if (typeof message === 'string' && message) return message
        if (!cause.response) return '无法连接后端服务，请检查后端网关和服务是否已启动。'
    }
    if (cause instanceof Error && cause.message) return cause.message
    return fallback
}
