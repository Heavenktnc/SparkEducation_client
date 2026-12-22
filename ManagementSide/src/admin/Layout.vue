<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ArrowRight, CalendarDays, LogOut } from 'lucide-vue-next'
import Brand from '@/components/Brand.vue'
import { useUserStore } from '@/stores/user'
import { request } from '@/utils/request'
import { lessons, navigation } from './workspace'
import Portrait from './Portrait.vue'

const router = useRouter()
const user = useUserStore()
const date = new Date().toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })

async function logout() {
  const revoke = request({ url: '/admin/logout', method: 'POST', data: {} }, true)
  user.signOut()
  await router.replace('/login')
  await revoke.catch(() => undefined)
}
</script>

<template>
  <div class="admin">
    <div class="console">
      <header class="toolbar">
        <Brand />
        <RouterLink class="timeline" to="/schedule" aria-label="查看今日示例课表">
          <b>今日课表</b>
          <span class="day"><CalendarDays :size="14" />{{ date }}</span>
          <span class="track">
            <span v-for="lesson in lessons" :key="lesson.index" :title="lesson.course">
              <Portrait :index="lesson.index" :color="lesson.color" />{{ lesson.time }}
            </span>
          </span>
          <ArrowRight :size="17"/>
        </RouterLink>
        <strong class="identity">{{ user.username }}</strong>
        <button class="round" @click="logout" title="退出登录" aria-label="退出登录"><LogOut :size="18" /></button>
      </header>
      <nav aria-label="后台导航">
        <RouterLink v-for="item in navigation" :key="item.path" :to="item.path"
          :aria-label="item.label" :title="item.label">
          <component :is="item.icon" :size="19" /><span>{{ item.label }}</span>
        </RouterLink>
      </nav>
      <main><RouterView /></main>
    </div>
  </div>
</template>
