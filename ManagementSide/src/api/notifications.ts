import {request} from '@/utils/request'

export interface Inbox {
    records: {
        id: string
        type: string
        title: string
        body: string
        taskId: string | null
        createdTime: string
        readTime: string | null
    }[]
    total: number
    page: number
    size: number
    unread: number
    canPublish: boolean
}

export interface Announcement {
    scope: 'ALL' | 'FILTERED'
    role?: 'TEACHER' | 'STUDENT'
    userIds?: string[]
    title: string
    body: string
}

const base = '/admin/notifications'
export const getInbox = (page: number, filter: string, read: boolean | undefined, keyword: string, background = false) =>
    request<Inbox>({url: base, params: {page, filter: filter.toUpperCase(), read, keyword}}, true, !background)
export const readNotice = (id?: string) =>
    request<null>({url: base + (id ? '/' + encodeURIComponent(id) + '/read' : '/read-all'), method: 'POST'}, true)

/** 批量操作只发送确认时选中的编号。 */
export function updateNotices(ids: string[], action: 'read' | 'delete') {
    return request<null>({url: base + '/batch-' + action, method: 'POST', data: {ids}}, true)
}

export const deleteNotice = (id: string) =>
    request<null>({url: base + '/' + encodeURIComponent(id), method: 'DELETE'}, true)
export const announce = (action: 'preview' | 'send', data: Announcement) =>
    request<number>({url: base + '/' + action, method: 'POST', data}, true)
