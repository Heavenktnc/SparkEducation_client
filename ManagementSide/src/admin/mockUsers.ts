import {lessons} from './workspace'

export const subjects = [...new Set(lessons.map(item => item.topic)), '未分配']
export const roles = ['学生', '教师'] as const

export interface PlatformUser {
    id: number
    name: string
    account: string
    email: string
    role: typeof roles[number]
    subject?: string
    enabled: boolean
    created: string
}

const key = 'spark.admin.demo.users.v1'
const sample: [string, string, PlatformUser['role']][] = [
    ['苏雨桐', 'suyutong', '学生'], ['林晓', 'linxiao', '教师'],
    ['陈思远', 'chensiyuan', '学生'], ['周宁', 'zhouning', '教师'],
    ['夏知行', 'xiazhixing', '学生'], ['许清禾', 'xuqinghe', '学生'],
    ['陈宇', 'chenyu', '教师'], ['吴星辰', 'wuxingchen', '学生'],
    ['沈然', 'shenran', '教师'], ['叶青', 'yeqing', '教师'],
    ['陆以安', 'luyian', '学生'], ['白露', 'bailu', '学生'],
    ['许言', 'xuyan', '教师'], ['何明轩', 'hemingxuan', '学生'],
    ['杨乐', 'yangle', '学生'], ['宋一凡', 'songyifan', '学生'],
]

export function localDate(date = new Date()) {
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map(value => String(value).padStart(2, '0')).join('-')
}

export function loadUsers(): PlatformUser[] {
    const stored = localStorage.getItem(key)
    const users: PlatformUser[] = stored ? JSON.parse(stored) : sample.map(([name, account, role], index) => {
        const date = new Date()
        date.setDate(date.getDate() - index * 2)
        return {
            id: 1000 + sample.length - index, name, account, role,
            email: account + '@example.com', created: localDate(date),
            enabled: ![3, 8, 11].includes(index),
        }
    })
    for (const user of users) {
        if (user.role === '教师') {
            user.subject ??= lessons.find(item => item.teacherId === user.id)?.topic ?? '未分配'
        }
    }
    if (!stored) saveUsers(users)
    return users
}

export function saveUsers(users: PlatformUser[]) {
    localStorage.setItem(key, JSON.stringify(users))
}

export function loadSchedule(users = loadUsers()) {
    return lessons.map(item => ({
        ...item,
        teacher: users.find(user => user.id === item.teacherId && user.role === '教师')?.name ?? '待安排',
    }))
}
