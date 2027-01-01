<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref} from 'vue'
import {onBeforeRouteLeave, useRoute, useRouter} from 'vue-router'
import {
  AlertCircle,
  ArrowLeft,
  ClipboardCheck,
  History,
  Lock,
  PencilLine,
  Save,
  Send,
  TriangleAlert
} from 'lucide-vue-next'
import {notify} from '@/utils/notify'
import {confirmAction, confirmWithInput} from '@/admin/confirm'
import CourseBasicForm from '../course/CourseBasicForm.vue'
import ChapterLessonEditor from '../course/ChapterLessonEditor.vue'
import ReviewHistoryDialog from '../course/ReviewHistoryDialog.vue'
import {formatDateTime, statusMeta} from '../course/courseMeta'
import {policyLabel} from '../course/reviewMeta'
import {
  courseErrorStatus,
  courseErrorMessage,
  getAdminCourse,
  listCourseCategories,
  publishCourseDirect,
  submitCourseReview,
  updateAdminCourse,
  type AdminCourseDetail,
  type CourseCategory,
  type CoursePayload,
  type CourseStatus
} from '@/api/adminCourses'
import {listAdminUsers, type AdminUser} from '@/api/adminUsers'
import {useReviewSettingsStore} from '@/stores/reviewSettings'

/** 可编辑的课程状态：草稿、已退回、已下架；审核中和已发布课程只读锁定。 */
const EDITABLE_STATUSES: CourseStatus[] = ['DRAFT', 'REJECTED', 'OFFLINE']

const route = useRoute()
const router = useRouter()
const courseId = computed(() => String(route.params.courseId ?? ''))
const reviewSettingsStore = useReviewSettingsStore()
/** 审核设置中的免审发布开关，关闭后不展示免审发布按钮。 */
const allowDirectPublish = computed(() => reviewSettingsStore.settings?.allowDirectPublish === true)

const detail = ref<AdminCourseDetail>()
const loading = ref(true)
const loadError = ref('')
const loadStatus = ref<number>()

const categories = ref<CourseCategory[]>([])
const teachers = ref<AdminUser[]>([])

const basicForm = ref<InstanceType<typeof CourseBasicForm>>()
const form = ref<CoursePayload>(emptyForm())
/** 最近一次保存成功的表单快照，用于判断是否有未保存修改。 */
const saved = ref<CoursePayload>(emptyForm())
const saving = ref(false)
/** 封面是否选择了尚未上传的本地图片，用于把未保存的封面选择计入 dirty 状态。 */
const coverPending = ref(false)

function emptyForm(): CoursePayload {
  return {title: '', summary: '', coverUrl: '', categoryId: '', teacherId: '', level: 'BEGINNER'}
}

/** 把课程详情中的基本字段转换为表单模型，空值统一转成空字符串便于输入框绑定。 */
function toForm(data: AdminCourseDetail): CoursePayload {
  return {
    title: data.title,
    summary: data.summary ?? '',
    coverUrl: data.coverUrl ?? '',
    categoryId: data.categoryId,
    teacherId: data.teacherId,
    level: data.level,
  }
}

const dirty = computed(() => {
  const current = form.value
  const origin = saved.value
  return current.title !== origin.title
      || current.summary !== origin.summary
      || current.coverUrl !== origin.coverUrl
      || current.categoryId !== origin.categoryId
      || current.teacherId !== origin.teacherId
      || current.level !== origin.level
      || coverPending.value
})

const editable = computed(() => Boolean(detail.value && EDITABLE_STATUSES.includes(detail.value.status)))
const viewOnly = computed(() => route.query.view === '1')
/** 只读锁定：状态不可编辑或地址栏带 view=1 查看模式时禁用全部表单和章节操作。 */
const disabled = computed(() => !editable.value || viewOnly.value)

const lockReason = computed(() => {
  if (!detail.value) {
    return ''
  }
  if (detail.value.status === 'PENDING') {
    return '审核中的课程已锁定，需先退回后才能编辑。'
  }
  if (detail.value.status === 'PUBLISHED') {
    return '已发布的课程已锁定，需先下架后才能编辑。'
  }
  if (viewOnly.value) {
    return '当前为只读查看模式，点击「编辑」后可修改课程内容。'
  }
  return ''
})

/** 返回目标：从审核工作区跳转过来时回到工作区，否则按课程当前状态回到对应列表页。 */
const backPath = computed(() => {
  const back = typeof route.query.back === 'string' ? route.query.back : ''
  if (back.startsWith('/catalog/')) {
    return back
  }
  const status = detail.value?.status
  if (status === 'PUBLISHED') {
    return '/catalog/published'
  }
  if (status === 'PENDING') {
    return '/catalog/pending'
  }
  if (status === 'REJECTED') {
    return '/catalog/rejected'
  }
  if (status === 'OFFLINE') {
    return '/catalog/offline'
  }
  return '/catalog/drafts'
})

