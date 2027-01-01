<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref, watch} from 'vue'
import {useRoute} from 'vue-router'
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock3,
  ClipboardCheck,
  Search,
  Sparkles
} from 'lucide-vue-next'
import {listAdminCourses, type AdminCourseListItem} from '@/api/adminCourses'
import {levelLabel} from '../course/courseMeta'
import Portrait from '../Portrait.vue'
import {lessons} from '../workspace'
import DuskLandscape from './DuskLandscape.vue'

const route = useRoute()

const status = ref('全部')
const query = ref(String(route.query.q ?? ''))
const selected = ref(lessons[0])
const inspector = ref<HTMLElement>()

/** 课程统计和已发布课程目录来自课程管理接口，接口失败时回退为 0 与空列表，不影响课表示例展示。 */
const publishedTotal = ref(0)
const pendingTotal = ref(0)
const submittedTotal = ref(0)
const publishedList = ref<AdminCourseListItem[]>([])

async function loadCourses() {
  try {
    const [published, pending, all] = await Promise.all([
      listAdminCourses({status: 'PUBLISHED', size: 100}),
      listAdminCourses({status: 'PENDING', size: 1}),
      listAdminCourses({size: 1}),
    ])
    publishedTotal.value = published.total
    pendingTotal.value = pending.total
    submittedTotal.value = all.total
    publishedList.value = published.records
  } catch {
    publishedTotal.value = 0
    pendingTotal.value = 0
    submittedTotal.value = 0
    publishedList.value = []
  }
}

onMounted(() => {
  void loadCourses()
})

function selectLesson(item: typeof lessons[number]) {
  selected.value = item
  if (window.matchMedia('(max-width: 1030px)').matches) {
    inspector.value?.scrollIntoView({block: 'nearest'})
  }
}

const now = ref(new Date())
const timer = window.setInterval(() => {
  now.value = new Date()
}, 60000)
onUnmounted(() => clearInterval(timer))
watch(() => route.fullPath, () => {
  status.value = '全部'
  query.value = String(route.query.q ?? '')
})
const sessions = computed(() => lessons.map(item => {
  const [hour, minute] = item.time.split(':').map(Number)
  const elapsed = (now.value.getHours() - hour) * 60 + now.value.getMinutes() - minute
  return {...item, state: elapsed < 0 ? '未开始' : elapsed < 60 ? '进行中' : '已结束'}
}).filter(item => status.value === '全部' || item.state === status.value))
const catalog = computed(() => {
  const term = query.value.trim().toLowerCase()
  return publishedList.value.filter(course =>
      (course.title + (course.categoryName ?? '')).toLowerCase().includes(term))
})
</script>

<template>
  <div class="workspace">
    <div class="overview">
      <h1>{{ route.meta.title }}</h1>
      <RouterLink v-if="route.path === '/schedule'" class="review-link" to="/teachers">教师管理
        <ArrowUpRight :size="15"/>
      </RouterLink>
      <RouterLink v-else class="review-link" to="/catalog/pending">课程审核
        <ArrowUpRight :size="15"/>
      </RouterLink>
      <div class="stats">
        <RouterLink to="/catalog/published"><strong>{{ publishedTotal }}</strong>已发布</RouterLink>
        <RouterLink to="/catalog/published"><strong>{{ submittedTotal }}</strong>已提交</RouterLink>
        <RouterLink to="/catalog/pending"><strong>{{ pendingTotal }}</strong>待审核</RouterLink>
      </div>
    </div>

    <div class="workspace-body">
      <div class="boards">
        <section v-if="route.path === '/schedule'">
          <div class="section-head">
            <h2>今日课表</h2><small>示例</small>
            <div class="filters">
              <button v-for="name in ['全部', '进行中', '未开始', '已结束']" :key="name"
                      :aria-pressed="status === name" @click="status = name">{{ name }}
              </button>
            </div>
          </div>
          <div class="sessions">
            <button v-for="item in sessions" :key="item.course" class="lesson"
                    :class="{ chosen: selected.index === item.index }" @click="selectLesson(item)"
                    :aria-pressed="selected.index === item.index">
              <span><Portrait :index="item.index" :color="item.color"/>{{ item.teacher }}<ArrowUpRight
                  :size="16"/></span>
              <b>{{ item.course }}</b>
              <span><Clock3 :size="14"/>{{ item.time }} · 60 分钟</span>
              <span><i></i>{{ item.state }}<span>{{ item.room }} 教室</span></span>
            </button>
          </div>
          <p class="empty" v-if="!sessions.length">当前没有{{ status }}的课程</p>
        </section>

        <section v-if="route.path === '/catalog'">
          <div class="section-head">
            <h2>已发布课程</h2>
            <label class="search">
              <Search :size="16"/>
              <input v-model="query" placeholder="搜索课程或方向" aria-label="搜索课程或方向"/></label>
          </div>
          <article v-for="item in catalog" :key="item.courseId" class="course-row">
            <BookOpen :size="20"/>
            <div><h3>{{ item.title }}</h3>
              <p>{{ item.categoryName || '未分类' }} · {{ levelLabel(item.level) }} · {{ item.lessonCount }} 课时</p>
            </div>
          </article>
          <p v-if="!catalog.length" class="empty">没有匹配的课程</p>
        </section>
      </div>

      <aside ref="inspector" class="inspector" aria-live="polite">
        <div class="cover">
          <DuskLandscape/>
          <span>示例课堂</span>
          <h2>{{ selected.course }}</h2>
        </div>
        <div class="notes">
          <h2>
            <Sparkles :size="19"/>
            课堂信息
          </h2>
          <div class="teacher">
            <Portrait :index="selected.index" :color="selected.color"/>
            <div><strong>{{ selected.teacher }}</strong><small>{{ selected.topic }}</small></div>
          </div>
          <p>
            <CalendarDays :size="16"/>
            今天 {{ selected.time }} · 60 分钟
          </p>
          <p>
            <BookOpen :size="16"/>
            {{ selected.room }} 教室
          </p>
          <RouterLink to="/catalog/pending">
            <ClipboardCheck :size="18"/>
            课程审核 <b>{{ pendingTotal }}</b>
            <ChevronRight :size="15"/>
          </RouterLink>
          <RouterLink to="/catalog/published">
            <BookOpen :size="18"/>
            课程目录 <b>{{ publishedTotal }}</b>
            <ChevronRight :size="15"/>
          </RouterLink>
        </div>
      </aside>
    </div>
  </div>
</template>
