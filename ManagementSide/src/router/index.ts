import {createRouter, createWebHistory, type RouteRecordRaw} from 'vue-router'
import {isAxiosError} from 'axios'
import {getToken, IDLE_LOGOUT_MESSAGE, isSameSessionToken, isTokenExpired} from '@/utils/auth'
import {authErrorMessage, getAdminSession} from '@/api/adminAuth'
import {useUserStore} from '@/stores/user'

export function createAppRouter(routes: RouteRecordRaw[]) {
    const router = createRouter({
        history: createWebHistory(),
        routes: [...routes, {path: '/:pathMatch(.*)*', redirect: '/'}],
        scrollBehavior: () => ({top: 0}),
    })

    // 登录页是唯一公开页面。每次进入管理页面都由服务端确认会话和角色。
    router.beforeEach(async to => {
        if (to.name === 'login') return true
        const token = getToken()
        const user = useUserStore()
        if (token) {
            let message = '当前账号没有管理台访问权限。'
            try {
                const profile = await getAdminSession()
                // 请求期间网关可能为临近到期的令牌续签，同一会话令牌编号不变，应使用最新的令牌字符串。
                const current = getToken()
                if (current && isSameSessionToken(current, token)
                    && Array.isArray(profile.roles) && profile.roles.includes('ADMIN')) {
                    user.signIn(current, profile)
                    return true
                }
            } catch (cause) {
                // 令牌按过期时间失效说明长时间未操作，与主动注销等普通失效分开提示。
                const unauthorized = isAxiosError(cause) && cause.response?.status === 401
                message = unauthorized && isTokenExpired(token) ? IDLE_LOGOUT_MESSAGE : authErrorMessage(cause, true)
            }
            // 仅在本地令牌仍属于本次会话时清理，避免清除请求期间新登录或已续签的其他会话。
            const latest = getToken()
            if (latest === token || isSameSessionToken(latest, token)) {
                user.signOut(message)
            }
        }
        return {name: 'login', replace: true}
    })
    router.afterEach(to => {
        document.title = `${to.meta.title} · 火花教育平台管理`
    })
    return router
}
