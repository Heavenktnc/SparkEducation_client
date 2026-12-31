import {createRouter, createWebHistory, type RouteRecordRaw} from 'vue-router'
import {usePermissionStore} from '@/stores/permission'
import {useUserStore} from '@/stores/user'

export function createAppRouter(base: string, routes: RouteRecordRaw[]) {
    const router = createRouter({
        history: createWebHistory(base),
        routes: [...routes, {path: '/:pathMatch(.*)*', redirect: '/'}],
        scrollBehavior: () => ({top: 0}),
    })

    // 配置权限点的页面同时要求登录。未登录时跳转至登录页，已登录但缺少权限时返回首页。
    router.beforeEach(to => {
        const {permission, requiresAuth} = to.meta
        if ((requiresAuth || permission) && !useUserStore().authenticated) return {name: 'login'}
        if (typeof permission === 'string' && !usePermissionStore().allows(permission)) return '/'
    })
    router.afterEach(to => {
        document.title = `${to.meta.title} · 火花教育`
    })
    return router
}
