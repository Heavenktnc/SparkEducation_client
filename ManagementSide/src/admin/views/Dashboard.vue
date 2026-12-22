<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowUpRight, BookOpen, CalendarDays, ChevronRight, Clock3, ClipboardCheck, Search, Sparkles } from 'lucide-vue-next'
import { useCourses } from '@/stores/courses'
import Portrait from '../Portrait.vue'
import { lessons } from '../workspace'
import DuskLandscape from './DuskLandscape.vue'

const { published, pending, submissions } = useCourses()
const route = useRoute()
const home = computed(() => route.path === '/')
const topic = ref('全部')
const status = ref('全部')
const query = ref('')
const selected = ref(lessons[0])
const inspector = ref<HTMLElement>()
function selectLesson(item: typeof lessons[number]) {
  selected.value = item
  if (window.matchMedia('(max-width: 1030px)').matches) {
    inspector.value?.scrollIntoView({ block: 'nearest' })
  }
}

const now = ref(new Date())
const timer = window.setInterval(() => { now.value = new Date() }, 60000)
onUnmounted(() => clearInterval(timer))
watch(() => route.path, () => {
  topic.value = status.value = '全部'
  query.value = ''
})
const topics = ['全部', ...new Set(lessons.map(item => item.topic))]
const teachers = computed(() => lessons.filter(item => topic.value === '全部' || item.topic === topic.value))
const sessions = computed(() => lessons.map(item => {
  const [hour, minute] = item.time.split(':').map(Number)
  const elapsed = (now.value.getHours() - hour) * 60 + now.value.getMinutes() - minute
  return { ...item, state: elapsed < 0 ? '未开始' : elapsed < 60 ? '进行中' : '已结束' }
}).filter(item => status.value === '全部' || item.state === status.value))
const catalog = computed(() => published.value.filter(course =>
  (course.title + course.topic).toLowerCase().includes(query.value.trim().toLowerCase()),
))
</script>

<template>
  <div class="workspace">
    <div class="overview">
      <h1>{{ route.meta.title }}</h1>
      <RouterLink class="review-link" to="/courses">课程审核 <ArrowUpRight :size="15" /></RouterLink>
      <div class="stats">
        <RouterLink to="/catalog"><strong>{{ published.length }}</strong>已发布</RouterLink>
        <RouterLink to="/courses"><strong>{{ submissions.length }}</strong>已提交</RouterLink>
        <RouterLink to="/courses"><strong>{{ pending.length }}</strong>待审核</RouterLink>
      </div>
    </div>

    <div class="workspace-body">
      <div class="boards">
        <section v-if="home || route.path === '/teachers'">
          <div class="section-head">
            <h2>教师名录</h2><small>示例</small>
            <div class="filters">
              <button v-for="name in topics" :key="name" :aria-pressed="topic === name" @click="topic = name">{{ name }}</button>
            </div>
          </div>
          <div class="teachers">
            <button v-for="item in teachers" :key="item.teacher" :class="{ chosen: selected.index === item.index }"
              @click="selectLesson(item)" :aria-pressed="selected.index === item.index" :aria-label="'查看' + item.teacher + '的课程'">
              <Portrait :index="item.index" :color="item.color" />
              <b>{{ item.teacher }}</b>
              <small>{{ item.topic }}</small>
              <ArrowUpRight :size="15" />
            </button>
          </div>
        </section>

        <section v-if="home || route.path === '/schedule'">
          <div class="section-head">
            <h2>今日课表</h2><small>示例</small>
            <div class="filters">
              <button v-for="name in ['全部', '进行中', '未开始', '已结束']" :key="name"
                :aria-pressed="status === name" @click="status = name">{{ name }}</button>
            </div>
          </div>
          <div class="sessions">
            <button v-for="item in sessions" :key="item.course" class="lesson"
              :class="{ chosen: selected.index === item.index }" @click="selectLesson(item)" :aria-pressed="selected.index === item.index">
              <span><Portrait :index="item.index" :color="item.color" />{{ item.teacher }}<ArrowUpRight :size="16" /></span>
              <b>{{ item.course }}</b>
              <span><Clock3 :size="14" />{{ item.time }} · 60 分钟</span>
              <span><i></i>{{ item.state }}<span>{{ item.room }} 教室</span></span>
            </button>
          </div>
          <p class="empty" v-if="!sessions.length">当前没有{{ status }}的课程</p>
        </section>

        <section v-if="route.path === '/catalog'">
          <div class="section-head">
            <h2>已发布课程</h2>
            <label class="search"><Search :size="16" /><input v-model="query" placeholder="搜索课程或方向" aria-label="搜索课程或方向" /></label>
          </div>
          <article v-for="item in catalog" :key="item.id" class="course-row">
            <BookOpen :size="20" /><div><h3>{{ item.title }}</h3><p>{{ item.topic }} · {{ item.level }} · {{ item.lessons }} 课时</p></div>
          </article>
          <p v-if="!catalog.length" class="empty">没有匹配的课程</p>
        </section>
      </div>

      <aside ref="inspector" class="inspector" aria-live="polite">
        <div class="cover">
          <DuskLandscape />
          <span>示例课堂</span>
          <h2>{{ selected.course }}</h2>
        </div>
        <div class="notes">
          <h2><Sparkles :size="19" />课堂信息</h2>
          <div class="teacher">
            <Portrait :index="selected.index" :color="selected.color" />
            <div><strong>{{ selected.teacher }}</strong><small>{{ selected.topic }}</small></div>
          </div>
          <p><CalendarDays :size="16" />今天 {{ selected.time }} · 60 分钟</p>
          <p><BookOpen :size="16" />{{ selected.room }} 教室</p>
          <RouterLink to="/courses"><ClipboardCheck :size="18" />课程审核 <b>{{ pending.length }}</b><ChevronRight :size="15" /></RouterLink>
          <RouterLink to="/catalog"><BookOpen :size="18" />课程目录 <b>{{ published.length }}</b><ChevronRight :size="15" /></RouterLink>
        </div>
      </aside>
    </div>
  </div>
</template>
