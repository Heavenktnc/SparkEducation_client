<script setup lang="ts">
import {Presentation} from 'lucide-vue-next'
import Brand from '@/components/Brand.vue'
</script>

<template>
  <header class="top">
    <div class="container top-inner">
      <Brand/>
      <nav>
        <RouterLink to="/">首页</RouterLink>
        <RouterLink to="/courses">课程中心</RouterLink>
        <RouterLink to="/learning">我的学习</RouterLink>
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
