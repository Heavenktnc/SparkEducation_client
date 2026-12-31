import {BookOpen, ChartNoAxesCombined, GraduationCap, LayoutGrid, Settings, ShoppingBag, Users} from 'lucide-vue-next'

export const navigation = [
    {path: '/', label: '数据看板', icon: LayoutGrid},
    {path: '/users', label: '用户管理', icon: Users},
    {path: '/teachers', label: '教师管理', icon: GraduationCap},
    {path: '/catalog', label: '课程管理', icon: BookOpen},
    {path: '/orders', label: '订单管理', icon: ShoppingBag},
    {path: '/reports', label: '数据分析', icon: ChartNoAxesCombined},
    {path: '/settings', label: '系统设置', icon: Settings},
] as const

// 暂无排课接口，演示课表按本地时间显示状态；教师姓名直接写在示例里，不再依赖示例用户数据。
export const lessons = [
    {
        teacherId: 1015,
        teacher: '林晓',
        topic: '前端开发',
        course: '从零搭建 Vue 3 应用',
        time: '09:00',
        room: '01',
        color: '#ffb378'
    },
    {
        teacherId: 1010,
        teacher: '陈宇',
        topic: '产品设计',
        course: 'UI 设计与交互基础',
        time: '10:30',
        room: '02',
        color: '#bed1e0'
    },
    {
        teacherId: 1013,
        teacher: '周宁',
        topic: '后端开发',
        course: 'Java 微服务架构实战',
        time: '14:00',
        room: '03',
        color: '#e4cab1'
    },
    {
        teacherId: 1004,
        teacher: '许言',
        topic: '前端开发',
        course: 'TypeScript 类型系统',
        time: '16:00',
        room: '02',
        color: '#c5d4b6'
    },
    {
        teacherId: 1007,
        teacher: '叶青',
        topic: '产品设计',
        course: '用户研究与产品原型',
        time: '19:30',
        room: '01',
        color: '#f1b4a7'
    },
    {
        teacherId: 1008,
        teacher: '沈然',
        topic: '后端开发',
        course: 'MySQL 数据库入门',
        time: '21:00',
        room: '03',
        color: '#c5bce1'
    },
].map((item, index) => ({...item, index}))
