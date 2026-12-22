import { bootstrap } from '@/bootstrap'
import { createAppRouter } from '@/router'
import Layout from './Layout.vue'
import './admin.css'
import { navigation } from './workspace'

bootstrap(createAppRouter([
  {
    path: '/',
    component: Layout,
    children: [
      ...navigation.filter(item => item.path !== '/courses').map(item => ({
        path: item.path.slice(1),
        component: () => import('./views/Dashboard.vue'),
        meta: { title: item.label },
      })),
      { path: 'courses', component: () => import('./views/Review.vue'), meta: { title: '课程审核' } },
    ],
  },
  { path: '/login', name: 'login', component: () => import('./views/Login.vue'), meta: { title: '管理员登录' } },
]))
