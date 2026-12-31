<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {useRoute} from 'vue-router'
import {ArrowRight, Bookmark, ChevronRight, Layers3, Search, Signal} from 'lucide-vue-next'
import PaperPlane from '../PaperPlane.vue'
import {useFavoritesStore} from '../favorites'
import {useCourses} from '@/stores/courses'

const {published} = useCourses()

const route = useRoute()
const store = useFavoritesStore()
const query = ref('')
const home = computed(() => route.name === 'home')
const saved = computed(() => route.name === 'learning')
// 首页、课程中心和我的学习共用此组件，切换页面时清空上一页的搜索条件。
watch(() => route.name, () => {
  query.value = ''
})
const visible = computed(() => home.value ? published.value.slice(0, 3) : published.value.filter(course =>
    (!saved.value || store.favorites.includes(course.id)) &&
    (course.topic + course.title).toLowerCase().includes(query.value.toLowerCase().trim()),
))
</script>

<template>
  <section v-if="home" class="hero">
    <div>
      <span class="eyebrow">SPARK EDUCATION</span>
      <h1>点燃好奇，<em>探索新知</em></h1>
      <p>从编程到设计，找到你感兴趣的第一课。</p>
      <RouterLink class="primary" to="/courses">探索课程
        <ArrowRight :size="18"/>
      </RouterLink>
    </div>
    <PaperPlane/>
  </section>
  <div class="section-heading">
    <h2>{{ home ? '精选课程' : saved ? '我的收藏' : '课程中心' }}</h2>
    <RouterLink v-if="home" to="/courses">查看全部
      <ChevronRight :size="16"/>
    </RouterLink>
    <label v-else class="search">
      <Search :size="18"/>
      <input v-model="query" placeholder="搜索课程或方向" aria-label="搜索课程或方向"/>
    </label>
  </div>
  <div class="cards">
    <article v-for="course in visible" :key="course.id" class="card">
      <div :class="['cover', course.tone]">
        <span>{{ course.topic }}</span>
        <strong>{{ course.mark }}</strong>
        <button :aria-label="'收藏' + course.title" :aria-pressed="store.favorites.includes(course.id)"
                @click="store.toggleFavorite(course.id)">
          <Bookmark :size="18" :fill="store.favorites.includes(course.id) ? 'currentColor' : 'none'"/>
        </button>
      </div>
      <div class="info">
        <h3>{{ course.title }}</h3>
        <p>
          <Signal :size="16"/>
          {{ course.level }}
          <Layers3 :size="15"/>
          {{ course.lessons }} 课时
        </p>
      </div>
    </article>
  </div>
  <div v-if="!visible.length" class="empty">
    <p>{{ query ? '没有匹配的课程' : '你还没有收藏课程' }}</p>
    <button v-if="query" class="primary" @click="query = ''">清空搜索</button>
    <RouterLink v-else class="primary" to="/courses">浏览课程</RouterLink>
  </div>
  <p class="note">收藏仅保存在当前浏览器</p>
</template>
