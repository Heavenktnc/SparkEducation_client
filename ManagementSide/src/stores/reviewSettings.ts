import {ref} from 'vue'
import {defineStore} from 'pinia'
import {getReviewSettings, type ReviewSettings} from '@/api/adminReviews'

/**
 * 审核设置缓存：课程列表与编辑页需要判断当前是否允许免审发布，设置页保存后同步刷新，
 * 避免每个页面重复请求设置接口。
 */
export const useReviewSettingsStore = defineStore('reviewSettings', () => {
    const settings = ref<ReviewSettings | null>(null)
    const loading = ref(false)
    const loaded = ref(false)

    /** 拉取最新审核设置；force 为 false 且已加载过时直接复用缓存。 */
    async function load(force = false) {
        if (loading.value) {
            return
        }
        if (!force && loaded.value) {
            return
        }
        loading.value = true
        try {
            settings.value = await getReviewSettings()
            loaded.value = true
        } catch {
            // 设置读取失败时保留上次结果，页面按未允许免审发布降级显示，不阻塞课程列表。
        } finally {
            loading.value = false
        }
    }

    /** 用新的设置覆盖缓存，供设置页保存成功后同步。 */
    function apply(next: ReviewSettings) {
        settings.value = next
        loaded.value = true
    }

    return {settings, loading, loaded, load, apply}
})