const backLabel = computed(() =>
    typeof route.query.back === 'string' && route.query.back.startsWith('/catalog/') ? '返回审核工作区' : '返回列表')

/** 加载或刷新课程详情；initial 为 true 时展示整页加载与错误状态，否则保留现有内容只刷新数据。 */
let loadSeq = 0

async function fetchDetail(initial = false) {
  const seq = ++loadSeq
  if (initial) {
    loading.value = true
    loadError.value = ''
    loadStatus.value = undefined
  }
  try {
    const data = await getAdminCourse(courseId.value)
    if (seq !== loadSeq) {
      return
    }
    detail.value = data
    // 基本信息有未保存修改时只更新章节课时等详情字段，不覆盖用户正在编辑的表单内容。
    if (initial || !dirty.value) {
      const serverForm = toForm(data)
      form.value = {...serverForm}
      saved.value = {...serverForm}
    }
  } catch (cause) {
    if (seq !== loadSeq) {
      return
    }
    if (initial) {
      loadStatus.value = courseErrorStatus(cause)
      loadError.value = courseErrorMessage(cause, '课程详情加载失败，请稍后重试。')
    } else {
      notify.error('课程详情刷新失败：' + courseErrorMessage(cause))
    }
  } finally {
    if (initial && seq === loadSeq) {
      loading.value = false
    }
  }
}

/** 加载分类和教师下拉选项，接口失败时提示并保持空选项，不影响查看课程。 */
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
  void fetchDetail(true)
})

/** 保存基本信息：提交前做前端校验，保存成功更新快照并静默刷新详情中的更新时间等字段。 */
async function save() {
  if (saving.value || disabled.value) {
    return
  }
  if (!basicForm.value?.validate()) {
    return
  }
  const draft = form.value
  const payload: CoursePayload = {
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    coverUrl: draft.coverUrl.trim(),
    categoryId: draft.categoryId,
    teacherId: draft.teacherId,
    level: draft.level,
  }
  saving.value = true
  try {
    await updateAdminCourse(courseId.value, payload)
    form.value = {...payload}
    saved.value = {...payload}
    notify.success('已保存')
    try {
      const data = await getAdminCourse(courseId.value)
      detail.value = data
      if (!dirty.value) {
        const serverForm = toForm(data)
        form.value = {...serverForm}
        saved.value = {...serverForm}
      }
    } catch {
      // 保存已成功，详情刷新失败不影响当前已保存状态，下次进入页面会重新加载最新数据。
    }
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    saving.value = false
  }
}

/** 章节课时变更成功后刷新详情；未保存的基本信息草稿保持不变。 */
function onStructureChanged() {
  void fetchDetail(false)
}

/** 从只读查看模式切换到可编辑模式，去掉地址栏中的 view 参数并保留审核工作区返回参数。 */
function enterEdit() {
  const query = {...route.query}
  delete query.view
  void router.replace({path: route.path, query})
}

/** 审核记录弹窗与提交、免审发布的操作状态。 */
const historyDialog = ref<InstanceType<typeof ReviewHistoryDialog>>()
const actionBusy = ref('')

function openHistory() {
  const data = detail.value
  if (!data) {
    return
  }
  void historyDialog.value?.open(courseId.value, data.title)
}

/** 提交审核：要求先保存基本信息，确认后课程锁定并进入待审批列表，成功后刷新详情展示新状态。 */
async function submitReview() {
  const data = detail.value
  if (!data || actionBusy.value || saving.value) {
    return
  }
  if (dirty.value) {
    notify.error('有未保存的修改，请先保存后再提交审核')
    return
  }
  const confirmed = await confirmAction({
    title: '提交审核',
    message: `确定将《${data.title}》提交审核吗？`,
    hint: '提交后课程将被锁定并进入待审批列表，审核期间不可编辑；审核通过后自动发布。',
    confirmText: '提交审核',
    tone: 'primary',
    icon: ClipboardCheck,
  })
  if (!confirmed) {
    return
  }
  actionBusy.value = 'submit'
  try {
    const result = await submitCourseReview(courseId.value)
    notify.success(`已提交审核（第 ${result.roundNo} 轮 · ${policyLabel(result.policy)}）`)
    await fetchDetail(false)
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    actionBusy.value = ''
  }
}

