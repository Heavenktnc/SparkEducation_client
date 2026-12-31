<script setup lang="ts">
import {useRoute} from 'vue-router'
import {ShoppingBag} from 'lucide-vue-next'
import {useUserStore} from '@/stores/user'
import {dataMotion, expanded, loginMotion} from '../preferences'

const route = useRoute()
const user = useUserStore()
</script>

<template>
  <section>
    <div class="overview"><h1>{{ route.meta.title }}</h1></div>
    <div v-if="route.path === '/settings'" class="pane">
      <h2>界面偏好</h2>
      <div class="course-row">
        <div><h3>数据展示动画</h3>
          <p>切换页面时播放卡片、数字和图表动画。此设置独立于系统动画偏好。</p></div>
        <input v-model="dataMotion" type="checkbox" aria-label="数据展示动画"/>
      </div>
      <div class="course-row">
        <div><h3>登录页动画</h3>
          <p>打开、刷新登录页或退出登录时，背景逐渐清晰，登录框从底部向上滑入。默认开启，独立于系统动效设置。</p></div>
        <input v-model="loginMotion" type="checkbox" aria-label="登录页动画"/>
      </div>
      <div class="course-row">
        <div><h3>展开右侧导航</h3>
          <p>在桌面端显示菜单名称，设置保存在当前浏览器。</p></div>
        <input v-model="expanded" type="checkbox" aria-label="展开右侧导航"/>
      </div>
      <div class="course-row">
        <div><h3>当前管理员</h3>
          <p>{{ user.username }}</p></div>
      </div>
    </div>
    <div v-else class="pane empty">
      <ShoppingBag :size="36"/>
      <p>订单列表尚未接入</p>
    </div>
  </section>
</template>

<style scoped>
.admin input[type=checkbox] {
  width: 20px;
  height: 20px;
  accent-color: var(--accent);
  cursor: pointer;
}

.pane.empty {
  padding-block: 12vh;
}
</style>
