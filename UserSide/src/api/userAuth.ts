import {request} from '@/utils/request'

export const login = (username: string, password: string) =>
    request<{ accessToken: string, mustChangePassword: boolean }>({
        url: '/auth/login', method: 'POST', data: {username, password},
    }, true)
export const changePassword = (currentPassword: string, newPassword: string) =>
    request<null>({url: '/auth/password', method: 'POST', data: {currentPassword, newPassword}}, true)
export const logout = () => request<null>({url: '/auth/logout', method: 'POST'}, true)
export const session = () => request<{ mustChangePassword: boolean }>({url: '/auth/session'}, true)
