import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { getToken } from '@/utils/auth'
import { request } from '@/utils/request'
import { useUserStore } from '@/stores/user'

export function createAppRouter(routes: RouteRecordRaw[]) {
  const router = createRouter({
    history: createWebHistory(),
    routes: [...routes, { path: '/:pathMatch(.*)*', redirect: '/' }],
    scrollBehavior: () => ({ top: 0 }),
  })

  // 登录页是唯一公开页面。每次进入管理页面都由服务端确认会话和角色。
  router.beforeEach(async to => {
    if (to.name === 'login') return true
    const token = getToken()
    const user = useUserStore()
    if (token) {
      try {
        const profile = await request<{ username: string; roles: string[]; permissions?: string[] }>(
          { url: '/admin/session' }, true,
        )
        if (getToken() === token && Array.isArray(profile.roles) && profile.roles.includes('ADMIN')) {
          user.signIn(token, profile.username, profile.roles, profile.permissions ?? [])
          return true
        }
      } catch {
        // 服务不可用时也不展示后台内容。
      }
      user.signOut()
    }
    return { name: 'login', replace: true }
  })
  router.afterEach(to => { document.title = `${to.meta.title} · 火花教育平台管理` })
  return router
}
