<script setup lang="ts">
import {connectInbox} from '../../../config/notificationSocket'
import {getToken} from '@/utils/auth'
import {computed, nextTick, onMounted, onUnmounted, reactive, ref, watch} from 'vue'
import {useRouter} from 'vue-router'
import {Bell, LogOut, Search, ArrowUpRight, X, PanelRightOpen, PanelRightClose, Menu} from 'lucide-vue-next'
import Brand from '@/components/Brand.vue'
import {useUserStore} from '@/stores/user'
import {useNotificationStore} from '@/stores/notifications'
import {logoutAdmin} from '@/api/adminAuth'
import {notify} from '@/utils/notify'
import {useSessionRenewal} from '@/composables/useSessionRenewal'
import {dataMotion, expanded, loginMotion} from './preferences'
import {navigation} from './workspace'
import AccountMenu from './AccountMenu.vue'
import NotificationDrawer from './NotificationDrawer.vue'
import PasswordDialog from './PasswordDialog.vue'
import ProfileDialog from './ProfileDialog.vue'

const router = useRouter()
const user = useUserStore()
const notifications = useNotificationStore()
const bellLabel = computed(() => notifications.unread ? `系统通知，${notifications.unread} 条未读` : '系统通知')

// 页面停留编辑且长时间没有业务请求时，也按最近的操作持续为登录会话续期。
useSessionRenewal()

/** 进入管理台和窗口重新聚焦时同步收件箱。 */
function refreshNotifications() {
  void notifications.refresh()
}

let disconnect: (() => void) | undefined
onMounted(() => {
  refreshNotifications()
  disconnect = connectInbox(getToken, () => void notifications.refresh(undefined, true))
  window.addEventListener('focus', refreshNotifications)
})

onUnmounted(() => {
  window.removeEventListener('focus', refreshNotifications)
  disconnect?.()
  notifications.reset()
})
const notificationsOpen = ref(false)
const mobileOpen = ref(false)
const passwordDialog = ref<InstanceType<typeof PasswordDialog>>()
const profileDialog = ref<InstanceType<typeof ProfileDialog>>()
const activeView = ref<{ replay?: () => void }>()

/** 侧边导航收起后图标按钮的悬浮标签，跟随触发元素定位，显示在图标右侧。 */
const navTip = reactive({text: '', x: 0, y: 0, open: false})
let navTipTimer: number | undefined

/** 仅在桌面端且导航处于收起状态时显示标签；展开后按钮已有文字，不再重复提示。 */
function showNavTip(event: Event) {
  if (!window.matchMedia('(min-width: 701px)').matches) return
  const target = event.currentTarget as HTMLElement
  const label = target.dataset.tip
  if (!label) return
  const box = target.getBoundingClientRect()
  window.clearTimeout(navTipTimer)
  navTip.text = label
  navTip.x = box.right + 12
  navTip.y = box.top + box.height / 2
  navTip.open = true
}

function hideNavTip() {
  navTip.open = false
  window.clearTimeout(navTipTimer)
  navTipTimer = window.setTimeout(() => {
    if (!navTip.open) navTip.text = ''
  }, 180)
}

watch(expanded, hideNavTip)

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
  // 已处于课程某个分页时在当前页内搜索，其他页面默认搜索已发布课程。
  const current = router.currentRoute.value
  const path = current.meta.courseScope ? current.path : '/catalog/published'
  router.push({path, query: query.value ? {q: query.value} : {}})
  query.value = ''
}

const loggingOut = ref(false)

/** 主动退出时立即清理会话，仅对本次路由替换应用快照过渡，跳转完成后提示退出成功。 */
async function logout() {
  if (loggingOut.value) {
    return
  }
  loggingOut.value = true
  // 在清空本地登录态前发起请求，确保携带需要撤销的令牌。
  void logoutAdmin().catch(() => undefined)
  user.signOut()
  // 仅在实际进入登录页后提示，避免跳转失败时误报退出成功。
  let navigated = false
  try {
    // 退出过渡遵循登录页开关。浏览器不支持页面快照时，登录页仍可自行播放入场动画。
    if (!loginMotion.value || !document.startViewTransition) {
      await router.replace('/login')
      // 等待布局卸载后再提示，消息才会挂到 body，不会随旧页面容器一起消失。
      await nextTick()
      navigated = true
      return
    }
    document.documentElement.classList.add('admin-logout')
    const transition = document.startViewTransition(async () => {
      await router.replace('/login')
      // 等待 Vue 提交登录页 DOM 后再截取新画面，无需等待背景视频加载。
      await nextTick()
    })
    await transition.finished
    navigated = true
  } finally {
    document.documentElement.classList.remove('admin-logout')
    loggingOut.value = false
    // 提示放在过渡结束后展示，避免被截入退出过渡的新画面。
    if (navigated) {
      notify.success('已退出登录')
    }
  }
}
</script>

