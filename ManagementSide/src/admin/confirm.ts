import {createApp, h, ref, type Component} from 'vue'
import ConfirmDialog from './ConfirmDialog.vue'

/** 确认框语气，决定图标底色和确认按钮配色。 */
export type ConfirmTone = 'primary' | 'warning' | 'danger'

/** 确认框内可选的输入项，用于要求填写下架原因、发布理由或变更说明。 */
export interface ConfirmInputOptions {
    /** 输入框上方的标签，如「下架原因」 */
    label: string
    /** 占位提示 */
    placeholder?: string
    /** 最大字符数，不传表示不限制 */
    maxLength?: number
    /** 是否必填，默认 true */
    required?: boolean
    /** 输入框下方的补充说明 */
    hint?: string
    /** 打开时预填的内容 */
    initialValue?: string
    /** 文本域行数，默认 3 */
    rows?: number
}

/** 应用内确认框入参：message 必填，其余字段有默认值。 */
export interface ConfirmOptions {
    /** 弹窗标题，如「删除课程」 */
    title?: string
    /** 主要说明，通常是一句确认问句 */
    message: string
    /** 补充说明，说明操作后的影响或是否可恢复 */
    hint?: string
    /** 确认按钮文案，默认「确定」 */
    confirmText?: string
    /** 取消按钮文案，默认「取消」 */
    cancelText?: string
    /** 语气，默认 primary */
    tone?: ConfirmTone
    /** 标题图标，不传时按语气自动选择 */
    icon?: Component
    /** 可选的输入项：填写后才允许确认，确认后通过 confirmWithInput 返回填写内容 */
    input?: ConfirmInputOptions
}

const hostRef = ref<InstanceType<typeof ConfirmDialog> | null>(null)
let hostMounted = false

/** 首次调用时在 body 末尾挂载全局确认框宿主，整个管理台复用同一实例，保证同时只有一个顶层弹窗。 */
function ensureHost(): InstanceType<typeof ConfirmDialog> | null {
    if (!hostMounted) {
        hostMounted = true
        const container = document.createElement('div')
        container.id = 'admin-confirm-host'
        document.body.appendChild(container)
        createApp({
            render: () => h(ConfirmDialog, {ref: hostRef}),
        }).mount(container)
    }
    return hostRef.value
}

/** 弹出应用内确认框，点击确定返回 true；取消、按 Esc 或点击遮罩返回 false。 */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
    const host = ensureHost()
    if (!host) {
        return Promise.resolve(false)
    }
    return host.open(options).then(result => result === true)
}

/** 弹出带输入框的确认框，点击确定返回去除首尾空白的输入内容；取消、按 Esc 或点击遮罩返回 null。 */
export function confirmWithInput(options: ConfirmOptions & { input: ConfirmInputOptions }): Promise<string | null> {
    const host = ensureHost()
    if (!host) {
        return Promise.resolve(null)
    }
    return host.open(options).then(result => (typeof result === 'string' ? result : null))
}
