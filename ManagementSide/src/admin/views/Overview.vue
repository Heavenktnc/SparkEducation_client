<script setup lang="ts">
import {computed, onMounted, ref} from 'vue'
import {useRoute} from 'vue-router'
import {ArrowUpRight, CalendarDays, ClipboardCheck, BookOpen, Users, GraduationCap, Layers3} from 'lucide-vue-next'
import {listAdminCourses, type AdminCourseListItem} from '@/api/adminCourses'
import {useUserStore} from '@/stores/user'
import {listAdminUsers, type AdminUser} from '@/api/adminUsers'
import {lessons} from '../workspace'
import CountUp from '../CountUp.vue'

const user = useUserStore()
const route = useRoute()
const report = computed(() => route.path === '/reports')
const users = ref<AdminUser[]>([])

/** 课程统计：已发布列表、各状态数量和课程总数来自管理台课程接口，失败时回退为 0 和空列表。 */
const publishedCourses = ref<AdminCourseListItem[]>([])
const publishedTotal = ref(0)
const pendingCount = ref(0)
const rejectedCount = ref(0)
const totalCourses = ref(0)

async function loadCourses() {
  try {
    const [published, pending, rejected, all] = await Promise.all([
      listAdminCourses({status: 'PUBLISHED', size: 100}),
      listAdminCourses({status: 'PENDING', size: 1}),
      listAdminCourses({status: 'REJECTED', size: 1}),
      listAdminCourses({size: 1}),
    ])
    publishedCourses.value = published.records
    publishedTotal.value = published.total
    pendingCount.value = pending.total
    rejectedCount.value = rejected.total
    totalCourses.value = all.total
  } catch {
    publishedCourses.value = []
    publishedTotal.value = 0
    pendingCount.value = 0
    rejectedCount.value = 0
    totalCourses.value = 0
  }
}

/** 读取账号与课程数据，首页的账号统计、课程看板和增长曲线都基于这两份列表。 */
onMounted(async () => {
  void loadCourses()
  try {
    users.value = await listAdminUsers()
  } catch {
    users.value = []
  }
})

/** 把日期格式化成 yyyy-MM-dd，与接口返回的创建日期格式一致，便于按日期比较。 */
function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
      .map(value => String(value).padStart(2, '0')).join('-')
}

/** 已启用的教师账号数，用于首页教师统计的辅助说明。 */
const enabledTeachers = computed(() => users.value.filter(item => item.role === 'TEACHER' && item.enabled).length)
const teacherCount = computed(() => users.value.filter(item => item.role === 'TEACHER').length)
const today = new Date()
const hour = today.getHours()
const hello = hour < 6 ? '夜深了' : hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好'
const date = today.toLocaleDateString('zh-CN', {month: 'long', day: 'numeric', weekday: 'long'})
const totalLessons = computed(() => publishedCourses.value.reduce((sum, course) => sum + course.lessonCount, 0))
const reviewed = computed(() => Math.max(0, totalCourses.value - pendingCount.value))
const progress = computed(() => totalCourses.value ? Math.round(100 * reviewed.value / totalCourses.value) : 0)
/** 按已发布课程的总课时计算单个方向或课程的占比，总课时为 0 时返回 0。 */
const share = (count: number) => totalLessons.value ? count / totalLessons.value * 100 : 0
const playback = ref(0)
defineExpose({
  replay: () => {
    playback.value++
  }
})
const topics = computed(() => {
  const grouped = new Map<string, number>()
  for (const item of publishedCourses.value) {
    const name = item.categoryName || '未分类'
    grouped.set(name, (grouped.get(name) ?? 0) + item.lessonCount)
  }
  return Array.from(grouped, ([name, count]) => ({name, count})).sort((a, b) => b.count - a.count)
})
const intro = computed(() => publishedCourses.value.filter(item => item.level === 'BEGINNER').length)
/** 账号启用情况按学生、教师两个角色统计，角色编码与后端 USER_ROLE 一致。 */
const accountRoles = [
  {label: '学生', code: 'STUDENT'},
  {label: '教师', code: 'TEACHER'},
] as const
const accounts = computed(() => accountRoles.map(({label, code}) => {
  const members = users.value.filter(item => item.role === code)
  return {role: label, total: members.length, enabled: members.filter(item => item.enabled).length}
}))
const weekStart = new Date(today)
weekStart.setDate(today.getDate() - 6)
const newUsers = computed(() => users.value.filter(item =>
    item.created >= localDate(weekStart) && item.created <= localDate(today)).length)
