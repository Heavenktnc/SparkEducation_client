import {watchEffect, type ObjectDirective} from 'vue'
import {usePermissionStore} from '@/stores/permission'

// 每个元素只保留一个权限监听器，权限点变化或元素卸载时停止原有监听。
const cleanup = new WeakMap<HTMLElement, () => void>()

function bind(el: HTMLElement, code: string) {
    cleanup.get(el)?.()
    const store = usePermissionStore()
    cleanup.set(el, watchEffect(() => {
        el.hidden = !store.allows(code)
    }))
}

/** 控制页面元素的可见性。对应接口仍需在服务端检查操作权限。 */
export const permission: ObjectDirective<HTMLElement, string> = {
    mounted: (el, binding) => bind(el, binding.value),
    updated(el, {value, oldValue}) {
        if (value !== oldValue) bind(el, value)
    },
    unmounted: el => cleanup.get(el)?.(),
}
