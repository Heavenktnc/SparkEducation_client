<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue'
import {useRoute, useRouter, type LocationQuery} from 'vue-router'
import {
  AlertCircle,
  Archive,
  BookOpen,
  BookOpenCheck,
  ClipboardCheck,
  FilePenLine,
  History,
  Layers3,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
  X
} from 'lucide-vue-next'
import {notify} from '@/utils/notify'
import {confirmAction, confirmWithInput} from '@/admin/confirm'
import GlassPagination from '../GlassPagination.vue'
import GlassSelect from '../GlassSelect.vue'
import CourseBasicForm from '../course/CourseBasicForm.vue'
import CategoryDialog from '../course/CategoryDialog.vue'
import ReviewHistoryDialog from '../course/ReviewHistoryDialog.vue'
import {
  courseLevelOptions,
  formatDateTime,
  levelLabel
} from '../course/courseMeta'
import {policyLabel, reviewViewOptions, stageLabel, taskStatusMeta} from '../course/reviewMeta'
import {
  courseErrorMessage,
  createAdminCourse,
  deleteAdminCourse,
  listAdminCourses,
  listCourseCategories,
  offlineAdminCourse,
  publishCourseDirect,
  submitCourseReview,
  type AdminCourseListItem,
  type CourseCategory,
  type CourseLevel,
  type CoursePayload,
  type CourseStatus
} from '@/api/adminCourses'
import {
  getReviewSummary,
  listReviewTasks,
  type ReviewStage,
  type ReviewTaskListItem,
  type ReviewTaskSummary,
  type ReviewView
} from '@/api/adminReviews'
import {listAdminUsers, type AdminUser} from '@/api/adminUsers'
import {useReviewSettingsStore} from '@/stores/reviewSettings'

/** 可编辑和可发布的课程状态：草稿、已退回、已下架。 */
const EDITABLE_STATUSES: CourseStatus[] = ['DRAFT', 'REJECTED', 'OFFLINE']
/** 可删除的课程状态：草稿、已退回；待审核需先退回，已发布需先下架。 */
const DELETABLE_STATUSES: CourseStatus[] = ['DRAFT', 'REJECTED']
/** 分页可选的每页条数，与后端 max-page-size 限制保持宽松配合。 */
const PAGE_SIZES = [10, 20, 50]

/** 课程管理的五个独立页面，每个页面只展示对应状态；草稿箱仅包含尚未提交过的草稿。 */
type CourseScope = 'PUBLISHED' | 'PENDING' | 'DRAFTS' | 'REJECTED' | 'OFFLINE'

const SCOPE_STATUSES: Record<CourseScope, CourseStatus[]> = {
  PUBLISHED: ['PUBLISHED'],
  PENDING: ['PENDING'],
  DRAFTS: ['DRAFT'],
  REJECTED: ['REJECTED'],
  OFFLINE: ['OFFLINE'],
}

const SCOPE_META: Record<CourseScope, { title: string; description: string; empty: string }> = {
  PUBLISHED: {
    title: '已发布课程',
    description: '已对外开放的课程，可查看详情，下架后可重新编辑再发布',
    empty: '还没有已发布的课程',
  },
  PENDING: {
    title: '待审批课程',
    description: '审核工作台：查看待认领、我处理中、待终审与已超时任务，进入审核工作区认领并提交审核结论',
    empty: '暂无待审批课程',
  },
  DRAFTS: {
    title: '草稿箱',
    description: '新建与编辑中的课程，完善章节和课时后可提交审核或免审发布',
    empty: '草稿箱里还没有课程',
  },
  REJECTED: {
    title: '已退回课程',
    description: '审核退回、需要修改的课程，按退回原因修改后可重新提交审核',
    empty: '还没有被退回的课程',
  },
  OFFLINE: {
    title: '已下架课程',
    description: '已从门户下架的课程，可修改后重新提交审核或免审发布恢复上架',
    empty: '还没有已下架的课程',
  },
}

/** 审核任务阶段筛选选项。 */
const STAGE_OPTIONS: { label: string; value: ReviewStage | '' }[] = [
  {label: '全部阶段', value: ''},
  {label: '初审', value: 'FIRST'},
  {label: '终审', value: 'FINAL'},
]

/** 各审核视图的空态文案。 */
const REVIEW_EMPTY_TEXT: Record<ReviewView, string> = {
  TODO: '暂无待处理的审核任务',
  UNCLAIMED: '没有等待认领的审核任务',
  MINE: '当前没有我处理中的审核任务',
  WAITING_FINAL: '没有等待终审的审核任务',
  OVERDUE: '没有已超时的审核任务',
  DONE: '你还没有处理过审核任务',
}

const scopeIcons: Record<CourseScope, typeof BookOpenCheck> = {
  PUBLISHED: BookOpenCheck,
  PENDING: ClipboardCheck,
  DRAFTS: FilePenLine,
  REJECTED: RotateCcw,
  OFFLINE: Archive,
}

const scopeTabs = [
  {label: '待审批课程', path: '/catalog/pending', scope: 'PENDING', icon: ClipboardCheck},
  {label: '已发布课程', path: '/catalog/published', scope: 'PUBLISHED', icon: BookOpenCheck},
  {label: '草稿箱', path: '/catalog/drafts', scope: 'DRAFTS', icon: FilePenLine},
  {label: '已退回', path: '/catalog/rejected', scope: 'REJECTED', icon: RotateCcw},
  {label: '已下架', path: '/catalog/offline', scope: 'OFFLINE', icon: Archive},
] as const

const route = useRoute()
const router = useRouter()

const scopes: CourseScope[] = ['PUBLISHED', 'PENDING', 'DRAFTS', 'REJECTED', 'OFFLINE']

/** 当前页面范围由路由 meta 决定，同一组件用于五个独立页面。 */
const scope = computed<CourseScope>(() => {
  const raw = route.meta.courseScope as string | undefined
  return raw && scopes.includes(raw as CourseScope) ? raw as CourseScope : 'PUBLISHED'
})
const pageMeta = computed(() => SCOPE_META[scope.value])
const scopeIcon = computed(() => scopeIcons[scope.value])
const isPending = computed(() => scope.value === 'PENDING')

/** 审核工作台数据：统计卡片与任务列表，待审批页不使用课程列表 items。 */
const reviewSettingsStore = useReviewSettingsStore()
const allowDirectPublish = computed(() => reviewSettingsStore.settings?.allowDirectPublish === true)
const reviewItems = ref<ReviewTaskListItem[]>([])
const reviewSummary = ref<ReviewTaskSummary | null>(null)
const reviewView = ref<ReviewView>('TODO')
const stage = ref<ReviewStage | ''>('')

const items = ref<AdminCourseListItem[]>([])
const total = ref(0)
const loading = ref(false)
const refreshing = ref(false)
const error = ref('')

/** 列表筛选条件与分页，筛选变化时同步到地址栏查询参数，刷新和返回列表时保留。 */
const keyword = ref('')
const categoryId = ref('')
const level = ref<CourseLevel | ''>('')
const teacherId = ref('')
const page = ref(1)
const size = ref(10)

const categories = ref<CourseCategory[]>([])
const teachers = ref<AdminUser[]>([])

