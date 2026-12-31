interface LoginFields {
    username: string
    password: string
}

interface SavedLogin {
    key: CryptoKey
    iv: Uint8Array<ArrayBuffer>
    ciphertext: ArrayBuffer
}

const storeName = 'credentials'
const entry = 'admin'
const legacyAccount = 'spark.admin.rememberedAccount'
export const canRemember = window.isSecureContext && !!window.crypto?.subtle && 'indexedDB' in window

/** 每次事务只读写一条记录，等待提交后再报告成功，密钥和密文一起保存或清除。 */
async function access<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('spark.admin.login', 1)
        open.onupgradeneeded = () => open.result.createObjectStore(storeName)
        open.onsuccess = () => resolve(open.result)
        open.onerror = () => reject(open.error)
    })
    try {
        return await new Promise<T>((resolve, reject) => {
            const tx = db.transaction(storeName, mode)
            const request = run(tx.objectStore(storeName))
            tx.oncomplete = () => resolve(request.result)
            tx.onabort = () => reject(tx.error)
        })
    } finally {
        db.close()
    }
}

// 串行处理保存和取消，避免刚登录就退出时读到上次的账号。
let pending: Promise<void> = Promise.resolve()

function enqueue(action: () => Promise<void>) {
    const operation = pending.then(action)
    pending = operation.catch(() => undefined)
    return operation
}

/** 老版本仅保存账号。首次升级后需要重新输入一次密码。 */
export function readLegacyAccount() {
    try {
        return localStorage.getItem(legacyAccount) ?? ''
    } catch {
        return ''
    }
}

function clearLegacyAccount() {
    try {
        localStorage.removeItem(legacyAccount)
    } catch {
        // 禁用 localStorage 不影响 IndexedDB 的读写。
    }
}

/** 仅在管理会话验证通过后调用。密钥不可导出，但同源脚本仍能使用它，限私人设备使用。 */
export function rememberLogin(username: string, password: string) {
    return enqueue(async () => {
        const key = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt'])
        const iv = crypto.getRandomValues(new Uint8Array(12))
        const fields = new TextEncoder().encode(JSON.stringify({username, password}))
        const ciphertext = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, key, fields)
        await access('readwrite', store => store.put({key, iv, ciphertext}, entry))
        clearLegacyAccount()
    })
}

/** 回填两项凭证，不自动发起登录请求。 */
export async function readRememberedLogin(): Promise<LoginFields | null> {
    await pending
    const saved = await access<SavedLogin | undefined>('readonly', store => store.get(entry))
    if (!saved) {
        return null
    }
    const decoded = await crypto.subtle.decrypt({name: 'AES-GCM', iv: saved.iv}, saved.key, saved.ciphertext)
    const fields = JSON.parse(new TextDecoder().decode(decoded))
    if (typeof fields?.username !== 'string' || typeof fields.password !== 'string') {
        throw new Error('登录信息无效')
    }
    return fields
}

/** 删除本站记住的凭证，无需再次提交登录表单。 */
export function forgetLogin() {
    clearLegacyAccount()
    return enqueue(async () => {
        await access('readwrite', store => store.delete(entry))
    })
}
