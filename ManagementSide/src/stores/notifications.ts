import {computed, ref} from 'vue'
import {defineStore} from 'pinia'
import {deleteNotice, getInbox, readNotice, updateNotices, type Inbox} from '@/api/notifications'
import {formatDateTime} from '@/admin/course/courseMeta'
import {notify} from '@/utils/notify'

export type NoticeType = 'review' | 'system'
export type Notice = ReturnType<typeof toNotice>

function toNotice(item: Inbox['records'][number]) {
    return {
        ...item,
        type: item.taskId ? 'review' as const : 'system' as const,
        time: formatDateTime(item.createdTime),
        unread: !item.readTime,
        to: item.taskId ? '/catalog/review/' + encodeURIComponent(item.taskId) : undefined,
        action: item.taskId ? '查看任务' : undefined,
    }
}

export const useNotificationStore = defineStore('notifications', () => {
    const inbox = ref<Inbox>()
    const filter = ref<'all' | NoticeType>('all')
    const read = ref<boolean>()
    const keyword = ref('')
    const notices = computed(() => inbox.value?.records.map(toNotice) ?? [])
    const unread = computed(() => inbox.value?.unread ?? 0)
    const busy = ref(false)
    const failed = ref(false)
    let generation = 0
    let session = 0

    // 丢弃筛选、翻页或切换账号之前发出的旧请求。
    async function refresh(page = inbox.value?.page ?? 1, background = false): Promise<void> {
        const version = ++generation
        if (!background) {
            busy.value = true
        }
        failed.value = false
        try {
            const result = await getInbox(page, filter.value, read.value, keyword.value, background)
            if (version !== generation) {
                return
            }
            if (page > 1 && !result.records.length) {
                return refresh(Math.max(1, Math.ceil(result.total / result.size)), background)
            }
            inbox.value = result
        } catch {
            if (version === generation) {
                failed.value = !background || !inbox.value
            }
        } finally {
            if (version === generation) {
                busy.value = false
            }
        }
    }

    async function update(action: () => Promise<unknown>, failure: string) {
        const current = session
        try {
            await action()
            if (current === session) {
                await refresh()
            }
            return current === session
        } catch {
            if (current === session) {
                notify.error(failure)
            }
            return false
        }
    }

    function markRead(id?: string) {
        return update(() => readNotice(id), '未能更新已读状态，请重试')
    }

    function remove(id: string) {
        return update(() => deleteNotice(id), '未能删除通知，请重试')
    }

    function batch(ids: string[], action: 'read' | 'delete') {
        return update(() => updateNotices(ids, action), action === 'read' ? '批量标为已读失败，请重试' : '批量删除失败，请重试')
    }

    function reset() {
        generation++
        session++
        inbox.value = undefined
        filter.value = 'all'
        read.value = undefined
        keyword.value = ''
        failed.value = busy.value = false
    }

    return {inbox, filter, read, keyword, notices, unread, busy, failed, refresh, markRead, remove, batch, reset}
})
