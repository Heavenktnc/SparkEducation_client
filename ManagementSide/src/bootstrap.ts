import { createApp } from 'vue'
import { createPinia } from 'pinia'
import 'element-plus/theme-chalk/el-button.css'
import 'element-plus/theme-chalk/base.css'
import 'element-plus/theme-chalk/el-message.css'
import '@/styles/main.css'
import '@/styles/messages.css'
import App from './App.vue'
import type { Router } from 'vue-router'
import { permission } from './directives/permission'

export function bootstrap(router: Router) {
  createApp(App).use(createPinia()).use(router).directive('permission', permission).mount('#app')
}