/** 免审发布：受审核设置开关控制，填写发布理由后跳过审核直接发布课程。 */
async function publishDirect() {
  const data = detail.value
  if (!data || actionBusy.value || saving.value) {
    return
  }
  if (dirty.value) {
    notify.error('有未保存的修改，请先保存后再发布')
    return
  }
  const reason = await confirmWithInput({
    title: '免审发布',
    message: `确定免审发布《${data.title}》吗？`,
    hint: '免审发布将跳过审核队列，课程立即对学员可见；发布理由会记入审核记录。',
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
  actionBusy.value = 'publish'
  try {
    await publishCourseDirect(courseId.value, reason)
    notify.success('已免审发布，课程已发布并对学员可见')
    await fetchDetail(false)
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    actionBusy.value = ''
  }
}

// 基本信息有未保存修改时，离开页面前弹确认框，避免静默丢失。
onBeforeRouteLeave(async () => {
  if (saving.value || !dirty.value) {
    return true
  }
  return await confirmAction({
    title: '未保存的修改',
    message: '当前有未保存的课程基本信息修改，确定离开本页吗？',
    hint: '离开后未保存的修改将会丢失，已保存的章节课时不受影响。',
    confirmText: '离开',
    cancelText: '继续编辑',
    tone: 'warning',
    icon: TriangleAlert,
  })
})

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (!dirty.value || saving.value) {
    return
  }
  event.preventDefault()
  event.returnValue = ''
}

onMounted(() => {
  window.addEventListener('beforeunload', onBeforeUnload)
})

onUnmounted(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
})
</script>

<template>
  <section class="editor">
    <div class="editor-head">
      <RouterLink class="back" :to="backPath">
        <ArrowLeft :size="16" aria-hidden="true"/>
        {{ backLabel }}
      </RouterLink>
      <template v-if="detail">
        <div class="title-block">
          <h1>{{ detail.title }}</h1>
          <span class="status-tag" :class="'tone-' + statusMeta(detail.status).tone">
            {{ statusMeta(detail.status).label }}
          </span>
        </div>
        <div class="head-actions">
          <span v-if="dirty && !disabled" class="dirty-tip">有未保存的修改</span>
          <button type="button" class="ghost" @click="openHistory">
            <History :size="15" aria-hidden="true"/>
            审批路径
          </button>
          <button v-if="viewOnly && editable" type="button" class="ghost" @click="enterEdit">
            <PencilLine :size="15" aria-hidden="true"/>
            编辑
          </button>
          <template v-if="editable && !viewOnly">
            <button v-if="allowDirectPublish" type="button" class="ghost" :disabled="!!actionBusy || saving || dirty"
                    :title="dirty ? '请先保存修改后再免审发布' : '免审直接发布，不进入审核队列'" @click="publishDirect">
              <Send :size="15" aria-hidden="true"/>
              {{ actionBusy === 'publish' ? '发布中…' : '免审发布' }}
            </button>
            <button type="button" class="submit-review" :disabled="!!actionBusy || saving || dirty"
                    :title="dirty ? '请先保存修改后再提交审核' : '提交后课程锁定并进入待审批列表'"
                    @click="submitReview">
              <ClipboardCheck :size="15" aria-hidden="true"/>
              {{ actionBusy === 'submit' ? '提交中…' : '提交审核' }}
            </button>
          </template>
          <button type="button" class="save" :disabled="disabled || saving || !!actionBusy || !dirty" @click="save">
            <Save :size="15" aria-hidden="true"/>
            {{ saving ? '保存中…' : '保存' }}
          </button>
        </div>
      </template>
    </div>

    <div v-if="loading" class="pane state-pane">
      <p>正在加载课程详情…</p>
    </div>
    <div v-else-if="loadError" class="pane state-pane">
      <AlertCircle :size="30" aria-hidden="true"/>
      <h2>{{ loadStatus === 404 ? '课程不存在' : '课程加载失败' }}</h2>
      <p>{{ loadStatus === 404 ? '该课程可能已被删除或课程编号有误。' : loadError }}</p>
      <div class="state-actions">
        <button v-if="loadStatus !== 404" type="button" class="ghost" @click="fetchDetail(true)">
          重新加载
        </button>
        <RouterLink class="ghost" :to="backPath">返回课程列表</RouterLink>
      </div>
    </div>
    <template v-else-if="detail">
      <p v-if="lockReason" class="lock-tip" :class="{ readonly: !editable }">
        <Lock :size="15" aria-hidden="true"/>
        {{ lockReason }}
      </p>
      <section class="pane editor-pane">
        <div class="pane-head">
          <h2>基本信息</h2>
          <small>创建于 {{ formatDateTime(detail.createdTime) }} · 最近更新 {{ formatDateTime(detail.updatedTime)
            }}</small>
        </div>
        <div v-if="detail.reviewReason && detail.status === 'REJECTED'" class="reject-note" role="note">
          <AlertCircle :size="16" aria-hidden="true"/>
          <div>
            <b>上次退回原因</b>
            <p>{{ detail.reviewReason }}</p>
            <button type="button" class="reject-more" @click="openHistory">查看完整审批路径</button>
          </div>
        </div>
        <CourseBasicForm ref="basicForm" v-model="form" :categories="categories" :teachers="teachers"
                         :disabled="disabled" @pending-cover-change="coverPending = $event"/>
      </section>
      <section class="pane editor-pane">
        <ChapterLessonEditor :course-id="courseId" :chapters="detail.chapters" :disabled="disabled"
                             @changed="onStructureChanged"/>
      </section>
    </template>

    <ReviewHistoryDialog ref="historyDialog"/>
  </section>