/** 读取查询参数中的字符串值，数组或缺失时返回空字符串。 */
function queryText(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

/** 从地址栏查询参数恢复筛选条件与分页，非法值回退到默认值。 */
function parseQuery(query: LocationQuery) {
  keyword.value = queryText(query.q).trim()
  categoryId.value = queryText(query.category)
  teacherId.value = queryText(query.teacher)
  const rawLevel = queryText(query.level)
  level.value = courseLevelOptions.some(option => option.value === rawLevel) ? rawLevel as CourseLevel : ''
  if (scope.value === 'PENDING') {
    const rawView = queryText(query.view)
    reviewView.value = reviewViewOptions.some(option => option.value === rawView) ? rawView as ReviewView : 'TODO'
    const rawStage = queryText(query.stage)
    stage.value = rawStage === 'FIRST' || rawStage === 'FINAL' ? rawStage : ''
  } else {
    reviewView.value = 'TODO'
    stage.value = ''
  }
  const rawPage = Number(queryText(query.page) || '1')
  page.value = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1
  const rawSize = Number(queryText(query.size) || '10')
  size.value = PAGE_SIZES.includes(rawSize) ? rawSize : 10
}

/** 按当前筛选条件生成地址栏查询参数，默认值不写入地址栏；已发布和待审批页面的状态不写入地址栏。 */
function currentQuery(): Record<string, string> {
  const query: Record<string, string> = {}
  const trimmed = keyword.value.trim()
  if (trimmed) {
    query.q = trimmed
  }
  if (categoryId.value) {
    query.category = categoryId.value
  }
  if (level.value) {
    query.level = level.value
  }
  if (isPending.value && reviewView.value !== 'TODO') {
    query.view = reviewView.value
  }
  if (isPending.value && stage.value) {
    query.stage = stage.value
  }
  if (teacherId.value) {
    query.teacher = teacherId.value
  }
  if (page.value > 1) {
    query.page = String(page.value)
  }
  if (size.value !== 10) {
    query.size = String(size.value)
  }
  return query
}

/** 判断目标查询参数与当前地址栏是否一致。 */
function sameQuery(target: Record<string, string>, current: LocationQuery): boolean {
  const currentKeys = Object.keys(current)
  if (currentKeys.length !== Object.keys(target).length) {
    return false
  }
  return currentKeys.every(key => queryText(current[key]) === target[key])
}

// 每次加载递增，用于丢弃筛选快速变化时迟到的旧响应。
let requestSeq = 0

/** 简介液态玻璃悬浮卡片的位置与完整文案；使用 fixed 定位并挂到 body，避免被表格滚动容器裁切。 */
interface SummaryTip {
  text: string
  left: number
  top: number
}

const summaryTip = ref<SummaryTip | null>(null)
const summaryTipEl = ref<HTMLElement>()

/** 关闭简介悬浮卡片。 */
function hideSummaryTip() {
  summaryTip.value = null
}

/** 在触发元素下方或上方展示完整简介，空间不足时自动翻转并限制在视口内。 */
async function showSummaryTip(event: Event, text: string | null | undefined) {
  const content = (text ?? '').trim()
  const trigger = event.currentTarget as HTMLElement | null
  if (!content || !trigger) {
    hideSummaryTip()
    return
  }
  const rect = trigger.getBoundingClientRect()
  summaryTip.value = {text: content, left: rect.left, top: rect.bottom + 8}
  await nextTick()
  const tipEl = summaryTipEl.value
  if (!tipEl || !summaryTip.value) {
    return
  }
  // 用布局尺寸避免入场缩放的 transform 干扰定位测量。
  const tipWidth = tipEl.offsetWidth
  const tipHeight = tipEl.offsetHeight
  const gap = 8
  const margin = 12
  const belowTop = rect.bottom + gap
  const aboveTop = rect.top - tipHeight - gap
  const fitsBelow = belowTop + tipHeight <= window.innerHeight - margin
  const top = fitsBelow || aboveTop < margin ? belowTop : aboveTop
  const left = Math.min(
      Math.max(margin, rect.left),
      Math.max(margin, window.innerWidth - tipWidth - margin)
  )
  summaryTip.value = {text: content, left, top}
}

/** 列表加载结果：ok 成功，stale 已被更新的请求接管，error 失败并已写入 error 提示。 */
type LoadResult = 'ok' | 'stale' | 'error'

async function load(): Promise<LoadResult> {
  const seq = ++requestSeq
  hideSummaryTip()
  loading.value = true
  error.value = ''
  try {
    if (isPending.value) {
      // 待审批页面查询审核任务，支持工作台视图与阶段筛选。
      const reviewResult = await listReviewTasks({
        page: page.value,
        size: size.value,
        view: reviewView.value,
        keyword: keyword.value.trim(),
        categoryId: categoryId.value,
        level: level.value,
        teacherId: teacherId.value,
        stage: stage.value,
      })
      if (seq !== requestSeq) {
        return 'stale'
      }
      const reviewMaxPage = Math.max(1, Math.ceil(reviewResult.total / size.value))
      if (reviewResult.total > 0 && page.value > reviewMaxPage) {
        page.value = reviewMaxPage
        syncQuery()
        return 'stale'
      }
      reviewItems.value = reviewResult.records
      items.value = []
      total.value = reviewResult.total
      return 'ok'
    }
    // 每个页面固定查询自身状态，草稿箱只查草稿，已退回、已下架各自独立。
    const statusFilter = SCOPE_STATUSES[scope.value].join(',')
    const result = await listAdminCourses({
      page: page.value,
      size: size.value,
      keyword: keyword.value.trim(),
      categoryId: categoryId.value,
      level: level.value,
      status: statusFilter,
      teacherId: teacherId.value,
    })
    if (seq !== requestSeq) {
      return 'stale'
    }
    const maxPage = Math.max(1, Math.ceil(result.total / size.value))
    if (result.total > 0 && page.value > maxPage) {
      // 删除或筛选后页码超出总页数时回到最后一页重新查询。
      page.value = maxPage
      syncQuery()
      return 'stale'
    }
    items.value = result.records
    reviewItems.value = []
    total.value = result.total
    return 'ok'
  } catch (cause) {
    if (seq !== requestSeq) {
      return 'stale'
    }
    items.value = []
    reviewItems.value = []
    total.value = 0
    error.value = courseErrorMessage(cause,
        isPending.value ? '审核任务加载失败，请稍后重试。' : '课程列表加载失败，请稍后重试。')
    return 'error'
  } finally {
    if (seq === requestSeq) {
      loading.value = false
    }
  }
}

/** 加载审核工作台统计卡片；失败时保留上次数字，不阻塞任务列表展示。 */
async function loadSummary() {
  if (!isPending.value) {
    return
  }
  try {
    reviewSummary.value = await getReviewSummary()
  } catch {
    // 统计接口失败不提示，列表区域会自行展示加载失败与重试入口。
  }
}

/** 把当前筛选条件写入地址栏；地址栏未变化时直接重新加载列表。 */
function syncQuery() {
  const query = currentQuery()
  if (sameQuery(query, route.query)) {
    void load()
    return
  }
  void router.replace({path: route.path, query})
}

// 地址栏查询变化（筛选提交、分页、浏览器前进后退、顶部快速搜索）时恢复条件并重新加载。
watch(() => route.fullPath, () => {
  if (!route.meta.courseScope) {
    return
  }
  parseQuery(route.query)
  void load()
  void loadSummary()
}, {immediate: true})

/** 加载分类与教师筛选选项；接口失败时仅提示一次，不阻塞课程列表展示。 */
async function loadOptions() {
  const [categoryResult, userResult] = await Promise.allSettled([listCourseCategories(), listAdminUsers()])
  if (categoryResult.status === 'fulfilled') {
    categories.value = categoryResult.value
  } else {
    categories.value = []
    notify.error('课程分类选项加载失败：' + courseErrorMessage(categoryResult.reason))
  }
  teachers.value = userResult.status === 'fulfilled' ? userResult.value : []
}

onMounted(() => {
  void loadOptions()
  void reviewSettingsStore.load()
  window.addEventListener('resize', hideSummaryTip)
  window.addEventListener('scroll', hideSummaryTip, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', hideSummaryTip)
  window.removeEventListener('scroll', hideSummaryTip, true)
})

const categoryOptions = computed(() => {
  const options: { label: string; value: string }[] = [{label: '全部分类', value: ''}]
  for (const item of categories.value) {
    options.push({label: item.enabled ? item.name : `${item.name}（已停用）`, value: item.categoryId})
  }
  if (categoryId.value && !options.some(item => item.value === categoryId.value)) {
    options.push({label: `${categoryId.value}（未知分类）`, value: categoryId.value})
  }
  return options
})

const levelOptions: { label: string; value: CourseLevel | '' }[] = [
  {label: '全部难度', value: ''},
  ...courseLevelOptions,
]

const teacherOptions = computed(() => {
  const options: { label: string; value: string }[] = [{label: '全部讲师', value: ''}]
  for (const user of teachers.value) {
    if (user.role !== 'TEACHER') {
      continue
    }
    options.push({label: user.enabled ? user.displayName : `${user.displayName}（已停用）`, value: user.userId})
  }
  if (teacherId.value && !options.some(item => item.value === teacherId.value)) {
    options.push({label: `${teacherId.value}（未知讲师）`, value: teacherId.value})
  }
  return options
})

/** 当前是否应用了筛选条件，用于区分「该页面暂时没有课程」和「没有符合条件的课程」。 */
const hasFilter = computed(() => {
  const query = route.query
  return Boolean(
      queryText(query.q) || queryText(query.category) || queryText(query.level)
      || queryText(query.teacher) || (isPending.value && queryText(query.stage))
  )
})

/** 待审批页当前视图的空态文案。 */
const currentViewEmptyText = computed(() => REVIEW_EMPTY_TEXT[reviewView.value] ?? '暂无待处理的审核任务')

/** 审核工作台统计卡片：点击切换到对应视图。 */
const summaryCards = computed(() => {
  const summary = reviewSummary.value
  return [
    {
      view: 'UNCLAIMED' as ReviewView,
      label: '待认领',
      value: summary?.unclaimed ?? 0,
      hint: '等待审核人认领',
      tone: 'warning'
    },
    {view: 'MINE' as ReviewView, label: '我处理中', value: summary?.mine ?? 0, hint: '我已认领的任务', tone: 'info'},
    {
      view: 'WAITING_FINAL' as ReviewView,
      label: '待终审',
      value: summary?.waitingFinal ?? 0,
      hint: '初审已通过待终审',
      tone: 'info'
    },
    {
      view: 'OVERDUE' as ReviewView,
      label: '已超时',
      value: summary?.overdue ?? 0,
      hint: '超过截止时间',
      tone: 'danger'
    },
    {
      view: 'DONE' as ReviewView,
      label: '今日已处理',
      value: summary?.todayHandled ?? 0,
      hint: '今日通过或退回',
      tone: 'success'
    },
  ]
})

/** 审核任务列表操作按钮文案，按任务状态提示下一步动作。 */
function taskActionLabel(task: ReviewTaskListItem): string {
  if (task.status === 'IN_REVIEW') {
    return '继续审核'
  }
  if (task.status === 'WAITING_FINAL') {
    return task.assigneeId ? '查看' : '认领终审'
  }
  if (task.status === 'PENDING') {
    return task.assigneeId ? '查看' : '开始审核'
  }
  return '查看结果'
}

/** 切换审核工作台视图并同步地址栏。 */
function changeView(view: ReviewView) {
  if (reviewView.value === view) {
    return
  }
  reviewView.value = view
  page.value = 1
  syncQuery()
}

const pages = computed(() => Math.max(1, Math.ceil(total.value / size.value)))

function editable(value: CourseStatus) {
  return EDITABLE_STATUSES.includes(value)
}

function deletable(value: CourseStatus) {
  return DELETABLE_STATUSES.includes(value)
}

function search() {
  keyword.value = keyword.value.trim()
  page.value = 1
  syncQuery()
}

function changeFilter() {
  page.value = 1
  syncQuery()
}

function reset() {
  keyword.value = ''
  categoryId.value = ''
  level.value = ''
  teacherId.value = ''
  reviewView.value = 'TODO'
  stage.value = ''
  page.value = 1
  syncQuery()
}

/** 刷新进度条至少展示的毫秒数，避免后端响应过快时只闪一下看不出正在刷新。 */
const REFRESH_FLOOR = 420

/** 按当前筛选条件重新拉取课程或审核任务列表；刷新期间展示进度条，完成后提示刷新结果。 */
async function refresh() {
  if (loading.value || refreshing.value) {
    return
  }
  refreshing.value = true
  const started = performance.now()
  const result = await load()
  await loadSummary()
  const rest = REFRESH_FLOOR - (performance.now() - started)
  if (rest > 0) {
    await new Promise(resolve => setTimeout(resolve, rest))
  }
  refreshing.value = false
  if (result === 'error') {
    notify.error(error.value || (isPending.value ? '审核任务刷新失败，请稍后重试。' : '课程列表刷新失败，请稍后重试。'))
    return
  }
  if (result === 'ok') {
    notify.success(isPending.value ? '已刷新审核任务' : '已刷新课程数据')
  }
}

function retry() {
  if (!categories.value.length || !teachers.value.length) {
    void loadOptions()
  }
  void load()
  void loadSummary()
}

function changePage(value: number) {
  page.value = value
  syncQuery()
}

function changeSize(value: number) {
  size.value = value
  page.value = 1
  syncQuery()
}

/** 行内操作执行中的键，格式为「课程编号:动作」，防止重复提交并禁用同一行按钮。 */
const pendingAction = ref('')

function rowBusy(row: AdminCourseListItem) {
  return pendingAction.value.startsWith(`${row.courseId}:`)
}

/** 删除后当前页为空时回退到最后一页。 */
async function reloadList() {
  await load()
  if (!error.value && !loading.value && !items.value.length && page.value > 1 && total.value > 0) {
    page.value = Math.min(page.value - 1, Math.max(1, Math.ceil(total.value / size.value)))
    syncQuery()
  }
}

/** 免审发布：要求填写发布理由，发布后课程立即出现在已发布列表，入口受审核设置开关控制。 */
async function directPublish(row: AdminCourseListItem) {
  if (pendingAction.value) {
    return
  }
  const reason = await confirmWithInput({
    title: '免审发布',
    message: `确定免审发布《${row.title}》吗？`,
    hint: '免审发布将跳过审核队列，课程立即对学员可见，发布理由会记入审核记录；可在已发布课程中随时下架。',
    confirmText: '免审发布',
    tone: 'primary',
    icon: Send,
    input: {
      label: '发布理由',
      placeholder: '例如：内部课程，已完成人工复核',
      required: true,
      maxLength: 200,
      hint: '1–200 个字符，将记录在审核历史中',
    },
  })
  if (reason === null) {
    return
  }
  pendingAction.value = `${row.courseId}:publish`
  try {
    await publishCourseDirect(row.courseId, reason)
    notify.success(`已免审发布《${row.title}》`)
    await reloadList()
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    pendingAction.value = ''
  }
}

/** 提交审核：确认后课程锁定并进入待审批列表，提示本轮轮次与命中的审核策略。 */
async function submitReview(row: AdminCourseListItem) {
  if (pendingAction.value) {
    return
  }
  const confirmed = await confirmAction({
    title: '提交审核',
    message: `确定将《${row.title}》提交审核吗？`,
    hint: '提交后课程将被锁定并进入待审批列表，审核期间不可编辑；审核通过后自动发布。',
    confirmText: '提交审核',
    tone: 'primary',
    icon: ClipboardCheck,
  })
  if (!confirmed) {
    return
  }
  pendingAction.value = `${row.courseId}:submit`
  try {
    const result = await submitCourseReview(row.courseId)
    notify.success(`已提交审核（第 ${result.roundNo} 轮 · ${policyLabel(result.policy)}）`)
    await reloadList()
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    pendingAction.value = ''
  }
}

/** 下架课程：必须填写下架原因，原因会追加到最近一次审核记录中。 */
async function offline(row: AdminCourseListItem) {
  if (pendingAction.value) {
    return
  }
  const reason = await confirmWithInput({
    title: '下架课程',
    message: `确定下架《${row.title}》吗？`,
    hint: '下架后门户将不再展示该课程，课程会移到「已下架」列表，可修改后重新提交审核或免审发布；下架原因会记入审核记录。',
    confirmText: '下架',
    tone: 'warning',
    icon: Archive,
    input: {
      label: '下架原因',
      placeholder: '例如：内容需要更新，临时下架',
      required: true,
      maxLength: 200,
      hint: '1–200 个字符，将展示在审核历史中',
    },
  })
  if (reason === null) {
    return
  }
  pendingAction.value = `${row.courseId}:offline`
  try {
    await offlineAdminCourse(row.courseId, reason)
    notify.success(`已下架课程《${row.title}》`)
    await reloadList()
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    pendingAction.value = ''
  }
}

async function remove(row: AdminCourseListItem) {
  if (pendingAction.value) {
    return
  }
  const confirmed = await confirmAction({
    title: '删除课程',
    message: `确定删除《${row.title}》吗？`,
    hint: '删除后课程及其章节、课时将无法恢复。',
    confirmText: '删除',
    tone: 'danger',
    icon: Trash2,
  })
  if (!confirmed) {
    return
  }
  pendingAction.value = `${row.courseId}:delete`
  try {
    await deleteAdminCourse(row.courseId)
    notify.success(`已删除课程《${row.title}》`)
    await reloadList()
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    pendingAction.value = ''
  }
}

const historyDialog = ref<InstanceType<typeof ReviewHistoryDialog>>()
const categoryDialog = ref<InstanceType<typeof CategoryDialog>>()

/** 打开课程审核记录弹窗，展示全部轮次的动作记录与问题项。 */
function openHistory(row: AdminCourseListItem) {
  void historyDialog.value?.open(row.courseId, row.title)
}

/** 分类变更后刷新筛选选项和列表中的分类名称。 */
async function onCategoriesChanged() {
  await loadOptions()
  await load()
}

/** 新建课程弹窗：先填基本信息，创建成功后跳转编辑页继续编排章节课时。 */
const createDialog = ref<HTMLDialogElement>()
const basicForm = ref<InstanceType<typeof CourseBasicForm>>()
const creating = ref(false)
const createError = ref('')

function emptyCourse(): CoursePayload {
  return {title: '', summary: '', coverUrl: '', categoryId: '', teacherId: '', level: 'BEGINNER'}
}

const createForm = ref<CoursePayload>(emptyCourse())

async function openCreate() {
  createForm.value = emptyCourse()
  createError.value = ''
  await nextTick()
  basicForm.value?.reset()
  if (!createDialog.value?.open) {
    createDialog.value?.showModal()
  }
}

async function submitCreate() {
  if (creating.value) {
    return
  }
  createError.value = ''
  if (!basicForm.value?.validate()) {
    return
  }
  const draft = createForm.value
  creating.value = true
  try {
    const created = await createAdminCourse({
      title: draft.title.trim(),
      summary: draft.summary.trim(),
      coverUrl: draft.coverUrl.trim(),
      categoryId: draft.categoryId,
      teacherId: draft.teacherId,
      level: draft.level,
    })
    createDialog.value?.close()
    notify.success('已创建课程，请继续编排章节课时')
    await router.push(`/catalog/${encodeURIComponent(created.courseId)}`)
  } catch (cause) {
    createError.value = courseErrorMessage(cause)
  } finally {
    creating.value = false
  }
}
</script>

<template>
  <section class="courses">
    <div class="overview">
      <div>
        <h1>{{ pageMeta.title }}</h1>
        <p>{{ pageMeta.description }}</p>
      </div>
      <div class="head-actions">
        <RouterLink v-if="isPending" class="ghost" to="/catalog/review-settings">
          <SlidersHorizontal :size="15" aria-hidden="true"/>
          审核设置
        </RouterLink>
        <button type="button" class="ghost" @click="categoryDialog?.open()">
          <Layers3 :size="15" aria-hidden="true"/>
          分类管理
        </button>
        <button type="button" class="review-link" @click="openCreate">
          <Plus :size="16" aria-hidden="true"/>
          新建课程
        </button>
      </div>
    </div>

    <div class="pane course-pane">
      <nav class="course-tabs" aria-label="课程页面">
        <RouterLink v-for="tab in scopeTabs" :key="tab.path" class="course-tab" :to="tab.path"
                    :class="{ active: scope === tab.scope }"
                    :aria-current="scope === tab.scope ? 'page' : undefined">
          <component :is="tab.icon" :size="15" aria-hidden="true"/>
          {{ tab.label }}
        </RouterLink>
      </nav>

      <!-- 审核工作台：统计卡片与视图切换，点击卡片直接筛选对应视图的任务。 -->
      <template v-if="isPending">
        <div class="summary-cards" aria-label="审核工作台统计">
          <button v-for="card in summaryCards" :key="card.view" type="button" class="summary-card"
                  :class="['tone-' + card.tone, {active: reviewView === card.view}]"
                  :aria-pressed="reviewView === card.view" @click="changeView(card.view)">
            <span class="summary-value">{{ card.value }}</span>
            <span class="summary-label">{{ card.label }}</span>
            <span class="summary-hint">{{ card.hint }}</span>
          </button>
        </div>
        <nav class="view-tabs" aria-label="审核任务视图">
          <button v-for="option in reviewViewOptions" :key="option.value" type="button" class="view-tab"
                  :class="{active: reviewView === option.value}" :aria-pressed="reviewView === option.value"
                  @click="changeView(option.value)">
            {{ option.label }}
          </button>
        </nav>
      </template>

      <form class="filters-bar" :class="{ busy: loading }" role="search" @submit.prevent="search">
        <label class="lookup">
          <Search :size="16" aria-hidden="true"/>
          <input v-model="keyword" type="search" maxlength="60" placeholder="搜索课程名称" aria-label="搜索课程名称"/>
          <button type="submit" class="lookup-btn" :disabled="loading">搜索</button>
        </label>
        <GlassSelect v-model="categoryId" class="filter" pill label="筛选分类" :options="categoryOptions"
                     @update:model-value="changeFilter"/>
        <GlassSelect v-model="level" class="filter" pill label="筛选难度" :options="levelOptions"
                     @update:model-value="changeFilter"/>
        <GlassSelect v-if="isPending" v-model="stage" class="filter" pill label="筛选阶段"
                     :options="STAGE_OPTIONS" @update:model-value="changeFilter"/>
        <GlassSelect v-model="teacherId" class="filter" pill label="筛选讲师" :options="teacherOptions"
                     @update:model-value="changeFilter"/>
        <button type="button" class="refresh" :disabled="loading || refreshing" title="按当前筛选条件刷新课程列表"
                @click="refresh">
          <RefreshCw :size="14" aria-hidden="true" :class="{ spin: loading || refreshing }"/>
          刷新
        </button>
      </form>
      <div class="reload" :class="{ active: refreshing }" aria-hidden="true">
        <i/>
      </div>

      <div v-if="loading && !(isPending ? reviewItems.length : items.length)" class="skeleton" aria-hidden="true">
        <i v-for="n in 5" :key="n"/>
      </div>
      <div v-else-if="error" class="empty">
        <AlertCircle :size="30" aria-hidden="true"/>
        <p>{{ error }}</p>
        <button type="button" @click="retry">重新加载</button>
      </div>
      <div v-else-if="isPending ? reviewItems.length : items.length" class="table-scroll"
           :class="{ loading: loading || refreshing }" :aria-busy="loading || refreshing">
        <!-- 待审批页面使用审核任务表格，其余页面使用课程表格；各页面单一状态不再单列状态列。 -->
        <table v-if="!isPending" class="no-status">
          <!-- 固定列宽与比例，让课程主列获得更多展示空间，其余字段按内容宽度均匀分布。 -->
          <colgroup>
            <col class="col-course"/>
            <col class="col-category"/>
            <col class="col-level"/>
            <col class="col-teacher"/>
            <col class="col-chapters"/>
            <col class="col-created"/>
            <col class="col-actions"/>
          </colgroup>
          <thead>
          <tr>
            <th>课程</th>
            <th>分类</th>
            <th>难度</th>
            <th>讲师</th>
            <th>章节 / 课时</th>
            <th>创建时间</th>
            <th>操作</th>
          </tr>
          </thead>
          <tbody>
          <tr v-for="row in items" :key="row.courseId">
            <td>
              <div class="course-cell">
                <span class="thumb">
                  <img v-if="row.coverUrl" :src="row.coverUrl" alt="" loading="lazy"/>
                  <BookOpen v-else :size="18" aria-hidden="true"/>
                </span>
                <div class="course-info">
                  <b :title="row.title">{{ row.title }}</b>
                  <small v-if="row.summary" class="summary-trigger" tabindex="0"
                         @mouseenter="showSummaryTip($event, row.summary)"
                         @mouseleave="hideSummaryTip"
                         @focus="showSummaryTip($event, row.summary)"
                         @blur="hideSummaryTip">{{ row.summary }}</small>
                  <small v-else class="summary-empty">暂无简介</small>
                </div>
              </div>
            </td>
            <td data-title="分类">{{ row.categoryName || '—' }}</td>
            <td data-title="难度">{{ levelLabel(row.level) }}</td>
            <td data-title="讲师">{{ row.teacherName || '—' }}</td>
            <td data-title="章节 / 课时" class="nowrap">{{ row.chapterCount }} 章 · {{ row.lessonCount }} 课时</td>
            <td data-title="创建时间" class="nowrap">{{ formatDateTime(row.createdTime) }}</td>
            <td class="cell-actions">
              <div class="row-actions">
                <RouterLink v-if="!editable(row.status)" class="action-link"
                            :to="{path: `/catalog/${row.courseId}`, query: {view: '1'}}">
                  查看
                </RouterLink>
                <template v-if="editable(row.status)">
                  <RouterLink class="action-link" :to="`/catalog/${row.courseId}`">编辑</RouterLink>
                  <button type="button" class="primary-action" :disabled="rowBusy(row)" @click="submitReview(row)">
                    提交审核
                  </button>
                  <button v-if="allowDirectPublish" type="button" :disabled="rowBusy(row)" @click="directPublish(row)">
                    免审发布
                  </button>
                  <button type="button" :disabled="rowBusy(row)" @click="openHistory(row)">
                    审批路径
                  </button>
                  <button v-if="deletable(row.status)" type="button" class="danger" :disabled="rowBusy(row)"
                          @click="remove(row)">
                    删除
                  </button>
                </template>
                <template v-else-if="row.status === 'PUBLISHED'">
                  <button type="button" :disabled="rowBusy(row)" @click="openHistory(row)">
                    审批路径
                  </button>
                  <button type="button" :disabled="rowBusy(row)" @click="offline(row)">
                    下架
                  </button>
                </template>
                <button v-else-if="row.status === 'PENDING'" type="button" class="primary-action"
                        :disabled="rowBusy(row)" @click="openHistory(row)">
                  审批路径
                </button>
              </div>
            </td>
          </tr>
          </tbody>
        </table>
        <!-- 审核任务表格：待审批页面每条记录对应一轮审核任务，点击进入审核工作区。 -->
        <table v-else class="review-table">
          <colgroup>
            <col class="col-course"/>
            <col class="col-category"/>
            <col class="col-level"/>
            <col class="col-teacher"/>
            <col class="col-progress"/>
            <col class="col-submitted"/>
            <col class="col-task-actions"/>
          </colgroup>
          <thead>
          <tr>
            <th>课程</th>
            <th>分类</th>
            <th>难度</th>
            <th>讲师</th>
            <th>审核进度</th>
            <th>提交 / 截止</th>
            <th>操作</th>
          </tr>
          </thead>
          <tbody>
          <tr v-for="task in reviewItems" :key="task.taskId" :class="{'row-overdue': task.overdue}">
            <td>
              <div class="course-cell">
                <span class="thumb">
                  <img v-if="task.coverUrl" :src="task.coverUrl" alt="" loading="lazy"/>
                  <BookOpen v-else :size="18" aria-hidden="true"/>
                </span>
                <div class="course-info">
                  <b :title="task.title">{{ task.title }}</b>
                  <small class="task-sub">
                    提交人 {{ task.submittedByName || '—' }}
                    <template v-if="task.rejectCount > 0"> · 累计退回 {{ task.rejectCount }} 次</template>
                  </small>
                </div>
              </div>
            </td>
            <td data-title="分类">{{ task.categoryName || '—' }}</td>
            <td data-title="难度">{{ levelLabel(task.level) }}</td>
            <td data-title="讲师">{{ task.teacherName || '—' }}</td>
            <td data-title="审核进度">
              <div class="progress-cell">
                <span class="progress-line">
                  第 {{ task.roundNo }} 轮 · {{ policyLabel(task.policy) }} · {{ stageLabel(task.stage) }}
                </span>
                <span class="progress-tags">
                  <span class="rv-tag" :class="'tone-' + taskStatusMeta(task.status).tone">
                    {{ taskStatusMeta(task.status).label }}
                  </span>
                  <small class="assignee-text" :class="{ muted: !task.assigneeName }">
                    {{ task.assigneeName ? '审核人 ' + task.assigneeName : '尚未认领' }}
                  </small>
                </span>
              </div>
            </td>
            <td data-title="提交 / 截止">
              <div class="time-cell">
                <span>{{ formatDateTime(task.submittedTime) }}</span>
                <small v-if="task.overdue" class="overdue-text">已超时 {{ task.overdueHours }} 小时</small>
                <small v-else>截止 {{ formatDateTime(task.dueTime) }}</small>
              </div>
            </td>
            <td class="cell-actions">
              <div class="row-actions">
                <RouterLink class="action-link primary-action"
                            :to="`/catalog/review/${encodeURIComponent(task.taskId)}`">
                  {{ taskActionLabel(task) }}
                </RouterLink>
              </div>
            </td>
          </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="empty">
        <component :is="scopeIcon" :size="30" aria-hidden="true"/>
        <template v-if="isPending">
          <template v-if="hasFilter">
            <p>没有符合条件的审核任务</p>
            <button type="button" @click="reset">清空筛选条件</button>
          </template>
          <template v-else>
            <p>{{ currentViewEmptyText }}</p>
            <button v-if="reviewView !== 'TODO'" type="button" @click="changeView('TODO')">查看全部待处理</button>
            <button v-else type="button" @click="refresh">刷新列表</button>
          </template>
        </template>
        <template v-else-if="hasFilter">
          <p>没有符合条件的课程</p>
          <button type="button" @click="reset">清空筛选条件</button>
        </template>
        <template v-else>
          <p>{{ pageMeta.empty }}</p>
          <button v-if="scope === 'DRAFTS'" type="button" @click="openCreate">新建第一门课程</button>
          <RouterLink v-else class="empty-link" to="/catalog/drafts">去草稿箱看看</RouterLink>
        </template>
      </div>

      <GlassPagination v-if="!error && total > 0" :page="page" :page-size="size" :pages="pages" :total="total"
                       :noun="isPending ? '任务' : '课程'" :measure="isPending ? '条' : '门'" :sizes="PAGE_SIZES"
                       @update:page="changePage" @update:page-size="changeSize"/>
    </div>

    <dialog ref="createDialog" class="create-dialog" aria-labelledby="create-course-title"
            @cancel="creating && $event.preventDefault()">
      <form @submit.prevent="submitCreate" @input="createError = ''">
        <div class="dialog-head">
          <h2 id="create-course-title">新建课程</h2>
          <button type="button" aria-label="关闭" :disabled="creating" @click="createDialog?.close()">
            <X :size="18"/>
          </button>
        </div>
        <p class="form-tip">
          创建后课程为草稿状态，将跳转到编辑页继续添加章节和课时；分类选项来自「分类管理」，讲师选项来自「用户管理」中的教师账号。
        </p>
        <CourseBasicForm ref="basicForm" v-model="createForm" :categories="categories" :teachers="teachers"/>
        <p v-if="createError" class="glass-error" role="alert">
          <AlertCircle aria-hidden="true"/>
          {{ createError }}
        </p>
        <div class="buttons">
          <button type="button" :disabled="creating" @click="createDialog?.close()">取消</button>
          <button type="submit" class="submit" :disabled="creating">
            {{ creating ? '创建中…' : '创建并编辑章节' }}
          </button>
        </div>
      </form>
    </dialog>

    <ReviewHistoryDialog ref="historyDialog"/>
    <CategoryDialog ref="categoryDialog" @changed="onCategoriesChanged"/>

    <Teleport to="body">
      <Transition name="summary-glass">
        <div v-if="summaryTip" ref="summaryTipEl" class="summary-glass" role="tooltip"
             :style="{left: summaryTip.left + 'px', top: summaryTip.top + 'px'}">
          <span class="summary-glass-title">课程简介</span>
          <p>{{ summaryTip.text }}</p>
        </div>
      </Transition>
    </Teleport>
  </section>
</template>

<style scoped>
.head-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.ghost {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px;
  border-radius: 26px;
  border: 1px solid #e2c8b3b3;
  background: #ffffffb8;
  font-size: 13px;
  white-space: nowrap;
  color: inherit;
}

.ghost:hover {
  background: #fff;
  border-color: #d6b399;
  box-shadow: 0 4px 12px #6b3a1a1a;
}

.review-link {
  gap: 6px;
  white-space: nowrap;
}

.course-pane {
  display: flex;
  flex-direction: column;
}

/* 三个课程页面的切换入口：胶囊分段控件，当前页面用主题橙色高亮。 */
.course-tabs {
  display: inline-flex;
  align-self: flex-start;
  flex-wrap: wrap;
  gap: 3px;
  padding: 4px;
  margin-bottom: 14px;
  border: 1px solid var(--line);
  border-radius: 28px;
  background: var(--tile);
}

.course-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 14px;
  border-radius: 22px;
  color: #5d524b;
  font-size: 13px;
  white-space: nowrap;
  transition: background-color .18s ease, color .18s ease, box-shadow .18s ease;
}

.course-tab:hover {
  background: #fffaf5;
  color: var(--brand);
}

.course-tab.active {
  background: var(--accent);
  color: #fff;
  box-shadow: 0 3px 10px #e06a2b33;
}

/* 审核工作台统计卡片：五张横向卡片，顶部色条区分指标，点击切换对应任务视图。 */
.summary-cards {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}

.summary-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 13px 14px 11px;
  border: 1px solid #ffffffcf;
  border-radius: 16px;
  background: #ffffffd9;
  box-shadow: inset 0 1px 1px #ffffff66, 0 4px 14px #35200d0f;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  --card-tone: #c74414;
}

