import { ElMessage } from 'element-plus'
import { Check, AlertCircle } from 'lucide-vue-next'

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
    offset: host ? 0 : 16,
  })
}

export const notify = {
  success: (text: string) => show('success', text),
  error: (text: string) => show('error', text),
}