const cards = computed(() => [
  {
    title: '平台用户',
    value: users.value.length,
    detail: '近 7 天新增 ' + newUsers.value + ' 人',
    icon: Users,
    path: '/users'
  },
  {
    title: '入驻教师',
    value: teacherCount.value,
    detail: '已启用 ' + enabledTeachers.value + ' 人',
    icon: GraduationCap,
    path: '/teachers'
  },
  {
    title: '已发布课程',
    value: publishedTotal.value,
    detail: '共 ' + totalLessons.value + ' 课时',
    icon: BookOpen,
    path: '/catalog/published'
  },
  {
    title: '待审核课程',
    value: pendingCount.value,
    detail: '已处理 ' + reviewed.value + ' 门',
    icon: ClipboardCheck,
    path: '/catalog/pending'
  },
])
const reviews = computed(() => [
  {name: '已发布', count: publishedTotal.value, color: '#138473'},
  {name: '待审核', count: pendingCount.value, color: 'var(--amber)'},
  {name: '已退回', count: rejectedCount.value, color: 'var(--flame)'},
])
const growth = computed(() => Array.from({length: 14}, (_, i) => {
  const day = new Date(today)
  day.setDate(day.getDate() - 13 + i)
  const date = localDate(day)
  const count = users.value.filter(u => u.created <= date).length
  return {date: date.slice(5).replace('-', '/'), count, x: i * 20, y: 96 - count / Math.max(users.value.length, 1) * 88}
}))
const points = computed(() => growth.value.map(p => p.x + ',' + p.y).join(' '))
const palette = ['var(--chart)', '#282321', '#e19438', '#ae5341', '#ffbc85']
const ring = computed(() => {
  if (!totalLessons.value) {
    return 'conic-gradient(#efe7df 0 100%)'
  }
  let offset = 0
  const segments = topics.value.map((topic, index) => {
    const from = offset
    offset += share(topic.count)
    return `${palette[index % palette.length]} ${from}% ${offset}%`
  })
  return `conic-gradient(${segments.join(',')})`
})
const period = ref(0)
// 学习记录接口接入前使用两周样例，每项为 [已完成, 学习中] 人次。
const series = [
  [[52, 38], [63, 50], [48, 22], [56, 36], [49, 26], [76, 39], [39, 17]],
  [[36, 31], [53, 36], [68, 40], [36, 16], [69, 28], [59, 22], [48, 31]],
]
const bars = computed(() => series[period.value].map(([done, active], index) => {
  const day = new Date(today)
  day.setDate(day.getDate() - 6 + index - period.value * 7)
  return {date: (day.getMonth() + 1) + '/' + day.getDate(), done, active}
}))
const learning = computed(() => {
  const done = bars.value.reduce((sum, day) => sum + day.done, 0)
  const active = bars.value.reduce((sum, day) => sum + day.active, 0)
  const total = done + active
  return {done, active, total, rate: total ? Math.round(done / total * 100) : 0}
})
</script>