.summary-card::before {
  content: '';
  position: absolute;
  left: 14px;
  top: 0;
  width: 30px;
  height: 3px;
  border-radius: 0 0 3px 3px;
  background: var(--card-tone);
}

.summary-card.tone-warning {
  --card-tone: #d9820d;
}

.summary-card.tone-info {
  --card-tone: #3a6fc4;
}

.summary-card.tone-danger {
  --card-tone: #b94226;
}

.summary-card.tone-success {
  --card-tone: #0d8a6a;
}

.summary-card:hover {
  transform: translateY(-1px);
  border-color: #f0c9ae;
  background: #fff;
  box-shadow: 0 8px 20px #35200d1a;
}

.summary-card.active {
  border-color: #f0b89a;
  background: #fff3e8;
  box-shadow: 0 6px 18px #b9391320;
}

.summary-value {
  font-size: 24px;
  font-weight: 650;
  line-height: 1.2;
  color: #2b231e;
}

.summary-card.active .summary-value {
  color: var(--brand);
}

.summary-label {
  font-size: 13px;
  font-weight: 600;
  color: #3a322d;
}

.summary-hint {
  font-size: 11.5px;
  color: #8d7d70;
}

/* 审核视图切换：胶囊分段按钮。 */
.view-tabs {
  display: inline-flex;
  align-self: flex-start;
  flex-wrap: wrap;
  gap: 3px;
  max-width: 100%;
  padding: 4px;
  margin-bottom: 12px;
  border: 1px solid var(--line);
  border-radius: 24px;
  background: var(--tile);
}

