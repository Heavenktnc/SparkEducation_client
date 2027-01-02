import {bootstrap} from '@/bootstrap'
import {createAppRouter} from '@/router'
import Layout from './Layout.vue'
import './user.css'

const catalog = () => import('./views/Catalog.vue')
bootstrap(createAppRouter('/', [{
    path: '/',
    component: Layout,
    children: [
        {path: '', name: 'home', component: catalog, meta: {title: '首页'}},
        {path: 'courses', name: 'courses', component: catalog, meta: {title: '课程中心'}},
        {path: 'learning', name: 'learning', component: catalog, meta: {title: '我的学习'}},
        {path: 'teaching', component: () => import('./views/Teaching.vue'), meta: {title: '教师工作台'}},
        {
            path: 'notifications', name: 'notifications', component: () => import('./views/Notifications.vue'),
            meta: {title: '我的通知', requiresAuth: true},
        },
        {path: 'login', name: 'login', component: () => import('./views/Login.vue'), meta: {title: '登录'}},
    ],
}]))
