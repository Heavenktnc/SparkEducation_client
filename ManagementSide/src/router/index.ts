import {createRouter, createWebHistory, type RouteRecordRaw} from 'vue-router'
import {getToken} from '@/utils/auth'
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
                if (getToken() === token && Array.isArray(profile.roles) && profile.roles.includes('ADMIN')) {
                    user.signIn(token, profile)
                    return true
                }
            } catch (cause) {
                message = authErrorMessage(cause, true)
            }
            if (getToken() === token) {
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