.view-tab {
  padding: 6px 12px;
  border: 0;
  border-radius: 20px;
  background: transparent;
  color: #5d524b;
  font-size: 12.5px;
  line-height: 1.5;
  white-space: nowrap;
  cursor: pointer;
}

.view-tab:hover {
  background: #fffaf5;
  color: var(--brand);
}

.view-tab.active {
  background: var(--accent);
  color: #fff;
  box-shadow: 0 3px 10px #e06a2b33;
}

.filters-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 14px;
  transition: opacity .15s ease;
}

.filters-bar.busy {
  opacity: .75;
}

.lookup {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 220px;
  min-width: 200px;
  max-width: 320px;
  height: 42px;
  padding: 0 4px 0 14px;
  border-radius: 28px;
  border: 1px solid var(--line);
  background: var(--tile);
  color: #6b5e54;
}

.lookup:focus-within {
  outline: 2px solid var(--accent);
}

.lookup input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 13px;
  color: #211d1a;
}

.lookup-btn {
  height: 32px;
  padding: 0 12px;
  border-radius: 20px;
  border: 1px solid #e2c8b3b3;
  background: #fff;
  font-size: 12.5px;
  color: var(--brand);
  white-space: nowrap;
}

.lookup-btn:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.filter {
  flex: none;
  max-width: 190px;
}