<template>
  <div>
    <div class="overview">
      <div>
        <h1>{{ report ? route.meta.title : hello + '，' + (user.username || '管理员') }}</h1>
        <p>{{ date }} · {{ report ? '课程结构与学习趋势' : pendingCount ? '有 ' + pendingCount + ' 门课程待审核' :
          '平台运营概览' }}</p>
      </div>
      <RouterLink class="review-link" to="/catalog/pending">
        <ClipboardCheck :size="16"/>
        课程审核
        <ArrowUpRight :size="15"/>
      </RouterLink>
    </div>
    <div class="bento" :class="{ dashboard: !report }" :key="playback">
      <div v-if="!report" class="kpis">
        <RouterLink v-for="card in cards" :key="card.path" :to="card.path" class="pane">
          <span>{{ card.title }}</span>
          <component :is="card.icon" :size="22"/>
          <strong>
            <CountUp :value="card.value"/>
          </strong><small>{{ card.detail }}</small>
        </RouterLink>
      </div>
      <section v-if="report" class="pane summary">
        <div class="section-head"><h2>已发布课程</h2>
          <BookOpen :size="18"/>
        </div>
        <strong class="total">
          <CountUp :value="publishedTotal"/>
          <small>门</small></strong>
        <div class="actions">
          <RouterLink to="/catalog/published">课程目录
            <ArrowUpRight :size="15"/>
          </RouterLink>
          <RouterLink to="/reports">数据分析
            <ArrowUpRight :size="15"/>
          </RouterLink>
        </div>
        <div class="breakdown">
          <div><small>累计课时</small><b>
            <CountUp :value="totalLessons" :delay="340"/>
          </b></div>
          <div><small>课程方向</small><b>
            <CountUp :value="topics.length" :delay="340"/>
          </b></div>
          <div><small>入门课程</small><b>
            <CountUp :value="intro" :delay="340"/>
          </b></div>
        </div>
      </section>

      <section v-if="report" class="pane metrics" aria-label="教务概况">
        <RouterLink to="/catalog/pending"><span>待审核 <ClipboardCheck/></span><strong>
          <CountUp :value="pendingCount" :delay="300"/>
        </strong><small>课程申请</small></RouterLink>
        <RouterLink to="/catalog/published"><span>已处理 <Layers3/></span><strong>
          <CountUp :value="reviewed" :delay="350"/>
        </strong><small>共 {{ totalCourses }} 门</small></RouterLink>
        <RouterLink to="/teachers"><span>教师总数 <Users/></span><strong>
          <CountUp :value="teacherCount" :delay="400"/>
        </strong><small>已启用 {{ enabledTeachers }} 人</small></RouterLink>
        <RouterLink to="/schedule"><span>今日排课 <CalendarDays/></span><strong>
          <CountUp :value="lessons.length" :delay="450"/>
        </strong><small>示例课表</small></RouterLink>
      </section>

      <section class="pane trend">
        <div class="section-head">
          <h2>学习趋势 <small>示例</small></h2>
          <select v-if="report" v-model="period" aria-label="趋势时间范围">
            <option :value="0">近 7 天</option>
            <option :value="1">前 7 天</option>
          </select>
          <div v-else class="period-switch" role="group" aria-label="趋势时间范围">
            <button v-for="(label, i) in ['近 7 天', '前 7 天']" :key="label"
                    :aria-pressed="period === i" @click="period = i">{{ label }}
            </button>
          </div>
        </div>
        <div class="plot">
          <div class="key">人次 <span>已完成</span><span>学习中</span></div>
          <div class="columns">
            <div v-if="!report" class="scale" aria-hidden="true">
              <span v-for="tick in [120, 90, 60, 30, 0]" :key="tick">{{ tick }}</span>
            </div>
            <div v-for="(bar, index) in bars" :key="bar.date" tabindex="0" class="column"
                 :aria-label="bar.date + ' 已完成 ' + bar.done + ' 学习中 ' + bar.active">
              <div class="stack" :style="{ '--column': index }">
                <i :style="{ height: bar.active / 1.2 + '%' }"></i>
                <i :style="{ height: bar.done / 1.2 + '%' }"></i>
              </div>
              <small>{{ bar.date }}</small>
              <span class="tip">已完成 {{ bar.done }} · 学习中 {{ bar.active }}</span>
            </div>
          </div>
        </div>
      </section>

      <section v-if="report" class="pane">
        <h2>课时占比</h2>
        <div class="ring" :style="{ '--segments': ring }" aria-hidden="true">
          <div><strong>
            <CountUp :value="totalLessons" :delay="510"/>
          </strong><small>总课时</small></div>
        </div>
      </section>
      <template v-else>
        <section class="pane completion">
          <div class="section-head">
            <h2>学习完成率 <small>示例</small></h2>
            <small>{{ period ? '前 7 天' : '近 7 天' }} · 人次</small>
          </div>
          <div v-if="learning.total" class="share-body">
            <div class="ring"
                 :style="{ '--segments': 'conic-gradient(var(--done) ' + learning.rate + '%, var(--active) 0)' }">
              <div><strong>
                <CountUp :value="learning.rate"/>
                %</strong><small>已完成</small></div>
            </div>
            <div class="share-list">
              <div>学习人次<b>{{ learning.total }}</b></div>
              <div><i style="background:var(--done)"/>已完成<b>{{ learning.done }}</b></div>
              <div><i style="background:var(--active)"/>学习中<b>{{ learning.active }}</b></div>
            </div>
          </div>
          <p v-else class="empty">暂无学习记录</p>
        </section>
        <section class="pane growth">
          <div class="section-head"><h2>累计用户</h2><small>近 14 天 · 人</small></div>
          <svg viewBox="0 0 260 100" preserveAspectRatio="none" role="img"
               :aria-label="growth.map(p => p.date + ' ' + p.count + '人').join('，')">
            <defs>
              <linearGradient id="growth-fill" x2="0" y2="1">
                <stop stop-color="var(--spark)" stop-opacity=".32"/>
                <stop offset="1" stop-color="var(--spark)" stop-opacity=".02"/>
              </linearGradient>
            </defs>
            <path d="M0 10H260M0 52H260M0 96H260" stroke="#39332624" stroke-dasharray="3 4"/>
            <polygon :points="'0,100 ' + points + ' 260,100'" fill="url(#growth-fill)"/>
            <polyline :points="points" fill="none" stroke="var(--chart)" stroke-width="2.5"
                      vector-effect="non-scaling-stroke"/>
            <circle v-for="p in growth" :key="p.date" :cx="p.x" :cy="p.y" r="3" fill="#fff" stroke="var(--chart)"
                    stroke-width="1.5">
              <title>{{ p.date }} · {{ p.count }} 人</title>
            </circle>
          </svg>
          <div class="section-head"><small v-for="i in [0, 6, 13]" :key="i">{{ growth[i].date }} · {{ growth[i].count }}
            人</small></div>
        </section>
        <section class="pane accounts">
          <div class="section-head"><h2>账号启用情况</h2><small>启用 / 总数</small></div>
          <RouterLink v-for="account in accounts" :key="account.role" class="account-row"
                      :to="account.role === '教师' ? '/teachers' : '/users'">
            <span>{{ account.role }}</span>
            <div class="meter"><i
                :style="{ width: (account.total ? 100 * account.enabled / account.total : 0) + '%' }"/></div>
            <b>{{ account.enabled }} / {{ account.total }}</b>
          </RouterLink>
        </section>
        <section class="pane decisions">
          <div class="section-head"><h2>课程审核状态</h2><small>共 {{ totalCourses }} 门</small></div>
          <template v-if="totalCourses"><strong>{{ progress }}%</strong> <small>处理率</small></template>
          <div v-else class="no-submissions">
            <ClipboardCheck :size="20"/>
            暂无课程提交
          </div>
          <div class="review-strip">
            <i v-for="item in reviews" :key="item.name" :style="{ flex: item.count, background: item.color }"/>
          </div>
          <div class="section-head">
            <span v-for="item in reviews" :key="item.name"><i :style="{ background: item.color }"/>{{ item.name }} {{ item.count }}</span>
          </div>
        </section>
      </template>

      <section v-if="report" class="pane wide distribution">
        <h2>课时分布</h2>
        <div class="section-head" :style="{ '--row': index }" v-for="(topic, index) in topics" :key="topic.name">
          <span>{{ topic.name }}</span>
          <div class="meter"><i
              :style="{width: share(topic.count)+'%', background: palette[index % palette.length]}"></i></div>
          <b>{{ topic.count }} 课时</b><small>{{ share(topic.count).toFixed(1) }}%</small>
        </div>
      </section>
    </div>
  </div>
</template>
