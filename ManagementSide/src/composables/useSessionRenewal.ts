import {onBeforeUnmount, onMounted} from 'vue'
import {getAdminSession} from '@/api/adminAuth'
import {
    getToken,
    IDLE_LOGOUT_MESSAGE,
    isTokenExpired,
    tokenExpiresAt,
    tokenNeedsRenewal,
} from '@/utils/auth'
import {exitSession} from '@/utils/session'

/** 检查是否需要续期的间隔（毫秒）。 */
const CHECK_INTERVAL_MS = 30_000
/** 最近一次主动交互在这个时间窗内才视为用户仍在操作，避免页面闲置时令牌被不断续期。 */
const ACTIVITY_WINDOW_MS = 120_000
/** 只统计按下指针、按键和滚轮这些主动操作，忽略鼠标移动等被动事件。 */
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel'] as const
/** 浏览器定时器可接受的最大延时，超过后会被当作 0 立即执行。 */
const MAX_TIMEOUT_MS = 2 ** 31 - 1

/**
 * 在管理台页面活跃期间为即将到期的登录会话续期，并在闲置超过有效期时自动退出并提示。
 * 停留在编辑表单等场景时可能长时间没有业务请求，这里在检测到最近有主动操作、
 * 且令牌剩余有效期不足三分之一时，调用一次会话查询接口，由网关在响应头返回续签后的令牌并写入会话存储。
 * 最近没有操作时不续期，令牌按过期时间失效后立即清理会话并回到登录页展示退出原因。
 * 需要挂载在管理台布局组件内，组件卸载时清理监听和定时器。
 */
export function useSessionRenewal() {
    let lastActivityAt = 0
    let timer: number | undefined
    let expiryTimer: number | undefined
    let checking = false
    let exited = false

    function markActivity() {
        lastActivityAt = Date.now()
    }

    /** 令牌因闲置到期时退出登录，由登录页展示长时间未操作的提示。 */
    function expireIdleSession() {
        if (exited) {
            return
        }
        exited = true
        exitSession(IDLE_LOGOUT_MESSAGE)
    }

    /**
     * 在令牌的过期时刻安排一次检查。
     * 续签后令牌字符串变化，旧定时器触发时 check 会按新令牌的过期时间重新安排，无需额外通知。
     */
    function scheduleExpiryCheck() {
        window.clearTimeout(expiryTimer)
        const token = getToken()
        const expiresAt = token ? tokenExpiresAt(token) : null
        if (expiresAt === null) {
            return
        }
        const delay = expiresAt - Date.now()
        if (delay <= 0) {
            expireIdleSession()
            return
        }
        expiryTimer = window.setTimeout(check, Math.min(delay, MAX_TIMEOUT_MS))
    }

    function check() {
        const token = getToken()
        if (!token || exited) {
            return
        }
        if (isTokenExpired(token)) {
            expireIdleSession()
            return
        }
        scheduleExpiryCheck()
        if (checking || !tokenNeedsRenewal(token)) {
            return
        }
        if (Date.now() - lastActivityAt > ACTIVITY_WINDOW_MS) {
            return
        }
        checking = true
        // 续签结果由请求层根据响应头保存；网络异常时保留当前令牌，等待下一次检查或后续请求再续签。
        void getAdminSession().catch(() => undefined).finally(() => {
            checking = false
            scheduleExpiryCheck()
        })
    }

    /** 后台标签页的定时器可能被浏览器延迟，回到页面时立即确认令牌是否仍然有效。 */
    function handleVisibilityChange() {
        if (document.visibilityState === 'visible') {
            check()
        }
    }

    onMounted(() => {
        ACTIVITY_EVENTS.forEach(name => window.addEventListener(name, markActivity, {capture: true, passive: true}))
        document.addEventListener('visibilitychange', handleVisibilityChange)
        timer = window.setInterval(check, CHECK_INTERVAL_MS)
        scheduleExpiryCheck()
    })

    onBeforeUnmount(() => {
        ACTIVITY_EVENTS.forEach(name => window.removeEventListener(name, markActivity, {capture: true}))
        document.removeEventListener('visibilitychange', handleVisibilityChange)
        window.clearInterval(timer)
        window.clearTimeout(expiryTimer)
    })
}