.filter :deep(.trigger) {
  max-width: 190px;
}

.refresh {
  gap: 6px;
  height: 42px;
  padding: 0 14px;
  border-radius: 28px;
  border: 1px solid var(--line);
  background: var(--tile);
  font-size: 13px;
  color: #5d524b;
  white-space: nowrap;
}

.refresh:hover:not(:disabled) {
  background: #fffaf5;
  border-color: #ffcfab;
}

.refresh:disabled {
  cursor: default;
  opacity: .72;
}

.refresh .spin {
  animation: spin .8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* 刷新进度条：位于筛选栏与列表之间，刷新期间滑块循环扫过，结束后淡出。 */
.reload {
  flex: none;
  height: 3px;
  margin: -10px 0 7px;
  overflow: hidden;
  border-radius: 2px;
  background: #483a2914;
  opacity: 0;
  transition: opacity .18s ease;
}

.reload.active {
  opacity: 1;
}

.reload i {
  display: block;
  width: 36%;
  height: 100%;
  border-radius: 2px;
  background: var(--spark);
  animation: reload-slide 1.05s cubic-bezier(.45, 0, .55, 1) infinite;
}

@keyframes reload-slide {
  from {
    transform: translateX(-110%);
  }
  to {
    transform: translateX(310%);
  }
}

.skeleton {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 0;
}

.skeleton i {
  display: block;
  height: 52px;
  border-radius: 14px;
  background: linear-gradient(100deg, #f5ece3 30%, #fffaf5 50%, #f5ece3 70%);
  background-size: 200% 100%;
  animation: shimmer 1.2s linear infinite;
}

@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-block: 9vh;
  color: var(--muted);
}

.empty > svg {
  color: #b8a596;
}

.empty p {
  font-size: 13px;
}

.empty button, .empty-link {
  padding: 8px 14px;
  border-radius: 20px;
  border: 1px solid #e2c8b3b3;
  background: #ffffffb8;
  color: var(--brand);
  font-size: 13px;
}

.empty-link {
  display: inline-flex;
  align-items: center;
}

.table-scroll {
  overflow-x: auto;
  transition: opacity .15s ease;
  scrollbar-width: thin;
  scrollbar-color: #69504180 transparent;
}

.table-scroll.loading {
  opacity: .55;
}

table {
  width: 100%;
  min-width: 1320px;
  table-layout: fixed;
  border-spacing: 0;
  text-align: left;
  font-size: 13px;
}

/* 宽屏下列宽比例：可编辑页面的操作按钮较多，操作列适当加宽；待审批任务表格使用独立列宽。 */
.col-course {
  width: 30%;
}

.col-category {
  width: 8%;
}

.col-level {
  width: 6%;
}

.col-teacher {
  width: 8%;
}

.col-chapters {
  width: 9%;
}

.col-status {
  width: 8%;
}

.col-created {
  width: 10%;
}

.col-actions {
  width: 21%;
}

.col-progress {
  width: 17%;
}

.col-submitted {
  width: 17%;
}

.col-task-actions {
  width: 10%;
}

/* 审核任务表格列宽覆盖通用比例。 */
.review-table .col-course {
  width: 33%;
}

.review-table .col-category {
  width: 9%;
}

.review-table .col-level {
  width: 6%;
}

.review-table .col-teacher {
  width: 8%;
}

.review-table .col-progress {
  width: 17%;
}

.review-table .col-submitted {
  width: 17%;
}

.review-table .col-task-actions {
  width: 10%;
}

/* 已发布和待审批页面不展示固定的状态列，把省出的列宽让给课程和操作列。 */
.no-status .col-course {
  width: 34%;
}

.no-status .col-actions {
  width: 25%;
}

th {
  padding: 10px 14px;
  background: var(--tile);
  color: #4f4841;
  font-weight: 500;
  white-space: nowrap;
}

th:first-child {
  border-radius: 12px 0 0 12px;
  padding-left: 16px;
}

th:last-child {
  border-radius: 0 12px 12px 0;
  text-align: right;
  padding-right: 16px;
}

td {
  padding: 11px 14px;
  vertical-align: middle;
  overflow-wrap: anywhere;
}

td:first-child {
  padding-left: 16px;
}

tbody tr + tr td {
  border-top: 1px solid #fff7;
}

tbody tr:hover {
  background: var(--cream);
}

.nowrap {
  white-space: nowrap;
}

.course-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-width: 0;
}

