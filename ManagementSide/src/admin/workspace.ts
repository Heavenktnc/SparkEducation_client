import { BookOpen, CalendarDays, ClipboardCheck, LayoutGrid, Users } from 'lucide-vue-next'

export const navigation = [
  { path: '/', label: '工作台', icon: LayoutGrid },
  { path: '/teachers', label: '教师名录', icon: Users },
  { path: '/schedule', label: '今日课表', icon: CalendarDays },
  { path: '/catalog', label: '课程目录', icon: BookOpen },
  { path: '/courses', label: '课程审核', icon: ClipboardCheck },
]

// 暂无排课接口，演示课表按本地时间显示状态。
export const lessons = [
  { teacher: '林晓', topic: '前端开发', course: '从零搭建 Vue 3 应用', time: '09:00', room: '01', color: '#ffb378' },
  { teacher: '陈宇', topic: '产品设计', course: 'UI 设计与交互基础', time: '10:30', room: '02', color: '#bed1e0' },
  { teacher: '周宁', topic: '后端开发', course: 'Java 微服务架构实战', time: '14:00', room: '03', color: '#e4cab1' },
  { teacher: '许言', topic: '前端开发', course: 'TypeScript 类型系统', time: '16:00', room: '02', color: '#c5d4b6' },
  { teacher: '叶青', topic: '产品设计', course: '用户研究与产品原型', time: '19:30', room: '01', color: '#f1b4a7' },
  { teacher: '沈然', topic: '后端开发', course: 'MySQL 数据库入门', time: '21:00', room: '03', color: '#c5bce1' },
].map((item, index) => ({ ...item, index }))
