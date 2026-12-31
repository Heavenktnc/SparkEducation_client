import {ref, watch} from 'vue'

const key = 'spark.admin.sidebarExpanded'
export const expanded = ref(localStorage.getItem(key) === 'true')
watch(expanded, value => localStorage.setItem(key, String(value)))

const motionKey = 'spark.admin.dataMotion'
export const dataMotion = ref(localStorage.getItem(motionKey) !== 'false')
watch(dataMotion, value => localStorage.setItem(motionKey, String(value)))

/** 登录页和退出过渡共用此开关。仅显式关闭时停用，独立于系统及管理台数据动画偏好。 */
const loginMotionKey = 'spark.admin.loginMotion'
export const loginMotion = ref(localStorage.getItem(loginMotionKey) !== 'false')
watch(loginMotion, value => localStorage.setItem(loginMotionKey, String(value)))