.thumb {
  flex: none;
  display: grid;
  place-items: center;
  width: 58px;
  height: 40px;
  border-radius: 10px;
  overflow: hidden;
  background: #f7ede3;
  color: #a3907f;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.course-info {
  flex: 1;
  min-width: 0;
}

.course-info b {
  display: block;
  font-size: 14px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.course-info small {
  display: block;
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 简介可悬停或聚焦，用点状下划线提示还能查看完整内容；完整内容展示在液态玻璃卡片里。 */
.course-info .summary-trigger {
  cursor: help;
  text-decoration: underline dotted transparent;
  text-underline-offset: 3px;
  transition: color .15s ease, text-decoration-color .15s ease;
}

.course-info .summary-trigger:hover,
.course-info .summary-trigger:focus-visible {
  color: #7a5237;
  text-decoration-color: #c9a88e;
  outline: none;
}

.course-info .summary-empty {
  color: #a89c92;
}

/* 液态玻璃简介卡片：半透明暖白底色、背景模糊与高光内描边，完整展示课程简介并随视口自适应。 */
.summary-glass {
  position: fixed;
  z-index: 1200;
  max-width: min(440px, calc(100vw - 24px));
  padding: 12px 15px 13px;
  border-radius: 18px;
  border: 1px solid rgba(255, 255, 255, .72);
  background: radial-gradient(120% 90% at 12% 0%, rgba(255, 255, 255, .92), rgba(255, 255, 255, .28) 44%, transparent 70%),
  linear-gradient(135deg, rgba(255, 250, 244, .74), rgba(255, 242, 230, .48));
  -webkit-backdrop-filter: blur(22px) saturate(165%);
  backdrop-filter: blur(22px) saturate(165%);
  box-shadow: 0 18px 44px rgba(72, 42, 20, .18),
  0 2px 8px rgba(72, 42, 20, .08),
  inset 0 1px 0 rgba(255, 255, 255, .92),
  inset 0 -1px 0 rgba(255, 255, 255, .4);
  color: #3f352e;
  text-align: left;
  white-space: normal;
  overflow: hidden;
  pointer-events: none;
}

/* 斜向高光与右下暖色光晕，形成玻璃表面的反射层次。 */
.summary-glass::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(115deg, rgba(255, 255, 255, .55) 0%, rgba(255, 255, 255, 0) 34%,
  rgba(255, 255, 255, .2) 55%, rgba(255, 255, 255, 0) 72%);
  pointer-events: none;
}

.summary-glass::after {
  content: '';
  position: absolute;
  right: -24%;
  bottom: -46%;
  width: 68%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle at 30% 30%, rgba(255, 196, 145, .38), rgba(255, 196, 145, 0) 68%);
  filter: blur(6px);
  pointer-events: none;
}

