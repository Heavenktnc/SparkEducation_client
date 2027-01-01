import {useUserStore} from '@/stores/user'
import {saveLogoutNotice} from '@/utils/auth'

/**
 * 清理当前登录态并携带原因返回登录页。
 * 使用整页跳转结束旧页面上的定时器和未完成请求，退出原因写入会话存储，登录页挂载时取出展示。
 *
 * @param message 在登录页展示的退出原因，为空时不展示提示
 */
export function exitSession(message = '') {
    useUserStore().signOut(message)
    if (message) {
        saveLogoutNotice(message)
    }
    if (location.pathname !== '/login') {
        location.replace('/login')
    }
}
