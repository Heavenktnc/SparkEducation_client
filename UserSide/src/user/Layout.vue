<script setup lang="ts">
import {watch} from 'vue'
import {useRoute} from 'vue-router'
import {connectInbox} from '../../../config/notificationSocket'
import {getToken} from '@/utils/auth'
import {useUserStore} from '@/stores/user'
import {getInbox} from '@/api/notifications'
import {Presentation} from 'lucide-vue-next'
import Brand from '@/components/Brand.vue'

const route = useRoute()
const user = useUserStore()

watch(() => user.authenticated && route.name !== 'login', (enabled, _, cleanup) => {
  if (!enabled) {
    return
  }
  let version = 0
  const disconnect = connectInbox(getToken, async () => {
    const request = ++version
    if (route.name === 'notifications') {
      user.inboxRevision++
      return
    }
    try {
      const {unread} = await getInbox(1, true)
      if (version === request && route.name !== 'notifications') {
        user.unread = unread
      }
    } catch {
      // 保留上次计数，进入收件箱时重新查询。
    }
  })
  cleanup(() => {
    version++
    disconnect()
  })
}, {immediate: true})
</script>

<template>
  <header class="top">
    <div class="container top-inner">
      <Brand/>
      <nav>
        <RouterLink to="/">首页</RouterLink>
        <RouterLink to="/courses">课程中心</RouterLink>
        <RouterLink to="/learning">我的学习</RouterLink>
        <RouterLink to="/notifications">通知{{ user.unread ? ' (' + user.unread + ')' : '' }}</RouterLink>
      </nav>
      <RouterLink to="/teaching" class="console">
        <Presentation :size="17"/>
        教师工作台
      </RouterLink>
    </div>
  </header>
  <main class="container portal">
    <RouterView/>
  </main>
  <footer class="container">火花教育 · SparkEducation</footer>
</template>
