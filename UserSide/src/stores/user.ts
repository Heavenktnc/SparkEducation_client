import {defineStore} from 'pinia'
import {clearToken, getToken, setToken} from '@/utils/auth'

export const useUserStore = defineStore('user', {
    state: () => ({
        // 页面刷新后只能从当前会话恢复令牌状态，角色和权限仍需由用户信息接口提供。
        authenticated: !!getToken(),
        username: '',
        unread: 0,
        inboxRevision: 0,
        roles: [] as string[],
        permissions: [] as string[],
    }),
    actions: {
        signIn(token: string, username: string, roles: string[], permissions: string[]) {
            setToken(token)
            Object.assign(this, {authenticated: true, username, roles, permissions})
        },
        signOut() {
            clearToken()
            this.$reset()
        },
    },
})
