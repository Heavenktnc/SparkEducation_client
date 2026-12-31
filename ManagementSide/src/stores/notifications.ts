import {computed, ref} from 'vue'
import {defineStore} from 'pinia'
import {useCourses} from './courses'

export type NoticeType = 'review' | 'system' | 'security'

/** 抽屉中的单条通知，review 类由待审核课程实时生成，其余为系统占位消息。 */
export interface Notice {
    id: string
    type: NoticeType
    title: string
    body: string
    time: string
    unread: boolean
    /** 可选的跳转目标，点击后在标为已读的同时跳转。 */
    to?: string
    action?: string
}

// 后端通知接口就绪前，先用固定示例展示系统与安全类消息。
const systemNotices = [
    {
        id: 'system-welcome',
        type: 'system' as const,
        title: '欢迎使用管理平台',
        body: '你已成功登录火花教育管理平台，可在右上角修改个人信息与登录密码。',
        time: '昨天 09:12',
    },
    {
        id: 'security-login',
        type: 'security' as const,
        title: '新设备登录提醒',
        body: '你的账号于 12 月 30 日在新设备登录，如非本人操作请及时修改密码。',
        time: '12 月 30 日',
    },
]

export const useNotificationStore = defineStore('notifications', () => {
    const {pending} = useCourses()
    // 仅记录本次会话内已读的通知，刷新页面后重新计算未读状态。
    const readIds = ref<string[]>([])

    /** 待审核课程实时映射为待审核通知，课程被处理后通知自动消失。 */
    const notices = computed<Notice[]>(() => [
        ...pending.value.map((course) => ({
            id: `review-${course.id}`,
            type: 'review' as const,
            title: '新课程待审核',
            body: `《${course.title}》已提交审核，请尽快处理。`,
            time: '待处理',
            unread: !readIds.value.includes(`review-${course.id}`),
            to: '/courses',
            action: '去审核',
        })),
        ...systemNotices.map((notice) => ({
            ...notice,
            unread: !readIds.value.includes(notice.id),
        })),
    ])

    const unread = computed(() => notices.value.filter((notice) => notice.unread).length)

    function markRead(id: string) {
        if (!readIds.value.includes(id)) {
            readIds.value = [...readIds.value, id]
        }
    }

    /** 将全部通知标为已读。 */
    function markAllRead() {
        const merged = new Set([...readIds.value, ...notices.value.map((notice) => notice.id)])
        readIds.value = [...merged]
    }

    return {notices, unread, markRead, markAllRead}
})
