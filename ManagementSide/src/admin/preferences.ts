import { ref, watch } from 'vue'

const key = 'spark.admin.sidebarExpanded'
export const expanded = ref(localStorage.getItem(key) === 'true')
watch(expanded, value => localStorage.setItem(key, String(value)))

const motionKey = 'spark.admin.dataMotion'
export const dataMotion = ref(localStorage.getItem(motionKey) !== 'false')
watch(dataMotion, value => localStorage.setItem(motionKey, String(value)))
