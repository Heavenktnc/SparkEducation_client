import {computed, onMounted, onUnmounted, ref} from 'vue'
import {defineStore, storeToRefs} from 'pinia'
import {getToken} from '@/utils/auth'
import {request} from '@/utils/request'

// 门户示例数据仅供布局和交互联调，课程接口就绪后由接口返回实际数据。
const examples = [
    {id: 'web', topic: '前端开发', title: '从零搭建 Vue 3 应用', level: '入门', lessons: 16, mark: 'Vue', tone: 'mint'},
    {
        id: 'java',
        topic: '后端开发',
        title: 'Java 微服务架构实战',
        level: '进阶',
        lessons: 24,
        mark: 'Java',
        tone: 'orange'
    },
    {id: 'design', topic: '产品设计', title: 'UI 设计与交互基础', level: '入门', lessons: 12, mark: 'UI', tone: 'iris'},
    {id: 'ts', topic: '前端开发', title: 'TypeScript 类型系统', level: '进阶', lessons: 10, mark: 'TS', tone: 'iris'},
    {id: 'db', topic: '后端开发', title: 'MySQL 数据库入门', level: '入门', lessons: 18, mark: 'SQL', tone: 'mint'},
    {id: 'ux', topic: '产品设计', title: '用户研究与产品原型', level: '进阶', lessons: 14, mark: 'UX', tone: 'orange'},
]

type Draft = Pick<typeof examples[number], 'title' | 'topic' | 'level' | 'lessons'>
type Decision = '已发布' | '已退回'
type Submission = Draft & { id: string; status: '待审核' | Decision }
const endpoint = '/admin/submissions'

const useCourseStore = defineStore('courses', () => {
    const submissions = ref<Submission[]>([])
    const published = computed(() => [
        ...examples,
        ...submissions.value.filter(item => item.status === '已发布')
            .map(item => ({...item, tone: 'orange', mark: '课程'})),
    ])

    let revision = 0

    async function sync(data?: object) {
        if (!getToken()) return false
        const version = ++revision
        try {
            const items = await request<Submission[]>({
                url: endpoint, method: data ? 'POST' : 'GET', data,
            })
            if (!Array.isArray(items)) throw new Error('课程数据异常')
            if (version === revision) submissions.value = items
            return true
        } catch {
            return false
        }
    }

    const pending = computed(() => submissions.value.filter(item => item.status === '待审核'))
    const review = (id: string, status: Decision) => sync({id, status})
    return {refresh: () => sync(), submissions, pending, published, review}
})

export function useCourses() {
    const store = useCourseStore()
    return {...storeToRefs(store), review: store.review}
}

export function useCourseSync() {
    const store = useCourseStore()
    const refresh = () => void store.refresh()
    onMounted(() => {
        refresh()
        window.addEventListener('focus', refresh)
    })
    onUnmounted(() => {
        window.removeEventListener('focus', refresh)
        store.submissions = []
    })
}