.summary-glass-title {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 5px;
  color: #9a6a48;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: .08em;
}

.summary-glass-title::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: linear-gradient(135deg, #ffb27a, var(--brand));
  box-shadow: 0 0 6px rgba(224, 106, 43, .55);
}

.summary-glass p {
  position: relative;
  margin: 0;
  color: #3f352e;
  font-size: 13px;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.summary-glass-enter-active,
.summary-glass-leave-active {
  transition: opacity .16s ease, transform .18s cubic-bezier(.2, .8, .2, 1), filter .16s ease;
}

.summary-glass-enter-from,
.summary-glass-leave-to {
  opacity: 0;
  transform: translateY(-4px) scale(.96);
  filter: blur(4px);
}

.status-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 20px;
  font-size: 12px;
  white-space: nowrap;
}

.status-tag::before {
  content: '';
  height: 6px;
  width: 6px;
  border-radius: 50%;
  background: currentColor;
}

.tone-neutral {
  background: #f3efe9;
  color: #5b534c;
}

.tone-warning {
  background: #fff0d8;
  color: #9a5a08;
}

.tone-success {
  background: #defff0b5;
  color: #075f50;
}

.tone-danger {
  background: #ffe6e0;
  color: #a3341f;
}

.cell-actions {
  text-align: right;
  white-space: nowrap;
  padding-right: 16px;
}