</template>

<style scoped>
.editor-head {
  position: sticky;
  top: 10px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
  padding: 10px 14px;
  border-radius: 22px;
  border: 1px solid #ffffffcf;
  background: #fff9f1e6;
  backdrop-filter: blur(24px);
  box-shadow: inset 0 1px 1px #ffffff8c, 0 10px 30px #35200d12;
}

.back {
  gap: 6px;
  padding: 8px 14px;
  border-radius: 20px;
  border: 1px solid #e2c8b3b3;
  background: #ffffffb8;
  font-size: 13px;
  white-space: nowrap;
}

.back:hover {
  background: #fff;
  border-color: #d6b399;
}

.title-block {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1 1 220px;
}

.title-block h1 {
  font-size: clamp(19px, 1.7vw, 26px);
  font-weight: 600;
  letter-spacing: -.02em;
  overflow-wrap: anywhere;
}

.head-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.dirty-tip {
  padding: 4px 10px;
  border-radius: 999px;
  background: #fff0d8;
  color: #a3541f;
  font-size: 12px;
  white-space: nowrap;
}

.ghost {
  gap: 6px;
  padding: 9px 16px;
  border-radius: 22px;
  border: 1px solid #e2c8b3b3;
  background: #ffffffb8;
  font-size: 13px;
  color: inherit;
  white-space: nowrap;
}

.ghost:hover {
  background: #fff;
  border-color: #d6b399;
}

.save {
  gap: 6px;
  padding: 9px 18px;
  border-radius: 22px;
  color: white;
  background: var(--action);
  font-size: 13px;
  white-space: nowrap;
}

.save:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.submit-review {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 16px;
  border-radius: 22px;
  border: 1px solid #f0b89a;
  background: #fff1e6;
  color: var(--brand);
  font-size: 13px;
  white-space: nowrap;
}

.submit-review:hover:not(:disabled) {
  border-color: #e2a57f;
  background: #ffe6d4;
}

.submit-review:disabled {
  opacity: .5;
  cursor: not-allowed;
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

.lock-tip {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  padding: 10px 14px;
  border-radius: 16px;
  border: 1px solid #ffe3cd;
  background: #fff1e4c9;
  color: #6b4a33;
  font-size: 13px;
}

.lock-tip.readonly {
  border-color: #eadfd5;
  background: #f6f0ea;
  color: #5b534c;
}

.lock-tip svg {
  flex: none;
}

.editor-pane {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.editor-pane + .editor-pane {
  margin-top: 14px;
}

.pane-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.reject-note {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 11px 14px;
  border: 1px solid #f4c7b9;
  border-radius: 14px;
  background: #ffe9e2b8;
  color: #8a3420;
  font-size: 12.5px;
  line-height: 1.65;
}

.reject-note > svg {
  flex: none;
  margin-top: 2px;
}

.reject-note b {
  display: block;
  font-size: 12.5px;
  font-weight: 650;
  margin-bottom: 2px;
}

.reject-note p {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.reject-more {
  margin-top: 6px;
  padding: 4px 10px;
  border: 1px solid #eab8a8;
  border-radius: 999px;
  background: #fffaf7;
  color: #8a3420;
  font-size: 12px;
}

.reject-more:hover {
  background: #fff;
  border-color: #dc9c88;
}

.state-pane {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding-block: 8vh;
  text-align: center;
  color: var(--muted);
  font-size: 13px;
}

.state-pane > svg {
  color: #b8a596;
}

.state-pane h2 {
  font-size: 19px;
  color: #3a322d;
}

.state-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 6px;
}

@media (max-width: 700px) {
  .editor-head {
    position: static;
  }

  .head-actions {
    margin-left: 0;
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
