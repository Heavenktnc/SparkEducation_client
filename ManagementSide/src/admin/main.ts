import {bootstrap} from '@/bootstrap'
import {createAppRouter} from '@/router'
import Layout from './Layout.vue'
import './admin.css'
import {navigation} from './workspace'

const overview = () => import('./views/Overview.vue')
const dashboard = () => import('./views/Dashboard.vue')
const management = () => import('./views/Management.vue')
const directory = () => import('./views/Users.vue')
const pages = {
    '/': overview,
    '/users': directory,
    '/teachers': directory,
    '/catalog': dashboard,
    '/orders': management,
    '/reports': overview,
    '/settings': management,
}

bootstrap(createAppRouter([
    {
        path: '/',
        component: Layout,
        children: [
            ...navigation.map(item => ({
                path: item.path.slice(1),
                component: pages[item.path],
                meta: {title: item.label},
            })),
            {path: 'schedule', component: dashboard, meta: {title: '今日课表', section: '/teachers'}},
            {
                path: 'courses',
                component: () => import('./views/Review.vue'),
                meta: {title: '课程审核', section: '/catalog'}
            },
        ],
    },
    {path: '/login', name: 'login', component: () => import('./views/Login.vue'), meta: {title: '管理员登录'}},
]))