.row-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 4px 5px;
}

.task-sub {
  color: #8d7d70;
  font-size: 11.5px;
}

/* 审核任务表格中的进度与时间单元格：两行排布，避免长文本挤压。 */
.progress-cell {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.progress-line {
  font-size: 12.5px;
  font-weight: 500;
  color: #3f352e;
  white-space: nowrap;
}

.progress-tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.progress-tags .rv-tag {
  padding: 2px 8px;
  font-size: 11.5px;
}

.assignee-text {
  max-width: 112px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11.5px;
  color: #5d524b;
}

.assignee-text.muted {
  color: #8d7d70;
}

.time-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
  white-space: nowrap;
}

.time-cell small {
  font-size: 11.5px;
  color: #8d7d70;
}

.time-cell .overdue-text {
  color: #a3341f;
  font-weight: 600;
}

/* 超时任务行：浅红底与左侧色条，便于在列表中优先定位。 */
tbody tr.row-overdue {
  background: #fff6f3;
}

tbody tr.row-overdue:hover {
  background: #fff0ea;
}

tbody tr.row-overdue td:first-child {
  box-shadow: inset 3px 0 0 #d9583a;
}

.action-link, .row-actions button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border: 1px solid #e2c8b3b3;
  border-radius: 999px;
  background: #ffffffb8;
  font-size: 12.5px;
  line-height: 1.5;
  white-space: nowrap;
  color: inherit;
}

.action-link:hover, .row-actions button:hover:not(:disabled) {
  background: #fff;
  border-color: #d6b399;
  box-shadow: 0 4px 12px #6b3a1a1a;
  color: var(--brand);
}

.row-actions button:disabled {
  opacity: .45;
  cursor: not-allowed;
}

.row-actions .danger {
  color: #963119;
}

.row-actions .primary-action {
  color: var(--brand);
}

.create-dialog {
  width: min(720px, 96vw);
  max-height: 90dvh;
  padding: 24px;
  color: inherit;
  border-radius: 24px;
  border: 1px solid #ffffffcf;
  background: #fff9f1ed;
  backdrop-filter: blur(30px);
  box-shadow: 0 24px 80px #2c190e33;
  overflow: auto;
}

.create-dialog::backdrop {
  background: #21170f52;
}

.dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.dialog-head button {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #fff9;
}

.dialog-head button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.form-tip {
  margin: 0 0 14px;
  padding: 9px 12px;
  border-radius: 12px;
  background: #fff1e4b8;
  color: #6b5446;
  font-size: 12px;
  line-height: 1.55;
}

.create-dialog .glass-error {
  margin-top: 14px;
}

.buttons {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}

.buttons button {
  padding: 9px 18px;
  border-radius: 22px;
  font-size: 13px;
}

.buttons button:first-child {
  border: 1px solid #483a2926;
  background: #fffc;
}

.buttons .submit {
  color: white;
  background: var(--action);
}

.buttons button:disabled {
  opacity: .6;
  cursor: not-allowed;
}

/* 较窄屏幕下把更多列宽让给操作列，并收紧按钮内边距，避免四个行操作按钮挤压其他字段。 */
@media (max-width: 1800px) {
  .col-course {
    width: 28%;
  }

  .col-actions {
    width: 23%;
  }

  .no-status .col-course {
    width: 31%;
  }

  .no-status .col-actions {
    width: 28%;
  }

  .review-table .col-course {
    width: 31%;
  }

  .row-actions {
    gap: 4px;
  }

  .action-link, .row-actions button {
    padding: 5px 8px;
  }
}

@media (max-width: 1180px) {
  .summary-cards {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton i {
    animation: none;
  }
}

@media (max-width: 700px) {
  .filters-bar {
    gap: 6px;
  }

  .lookup {
    flex-basis: 100%;
    max-width: none;
  }

  .summary-cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .create-dialog {
    padding: 18px;
  }
}
</style>
