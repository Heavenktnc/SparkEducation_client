<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Bell, LogOut, Search, ArrowUpRight, X, PanelRightOpen, PanelRightClose, Menu } from 'lucide-vue-next'
import Brand from '@/components/Brand.vue'
import { useUserStore } from '@/stores/user'
import { useCourses, useCourseSync } from '@/stores/courses'
import { request } from '@/utils/request'
import { dataMotion, expanded } from './preferences'
import { navigation } from './workspace'

const router = useRouter()
const user = useUserStore()
useCourseSync()
const { pending } = useCourses()
const mobileOpen = ref(false)
const activeView = ref<{ replay?: () => void }>()
function selectPage(event: MouseEvent, path: string) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  if (router.currentRoute.value.path === path) activeView.value?.replay?.()
  closeMenu()
}
const menuButton = ref<HTMLButtonElement>()
function closeMenu() {
  if (mobileOpen.value) {
    mobileOpen.value = false
    menuButton.value?.focus()
  }
}
watch(router.currentRoute, closeMenu)
const query = ref('')
function search() {
  router.push({ path: '/catalog', query: query.value ? { q: query.value } : {} })
  query.value = ''
}
async function logout() {
  const revoke = request({ url: '/admin/logout', method: 'POST', data: {} }, true)
  user.signOut()
  await router.replace('/login')
  await revoke.catch(() => undefined)
}
</script>

<template>
  <div class="admin" :class="{ expanded, 'data-motion': dataMotion }" @keydown.esc="closeMenu">
    <header class="toolbar">
      <Brand />
      <form class="quick-search" role="search" @submit.prevent="search">
        <Search :size="16" />
        <input v-model.trim="query" placeholder="搜索已发布课程或方向" aria-label="搜索已发布课程或方向" />
        <button v-if="query" type="button" aria-label="清空" @click="query = ''"><X :size="16" /></button>
        <button type="submit" aria-label="查询课程"><ArrowUpRight :size="16" /></button>
      </form>
      <div class="tools">
        <span>{{ user.username }}</span>
        <RouterLink to="/courses" :title="'待审核课程 ' + pending.length" aria-label="审核通知">
          <Bell :size="17" /><i v-if="pending.length" />
        </RouterLink>
        <button aria-label="退出登录" title="退出登录" @click="logout"><LogOut :size="17" /></button>
        <button ref="menuButton" class="mobile-menu" aria-label="打开导航" aria-controls="sidebar"
          :aria-expanded="mobileOpen" @click="mobileOpen = true"><Menu :size="19" /></button>
      </div>
    </header>
    <button v-if="mobileOpen" class="shade" aria-label="关闭菜单" @click="closeMenu"></button>
    <nav id="sidebar" class="rail" :class="{ open: mobileOpen }" aria-label="后台导航">
      <button class="toggle" :aria-expanded="expanded" :aria-label="expanded ? '收起导航' : '展开导航'"
        :title="expanded ? '收起导航' : '展开导航'" @click="expanded = !expanded">
        <component :is="expanded ? PanelRightClose : PanelRightOpen" :size="18" />
        <span v-if="expanded">收起导航</span>
      </button>
      <button class="mobile-menu" aria-label="关闭导航" @click="closeMenu"><X :size="18" />关闭导航</button>
      <RouterLink v-for="item in navigation" :key="item.path" :to="item.path" :aria-label="item.label"
        :class="{ current: ($route.meta.section ?? $route.path) === item.path }"
        :title="expanded ? undefined : item.label" @click="selectPage($event, item.path)">
        <component :is="item.icon" :size="18" /><span>{{ item.label }}</span>
      </RouterLink>
    </nav>
    <main class="console">
      <div id="admin-notifications"></div>
      <RouterView v-slot="{ Component }">
        <Transition name="enter" mode="out-in"><component :is="Component" ref="activeView" :key="$route.path" /></Transition>
      </RouterView>
    </main>
  </div>
</template>
