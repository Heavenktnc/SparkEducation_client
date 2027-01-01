const key = 'spark.admin.accessToken'
const noticeKey = 'spark.admin.logoutNotice'

/** 登录过期时在登录页展示的提示文案，区分闲置超时与普通凭证失效。 */
export const IDLE_LOGOUT_MESSAGE = '长时间未操作，已自动退出登录，请重新登录。'
export const SESSION_EXPIRED_MESSAGE = '登录已失效，请重新登录。'

/** JWT 载荷中与续期有关的声明，签发时间和过期时间的单位都是秒。 */
interface TokenClaims {
    iat?: number
    exp?: number
    jti?: string
}

export const getToken = () => sessionStorage.getItem(key)
export const setToken = (token: string) => sessionStorage.setItem(key, token)
export const clearToken = () => sessionStorage.removeItem(key)

/**
 * 暂存退出原因，供整页跳转到登录页后展示。
 * 请求层和闲置退出都会整页刷新，内存中的状态会被清空，因此借当前标签页的会话存储传递一次。
 */
export function saveLogoutNotice(message: string) {
    sessionStorage.setItem(noticeKey, message)
}

/** 读取并清除退出原因，避免下一次打开登录页时重复展示。 */
export function takeLogoutNotice(): string {
    const message = sessionStorage.getItem(noticeKey) ?? ''
    sessionStorage.removeItem(noticeKey)
    return message
}

/**
 * 解析 JWT 载荷中的签发时间、过期时间和令牌编号。
 * 载荷使用 Base64URL 编码且包含中文显示名，需要按 UTF-8 解码；令牌格式异常时返回 null。
 */
function readTokenClaims(token: string): TokenClaims | null {
    const segment = token.split('.')[1]
    if (!segment) {
        return null
    }
    try {
        const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
        const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='))
        const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
        const claims = JSON.parse(new TextDecoder().decode(bytes)) as TokenClaims
        return typeof claims.iat === 'number' && typeof claims.exp === 'number' ? claims : null
    } catch {
        return null
    }
}

/**
 * 读取令牌编号（jti）。同一次登录续签前后令牌字符串不同，但编号保持不变。
 *
 * @param token JWT 访问令牌
 * @returns 令牌编号；载荷无法解析或缺少编号时返回 null
 */
export function tokenSessionId(token: string): string | null {
    const claims = readTokenClaims(token)
    return typeof claims?.jti === 'string' ? claims.jti : null
}

/**
 * 判断两个令牌是否属于同一次登录会话，忽略续签带来的字符串变化。
 *
 * @param left 一个访问令牌，可以为空
 * @param right 另一个访问令牌，可以为空
 * @returns 任一令牌为空或编号不同时返回 false
 */
export function isSameSessionToken(left: string | null, right: string | null): boolean {
    if (!left || !right) {
        return false
    }
    if (left === right) {
        return true
    }
    const leftId = tokenSessionId(left)
    return leftId !== null && leftId === tokenSessionId(right)
}

/**
 * 读取令牌的过期时间戳（毫秒）。
 *
 * @param token JWT 访问令牌
 * @returns 过期时间戳；载荷无法解析或缺少过期时间时返回 null
 */
export function tokenExpiresAt(token: string): number | null {
    const claims = readTokenClaims(token)
    return claims?.exp === undefined ? null : claims.exp * 1000
}

/**
 * 判断令牌是否已按过期时间失效。
 * 结果基于浏览器本地时钟，仅用于区分退出原因和页面闲置检测，接口鉴权始终由服务端判定。
 *
 * @param token JWT 访问令牌
 * @param now 当前时间戳（毫秒），默认取系统时间
 * @returns 令牌已过期时返回 true，无法解析或未过期时返回 false
 */
export function isTokenExpired(token: string, now = Date.now()): boolean {
    const expiresAt = tokenExpiresAt(token)
    return expiresAt !== null && expiresAt <= now
}

/**
 * 判断令牌是否已进入续签窗口：剩余有效期不超过原有效期长度的三分之一。
 * 与网关的续签规则保持一致；令牌已过期或格式无法解析时返回 false，由服务端按登录失效处理。
 *
 * @param token JWT 访问令牌
 * @returns 需要续签时返回 true
 */
export function tokenNeedsRenewal(token: string): boolean {
    const claims = readTokenClaims(token)
    if (!claims || claims.iat === undefined || claims.exp === undefined) {
        return false
    }
    const lifetime = (claims.exp - claims.iat) * 1000
    const remaining = claims.exp * 1000 - Date.now()
    return lifetime > 0 && remaining > 0 && remaining * 3 <= lifetime
}