<template>
  <div class="admin" :class="{ expanded, 'data-motion': dataMotion }" :inert="loggingOut" @keydown.esc="closeMenu">
    <header class="toolbar">
      <Brand/>
      <form class="quick-search" role="search" @submit.prevent="search">
        <Search :size="16"/>
        <input v-model.trim="query" placeholder="搜索课程名称" aria-label="搜索课程名称"/>
        <button v-if="query" type="button" aria-label="清空" @click="query = ''">
          <X :size="16"/>
        </button>
        <button type="submit" aria-label="查询课程">
          <ArrowUpRight :size="16"/>
        </button>
      </form>
      <div class="tools">
        <AccountMenu :username="user.username" :avatar-index="user.avatarIndex" :avatar-color="user.avatarColor"
                     @edit-profile="profileDialog?.show()"
                     @change-password="passwordDialog?.show()"/>
        <button type="button" class="bell" :class="{ active: notificationsOpen }"
                :aria-label="bellLabel" :title="bellLabel"
                aria-haspopup="dialog" :aria-expanded="notificationsOpen"
                @click="notificationsOpen = true">
          <Bell :size="17"/>
          <span v-if="notifications.unread > 0" class="bell-count" aria-hidden="true">
            {{ notifications.unread > 99 ? '99+' : notifications.unread }}
          </span>
        </button>
        <button type="button" aria-label="退出登录" title="退出登录" @click="logout">
          <LogOut :size="17"/>
        </button>
        <button ref="menuButton" class="mobile-menu" aria-label="打开导航" aria-controls="sidebar"
                :aria-expanded="mobileOpen" @click="mobileOpen = true">
          <Menu :size="19"/>
        </button>
      </div>
    </header>
    <PasswordDialog ref="passwordDialog"/>
    <ProfileDialog ref="profileDialog"/>
    <NotificationDrawer :open="notificationsOpen" @close="notificationsOpen = false"/>
    <button v-if="mobileOpen" class="shade" aria-label="关闭菜单" @click="closeMenu"></button>
    <nav id="sidebar" class="rail" :class="{ open: mobileOpen }" aria-label="后台导航">
      <button class="toggle" :aria-expanded="expanded" :aria-label="expanded ? '收起导航' : '展开导航'"
              :data-tip="expanded ? undefined : '展开导航'" @pointerenter="showNavTip"
              @pointerleave="hideNavTip" @focus="showNavTip" @blur="hideNavTip"
              @click="expanded = !expanded">
        <component :is="expanded ? PanelRightClose : PanelRightOpen" :size="18"/>
        <span v-if="expanded">收起导航</span>
      </button>
      <button class="mobile-menu" aria-label="关闭导航" @click="closeMenu">
        <X :size="18"/>
        关闭导航
      </button>
      <RouterLink v-for="item in navigation" :key="item.path" :to="item.path" :aria-label="item.label"
                  :class="{ current: ($route.meta.section ?? $route.path) === item.path }"
                  :data-tip="expanded ? undefined : item.label" @pointerenter="showNavTip"
                  @pointerleave="hideNavTip" @focus="showNavTip" @blur="hideNavTip"
                  @click="selectPage($event, item.path)">
        <component :is="item.icon" :size="18"/>
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>
    <div class="nav-tip" :class="{ open: navTip.open }" :style="{ left: `${navTip.x}px`, top: `${navTip.y}px` }"
         role="tooltip" aria-hidden="true">{{ navTip.text }}
    </div>
    <main class="console">
      <div id="admin-notifications"></div>
      <RouterView v-slot="{ Component }">
        <Transition name="enter" mode="out-in">
          <component :is="Component" ref="activeView" :key="$route.path"/>
        </Transition>
      </RouterView>
    </main>
    <footer class="admin-foot">火花教育 · SparkEducation</footer>
  </div>
</template>
