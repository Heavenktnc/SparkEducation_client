import {request} from '@/utils/request'

export interface Inbox {
    records: {
        id: string
        title: string
        body: string
        createdTime: string
        readTime: string | null
    }[]
    total: number
    page: number
    size: number
    unread: number
}

const base = '/user/notifications'
export const getInbox = (page: number, background = false) => request<Inbox>({
    url: base,
    params: {page}
}, true, !background)
export const markRead = (id?: string) =>
    request<null>({url: base + (id ? '/' + encodeURIComponent(id) + '/read' : '/read-all'), method: 'POST'}, true)

/** 批量操作只发送确认时选中的编号。 */
export function updateNotices(ids: string[], action: 'read' | 'delete') {
    return request<null>({url: base + '/batch-' + action, method: 'POST', data: {ids}}, true)
}

export const deleteNotice = (id: string) =>
    request<null>({url: base + '/' + encodeURIComponent(id), method: 'DELETE'}, true)
