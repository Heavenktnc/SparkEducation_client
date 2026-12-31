import {ElMessage} from 'element-plus'
import {Check, AlertCircle} from 'lucide-vue-next'

function show(type: 'success' | 'error', message: string) {
    const host = document.getElementById('admin-notifications')
    return ElMessage({
        type,
        message,
        icon: type === 'success' ? Check : AlertCircle,
        customClass: 'glass-message',
        showClose: true,
        duration: type === 'success' ? 2800 : 5000,
        appendTo: host ?? document.body,
        // 工作区内由消息容器自行定位；登录页无容器时挂在 body 上，留出顶部边距避免贴住视口边缘。
        offset: host ? 0 : 56,
    })
}

export const notify = {
    success: (text: string) => show('success', text),
    error: (text: string) => show('error', text),
}
