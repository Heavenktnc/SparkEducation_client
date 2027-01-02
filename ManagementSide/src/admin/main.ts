import {bootstrap} from '@/bootstrap'
import {createAppRouter} from '@/router'
import type {RouteLocation, RouteLocationRaw} from 'vue-router'
import Layout from './Layout.vue'
import './admin.css'
import {navigation} from './workspace'

const overview = () => import('./views/Overview.vue')
const dashboard = () => import('./views/Dashboard.vue')
const management = () => import('./views/Management.vue')
const directory = () => import('./views/Users.vue')
const catalog = () => import('./views/Courses.vue')
const editor = () => import('./views/CourseEditor.vue')
const reviewWorkspace = () => import('./views/ReviewWorkspace.vue')
const reviewSettings = () => import('./views/ReviewSettings.vue')
const settings = () => import('./views/Settings.vue')
const tools = () => import('./views/SystemTools.vue')
const pages = {
    '/': overview,
    '/users': directory,
    '/teachers': directory,
    '/catalog': catalog,
    '/orders': management,
    '/tools': tools,
    '/settings': settings,
}

/** 旧课程管理地址按 status 查询参数分流到对应状态页面，未指定状态时默认进入待审批，其余筛选参数原样保留。 */
function redirectCatalog(to: RouteLocation): RouteLocationRaw {
    const rawStatus = typeof to.query.status === 'string' ? to.query.status : ''
    const query = {...to.query}
    delete query.status
    if (rawStatus === 'PUBLISHED') {
        return {path: '/catalog/published', query}
    }
    if (rawStatus === 'DRAFT') {
        return {path: '/catalog/drafts', query}
    }
    if (rawStatus === 'REJECTED') {
        return {path: '/catalog/rejected', query}
    }
    if (rawStatus === 'OFFLINE') {
        return {path: '/catalog/offline', query}
    }
    return {path: '/catalog/pending', query}
}

bootstrap(createAppRouter([
    {
        path: '/',
        component: Layout,
        children: [
            ...navigation
                .filter(item => item.path !== '/catalog')
                .map(item => ({
                    path: item.path.slice(1),
                    component: pages[item.path],
                    meta: {title: item.label},
                })),
            {path: 'catalog', redirect: redirectCatalog},
            {
                path: 'catalog/published',
                component: catalog,
                meta: {title: '已发布课程', section: '/catalog', courseScope: 'PUBLISHED'},
            },
            {
                path: 'catalog/pending',
                component: catalog,
                meta: {title: '待审批课程', section: '/catalog', courseScope: 'PENDING'},
            },
            {
                path: 'catalog/drafts',
                component: catalog,
                meta: {title: '草稿箱', section: '/catalog', courseScope: 'DRAFTS'},
            },
            {
                path: 'catalog/rejected',
                component: catalog,
                meta: {title: '已退回课程', section: '/catalog', courseScope: 'REJECTED'},
            },
            {
                path: 'catalog/offline',
                component: catalog,
                meta: {title: '已下架课程', section: '/catalog', courseScope: 'OFFLINE'},
            },
            // 审核工作区与审核设置必须先于 catalog/:courseId 声明，避免被动态课程编号路由吞掉。
            {
                path: 'catalog/review-settings',
                component: reviewSettings,
                meta: {title: '审核设置', section: '/catalog'},
            },
            {
                path: 'catalog/review/:taskId',
                component: reviewWorkspace,
                meta: {title: '审核工作区', section: '/catalog'},
            },
            {path: 'catalog/:courseId', component: editor, meta: {title: '课程编辑', section: '/catalog'}},
            {path: 'schedule', component: dashboard, meta: {title: '今日课表', section: '/teachers'}},
            {path: 'reports', redirect: '/'},
            {path: 'courses', redirect: {path: '/catalog/pending'}},
        ],
    },
    {path: '/login', name: 'login', component: () => import('./views/Login.vue'), meta: {title: '管理员登录'}},
]))
