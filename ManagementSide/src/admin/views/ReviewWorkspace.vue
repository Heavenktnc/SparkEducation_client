<script setup lang="ts">
import {computed, nextTick, onMounted, reactive, ref} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FilePenLine,
  History,
  Link2,
  ListChecks,
  Lock,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  TriangleAlert,
  Undo2,
  UserCheck,
  UserPlus,
  X,
  XCircle
} from 'lucide-vue-next'
import GlassSelect from '../GlassSelect.vue'
import ReviewHistoryTimeline from '../course/ReviewHistoryTimeline.vue'
import {notify} from '@/utils/notify'
import {confirmAction} from '@/admin/confirm'
import {formatDateTime, formatDuration, lessonTypeLabels, levelLabel} from '../course/courseMeta'
import {
  checklistResultLabel,
  checklistResultTone,
  policyLabel,
  reasonCodeLabel,
  rejectQuickPhrases,
  severityLabel,
  stageLabel,
  taskStatusMeta
} from '../course/reviewMeta'
import {
  assignReviewTask,
  claimReviewTask,
  getReviewSettings,
  getReviewTask,
  reviewErrorMessage,
  reviewErrorStatus,
  submitReviewDecision,
  withdrawReviewTask,
  type ChecklistTemplateItem,
  type ReviewChecklistAnswer,
  type ReviewChecklistInput,
  type ReviewIssueInput,
  type ReviewLinkCheck,
  type ReviewPrecheckStats,
  type ReviewSettings,
  type ReviewSeverity,
  type ReviewTaskDetail
} from '@/api/adminReviews'

/** 检查项可选的三种结论及文案。 */
const RESULT_OPTIONS: { value: ReviewChecklistAnswer; label: string }[] = [
  {value: 'PASS', label: '通过'},
  {value: 'FAIL', label: '不通过'},
  {value: 'NA', label: '不适用'},
]

/** 自定义问题项的级别选项。 */
const SEVERITY_OPTIONS: { value: ReviewSeverity; label: string }[] = [
  {value: 'BLOCKER', label: '必改（阻止通过）'},
  {value: 'SUGGESTION', label: '建议（不阻止通过）'},
]

/** 本轮差异类型编码到中文文案的映射。 */
const DIFF_TYPE_LABELS: Record<string, string> = {
  BASIC: '基本信息',
  CHAPTER_ADDED: '新增章节',
  CHAPTER_REMOVED: '删除章节',
  CHAPTER_CHANGED: '章节变更',
  LESSON_ADDED: '新增课时',
  LESSON_REMOVED: '删除课时',
  LESSON_CHANGED: '课时变更',
}

/** 预检统计的默认占位，加载完成前避免模板空值判断。 */
const EMPTY_STATS: ReviewPrecheckStats = {
  chapterCount: 0,
  lessonCount: 0,
  emptyChapterCount: 0,
  lessonWithoutUrl: 0,
  coverMissing: false,
  summaryLength: 0,
  totalDurationSeconds: 0,
  freePreviewCount: 0,
}

/** 单个检查项的填写状态：结论可为空表示尚未选择，说明仅在不通过时提交。 */
interface ChecklistEntry {
  result: '' | ReviewChecklistAnswer
  note: string
}

const route = useRoute()
const router = useRouter()
const taskId = computed(() => String(route.params.taskId ?? ''))

const detail = ref<ReviewTaskDetail | null>(null)
const loading = ref(true)
const refreshing = ref(false)
const loadError = ref('')
const loadStatus = ref<number>()

/** 当前正在提交的动作，非空时禁用全部写操作按钮。 */
const busy = ref('')
/** 右侧审核面板内展示的错误提示；409 冲突时同时展示刷新入口。 */
const actionError = ref('')
const actionConflict = ref(false)

/** 检查项填写、已解决必改项、自定义问题项与退回表单状态。 */
const checklist = ref<Record<string, ChecklistEntry>>({})
const resolvedIds = ref<string[]>([])
const customIssues = ref<ReviewIssueInput[]>([])
const newIssue = reactive<{ checkCode: string; severity: ReviewSeverity; comment: string }>({
  checkCode: '',
  severity: 'BLOCKER',
  comment: '',
})
const rejectReasons = ref<string[]>([])
const rejectOpinion = ref('')
const approveOpinion = ref('')

/** 指派/转交弹窗与可选审核人名单。 */
const assignOpen = ref(false)
const assignTarget = ref('')
const assignError = ref('')
const assignSettings = ref<ReviewSettings | null>(null)
const assignDialog = ref<HTMLDialogElement>()

let loadSeq = 0

/** 把检查项状态重置为模板默认值，并清空问题项、退回与通过表单。 */
function resetReviewForm(template: ChecklistTemplateItem[]) {
  const next: Record<string, ChecklistEntry> = {}
  for (const item of template) {
    next[item.code] = {result: '', note: ''}
  }
  checklist.value = next
  resolvedIds.value = []
  customIssues.value = []
  newIssue.checkCode = ''
  newIssue.severity = 'BLOCKER'
  newIssue.comment = ''
  rejectReasons.value = []
  rejectOpinion.value = ''
  approveOpinion.value = ''
  assignOpen.value = false
  assignTarget.value = ''
  assignError.value = ''
  if (assignDialog.value?.open) {
    assignDialog.value.close()
  }
  actionError.value = ''
  actionConflict.value = false
}

/** 加载审核任务详情；initial 为 true 时展示整页加载与错误状态并初始化审核表单。 */
async function load(initial = false) {
  const seq = ++loadSeq
  if (initial) {
    loading.value = true
    loadError.value = ''
    loadStatus.value = undefined
  }
  try {
    const data = await getReviewTask(taskId.value)
    if (seq !== loadSeq) {
      return
    }
    detail.value = data
    if (initial || !Object.keys(checklist.value).length) {
      resetReviewForm(data.checklistTemplate)
    }
  } catch (cause) {
    if (seq !== loadSeq) {
      return
    }
    if (initial) {
      loadStatus.value = reviewErrorStatus(cause)
      loadError.value = reviewErrorMessage(cause, '审核任务加载失败，请稍后重试。')
    } else {
      notify.error('审核任务刷新失败：' + reviewErrorMessage(cause))
    }
  } finally {
    if (initial && seq === loadSeq) {
      loading.value = false
    }
  }
}

/** 读取审核设置中的管理员候选与可审核名单，用于指派/转交选择。 */
async function loadAssignSettings() {
  assignError.value = ''
  try {
    assignSettings.value = await getReviewSettings()
  } catch {
    assignSettings.value = null
  }
}

onMounted(() => {
  void load(true)
  void loadAssignSettings()
})

/** 顶部刷新按钮：保留已填写的表单内容，只拉取最新任务状态、预检与历史。 */
async function refresh() {
  if (refreshing.value) {
    return
  }
  refreshing.value = true
  actionError.value = ''
  actionConflict.value = false
  try {
    await load(false)
  } finally {
    refreshing.value = false
  }
}

const template = computed(() => detail.value?.checklistTemplate ?? [])
const requiredItems = computed(() => template.value.filter(item => item.required))
const optionalItems = computed(() => template.value.filter(item => !item.required))
const checkGroups = computed(() => [
  {key: 'required', title: '必查项（全部需要给出结论）', items: requiredItems.value},
  {key: 'optional', title: '建议项（可选，标记不通过会生成建议问题项）', items: optionalItems.value},
])
const stats = computed(() => detail.value?.precheck.stats ?? EMPTY_STATS)
const openIssues = computed(() => detail.value?.openIssues ?? [])
const isActive = computed(() => {
  const status = detail.value?.status
  return status === 'PENDING' || status === 'IN_REVIEW' || status === 'WAITING_FINAL'
})

/** 当前是否可提交审核结论：仅已认领的审核中任务且当前账号有资格时为 true。 */
const canReview = computed(() => detail.value?.canReview === true)

/** 未给出结论的必查项，用于计数与快捷勾选。 */
const unansweredRequired = computed(() => requiredItems.value.filter(item => !checklist.value[item.code]?.result))
const answeredRequiredCount = computed(() => requiredItems.value.length - unansweredRequired.value.length)

/** 已标记不通过的检查项，退回时会自动生成问题项。 */
const failItems = computed(() => template.value.filter(item => checklist.value[item.code]?.result === 'FAIL'))

/** 尚未确认解决的必改问题项，通过前必须全部勾选。 */
const unresolvedBlockers = computed(() =>
    openIssues.value.filter(issue => issue.severity === 'BLOCKER' && !resolvedIds.value.includes(issue.issueId)))

/** 退回时将生成的问题项数量预估：自定义问题项 + 未被同编码自定义项覆盖的不通过检查项。 */
const rejectEstimate = computed(() => {
  const covered = new Set(customIssues.value.map(item => item.checkCode))
  const autoItems = failItems.value.filter(item => !covered.has(item.code))
  const autoBlockers = autoItems.filter(item => item.severity === 'BLOCKER').length
  const customBlockers = customIssues.value.filter(item => item.severity === 'BLOCKER').length
  return {
    autoCount: autoItems.length,
    blockerCount: autoBlockers + customBlockers,
    issueCount: autoItems.length + customIssues.value.length,
  }
})

/** 通过按钮与确认框文案：双审区分初审与终审。 */
const approveLabel = computed(() => {
  const task = detail.value
  if (!task) {
    return '通过'
  }
  if (task.policy === 'DOUBLE' && task.stage === 'FIRST') {
    return '通过初审'
  }
  if (task.policy === 'DOUBLE' && task.stage === 'FINAL') {
    return '终审通过并发布'
  }
  return '通过并发布'
})

/** 只读模式提示语：说明为何不能提交审核结论。 */
const modeNotice = computed(() => {
  const task = detail.value
  if (!task || task.canReview) {
    return ''
  }
  if (!isActive.value) {
    return `任务状态为「${taskStatusMeta(task.status).label}」，以下内容仅供查看。`
  }
  if (task.status === 'IN_REVIEW' && task.assigneeName) {
    return `该课程已被 ${task.assigneeName} 认领，当前为只读查看；如需处理请联系审核人或重新指派。`
  }
  if (task.canClaim) {
    return task.stage === 'FINAL'
        ? '初审已通过，任务等待认领终审；认领后即可填写检查清单并提交终审结论。'
        : '任务等待认领；认领后即可填写检查清单并提交审核结论。'
  }
  return '当前账号没有该任务的审核权限（不在可审核管理员名单内，或触发了回避规则）。'
})

/** 指派/转交候选人：有审核员名单时只保留名单内管理员，并排除当前审核人。 */
const assignOptions = computed(() => {
  const options: { label: string; value: string }[] = [{label: '请选择可审核管理员', value: ''}]
  const settings = assignSettings.value
  if (!settings) {
    return options
  }
  const allowed = settings.reviewerUserIds.length ? new Set(settings.reviewerUserIds) : null
  for (const user of settings.adminCandidates) {
    if (allowed && !allowed.has(user.userId)) {
      continue
    }
    if (user.userId === detail.value?.assigneeId) {
      continue
    }
    options.push({label: `${user.displayName}（${user.account}）`, value: user.userId})
  }
  return options
})

/** 自定义问题项的检查项下拉选项。 */
const issueCodeOptions = computed(() => {
  const options: { label: string; value: string }[] = [{label: '选择检查项', value: ''}]
  for (const item of template.value) {
    options.push({label: item.label, value: item.code})
  }
  return options
})

/** 读取某检查项当前的结论，未初始化时返回空。 */
function resultOf(code: string): '' | ReviewChecklistAnswer {
  return checklist.value[code]?.result ?? ''
}

/** 选择检查项结论；同时清除上一次错误提示。 */
function setResult(code: string, result: ReviewChecklistAnswer) {
  if (!checklist.value[code]) {
    checklist.value[code] = {result: '', note: ''}
  }
  checklist.value[code].result = result
  actionError.value = ''
  actionConflict.value = false
}

/** 把尚未选择的必查项全部设为通过，已选择的不覆盖。 */
function quickPassRequired() {
  for (const item of requiredItems.value) {
    if (!checklist.value[item.code]?.result) {
      setResult(item.code, 'PASS')
    }
  }
}

/** 勾选或取消某个待处理问题项的「已解决」状态。 */
function toggleResolved(issueId: string) {
  const index = resolvedIds.value.indexOf(issueId)
  if (index >= 0) {
    resolvedIds.value.splice(index, 1)
  } else {
    resolvedIds.value.push(issueId)
  }
}

/** 把全部必改问题项一键标记为已解决。 */
function resolveAllBlockers() {
  for (const issue of openIssues.value) {
    if (issue.severity === 'BLOCKER' && !resolvedIds.value.includes(issue.issueId)) {
      resolvedIds.value.push(issue.issueId)
    }
  }
}

/** 根据编码取检查项中文名，找不到时原样返回编码。 */
function codeLabel(code: string): string {
  return template.value.find(item => item.code === code)?.label ?? code
}

/** 根据原因码取中文文案，优先使用后端下发的选项。 */
function reasonLabel(code: string): string {
  return detail.value?.reasonCodes.find(item => item.code === code)?.label ?? reasonCodeLabel(code)
}

/** 差异类型编码转中文标签。 */
function diffTypeLabel(type: string): string {
  return DIFF_TYPE_LABELS[type] ?? type
}

/** 课时内容类型文案，未知值原样展示。 */
function lessonTypeLabel(type: string): string {
  return lessonTypeLabels[type as keyof typeof lessonTypeLabels] ?? type ?? '未知类型'
}

/** 外链检测结果标签色调。 */
function linkTone(item: ReviewLinkCheck): string {
  if (item.reachable === true) {
    return 'tone-success'
  }
  if (item.reachable === false) {
    return 'tone-danger'
  }
  return 'tone-neutral'
}

/** 外链检测结果文案。 */
function linkLabel(item: ReviewLinkCheck): string {
  if (item.reachable === true) {
    return '可访问'
  }
  if (item.reachable === false) {
    return '无法访问'
  }
  return '未检测'
}

/** 校验并组装检查项提交数据：必查项必须全部有结论，不通过项必须填写说明。 */
function buildChecklist(): { payload: ReviewChecklistInput[]; error: string } {
  const missing = unansweredRequired.value.map(item => item.label)
  if (missing.length) {
    return {payload: [], error: `必查项未全部给出结论：${missing.join('、')}`}
  }
  const payload: ReviewChecklistInput[] = []
  for (const item of template.value) {
    const entry = checklist.value[item.code]
    if (!entry?.result) {
      continue
    }
    if (entry.result === 'FAIL') {
      const note = entry.note.trim()
      if (!note) {
        return {payload: [], error: `不通过的检查项必须填写说明：${item.label}`}
      }
      if (note.length > 500) {
        return {payload: [], error: `检查项说明不能超过 500 个字符：${item.label}`}
      }
      payload.push({code: item.code, result: 'FAIL', note})
    } else {
      payload.push({code: item.code, result: entry.result})
    }
  }
  return {payload, error: ''}
}

/** 记录操作失败原因，409 时标记可刷新以便展示快捷刷新按钮。 */
function handleActionError(cause: unknown) {
  actionError.value = reviewErrorMessage(cause)
  actionConflict.value = reviewErrorStatus(cause) === 409
}

/** 认领待认领或待终审任务，成功后刷新详情进入可审核状态。 */
async function doClaim() {
  if (busy.value || !detail.value) {
    return
  }
  busy.value = 'claim'
  actionError.value = ''
  actionConflict.value = false
  try {
    await claimReviewTask(taskId.value)
    notify.success('已认领任务，开始审核')
    await load(false)
  } catch (cause) {
    handleActionError(cause)
  } finally {
    busy.value = ''
  }
}

/** 打开指派/转交弹窗；审核人名单尚未加载时按需拉取。 */
async function openAssign() {
  if (busy.value || !detail.value) {
    return
  }
  assignTarget.value = ''
  assignError.value = ''
  assignOpen.value = true
  if (!assignSettings.value) {
    void loadAssignSettings()
  }
  await nextTick()
  if (assignDialog.value && !assignDialog.value.open) {
    assignDialog.value.showModal()
  }
}

/** 关闭指派/转交弹窗并清空选择；提交中忽略取消操作。 */
function closeAssign(force = false) {
  if (!force && busy.value === 'assign') {
    return
  }
  assignOpen.value = false
  assignTarget.value = ''
  assignError.value = ''
  if (assignDialog.value?.open) {
    assignDialog.value.close()
  }
}

/** 点击弹窗外的遮罩区域关闭弹窗。 */
function onAssignBackdrop(event: MouseEvent) {
  if (event.target === assignDialog.value) {
    closeAssign()
  }
}

/** 按 Esc 关闭弹窗：提交中阻止关闭，其余情况同步清理内部状态。 */
function onAssignCancel(event: Event) {
  if (busy.value === 'assign') {
    event.preventDefault()
    return
  }
  assignOpen.value = false
  assignTarget.value = ''
  assignError.value = ''
}

/** 指派或转交任务给所选管理员，成功后刷新详情更新审核人。 */
async function doAssign() {
  if (busy.value || !detail.value) {
    return
  }
  if (!assignTarget.value) {
    assignError.value = '请选择审核人'
    return
  }
  const transfer = Boolean(detail.value.assigneeId)
  busy.value = 'assign'
  assignError.value = ''
  actionError.value = ''
  actionConflict.value = false
  try {
    await assignReviewTask(taskId.value, assignTarget.value)
    notify.success(transfer ? '已转交任务' : '已指派任务')
    closeAssign(true)
    await load(false)
  } catch (cause) {
    if (reviewErrorStatus(cause) === 409) {
      closeAssign(true)
      handleActionError(cause)
    } else {
      assignError.value = reviewErrorMessage(cause, '指派失败，请稍后重试。')
    }
  } finally {
    busy.value = ''
  }
}

/** 撤回提交：仅未被认领的待认领任务可撤回，成功后返回待审批列表。 */
async function doWithdraw() {
  const task = detail.value
  if (!task || busy.value) {
    return
  }
  const confirmed = await confirmAction({
    title: '撤回提交',
    message: `确定撤回《${task.course.title}》的审核提交吗？`,
    hint: '撤回后课程将恢复到提交前的状态，可以继续编辑后重新提交审核。',
    confirmText: '撤回提交',
    cancelText: '不撤回',
    tone: 'warning',
    icon: Undo2,
  })
  if (!confirmed) {
    return
  }
  busy.value = 'withdraw'
  actionError.value = ''
  actionConflict.value = false
  try {
    await withdrawReviewTask(taskId.value)
    notify.success('已撤回提交，课程已恢复为可编辑状态')
    await router.push('/catalog/pending')
  } catch (cause) {
    handleActionError(cause)
  } finally {
    busy.value = ''
  }
}

/** 通过审核：校验检查清单与必改问题项，确认后提交；双审初审进入待终审，其余情况发布课程。 */
async function doApprove() {
  const task = detail.value
  if (!task || busy.value) {
    return
  }
  actionError.value = ''
  actionConflict.value = false
  const built = buildChecklist()
  if (built.error) {
    actionError.value = built.error
    return
  }
  const blockerCount = unresolvedBlockers.value.length
  if (blockerCount > 0) {
    actionError.value = `还有 ${blockerCount} 项必改问题未解决，请先在「待处理问题项」中勾选已解决，或选择退回修改`
    return
  }
  const doubleFirst = task.policy === 'DOUBLE' && task.stage === 'FIRST'
  const confirmed = await confirmAction({
    title: doubleFirst ? '通过初审' : '审核通过',
    message: doubleFirst
        ? `确定通过《${task.course.title}》的初审吗？`
        : `确定通过《${task.course.title}》的审核并发布吗？`,
    hint: doubleFirst
        ? '初审通过后任务进入待终审，将由另一名管理员进行终审，课程仍保持待审核状态。'
        : '通过后课程立即发布并对学员可见，剩余未处理的建议项会自动标记为已接受。',
    confirmText: doubleFirst ? '通过初审' : '通过并发布',
    tone: 'primary',
    icon: CheckCircle2,
  })
  if (!confirmed) {
    return
  }
  busy.value = 'approve'
  try {
    const result = await submitReviewDecision(taskId.value, {
      decision: 'APPROVE',
      checklist: built.payload,
      resolvedIssueIds: resolvedIds.value.length ? [...resolvedIds.value] : undefined,
      opinion: approveOpinion.value.trim() || undefined,
    })
    if (result.status === 'WAITING_FINAL') {
      notify.success('初审已通过，等待终审')
    } else {
      notify.success('审核通过，课程已发布')
    }
    await router.push('/catalog/pending')
  } catch (cause) {
    handleActionError(cause)
  } finally {
    busy.value = ''
  }
}

/** 切换退回原因码的选中状态。 */
function toggleReason(code: string) {
  const index = rejectReasons.value.indexOf(code)
  if (index >= 0) {
    rejectReasons.value.splice(index, 1)
  } else {
    rejectReasons.value.push(code)
  }
  actionError.value = ''
  actionConflict.value = false
}

/** 把常用话术追加到退回说明，已包含时不重复追加。 */
function applyQuickPhrase(phrase: string) {
  const current = rejectOpinion.value.trim()
  if (current.includes(phrase)) {
    return
  }
  const next = current ? `${current}\n${phrase}` : phrase
  if (next.length > 1000) {
    notify.error('退回说明不能超过 1000 个字符')
    return
  }
  rejectOpinion.value = next
  actionError.value = ''
  actionConflict.value = false
}

/** 添加自定义问题项到待提交列表，评论为空时不添加。 */
function addIssue() {
  if (!newIssue.checkCode) {
    actionError.value = '请选择问题项所属的检查项'
    return
  }
  const comment = newIssue.comment.trim()
  if (!comment) {
    actionError.value = '请填写问题说明'
    return
  }
  if (comment.length > 500) {
    actionError.value = '问题说明不能超过 500 个字符'
    return
  }
  if (customIssues.value.length >= 30) {
    actionError.value = '自定义问题项最多添加 30 个'
    return
  }
  customIssues.value.push({checkCode: newIssue.checkCode, severity: newIssue.severity, comment})
  newIssue.comment = ''
  actionError.value = ''
  actionConflict.value = false
}

/** 从待提交列表移除一条自定义问题项。 */
function removeIssue(index: number) {
  customIssues.value.splice(index, 1)
}

/** 退回修改：校验原因码、说明、检查清单与必改项后二次确认，成功后返回待审批列表。 */
async function doReject() {
  const task = detail.value
  if (!task || busy.value) {
    return
  }
  actionError.value = ''
  actionConflict.value = false
  const built = buildChecklist()
  if (built.error) {
    actionError.value = built.error
    return
  }
  const opinion = rejectOpinion.value.trim()
  if (!rejectReasons.value.length) {
    actionError.value = '请至少选择一个退回原因'
    return
  }
  if (!opinion) {
    actionError.value = '请填写退回说明'
    return
  }
  if (opinion.length > 1000) {
    actionError.value = '退回说明不能超过 1000 个字符'
    return
  }
  const estimate = rejectEstimate.value
  if (estimate.blockerCount === 0) {
    actionError.value = '退回时至少需要一项必查项标记为不通过，或至少添加一个必改问题项'
    return
  }
  const reasonText = rejectReasons.value.map(reasonLabel).join('、')
  const confirmed = await confirmAction({
    title: '退回修改',
    message: `确定退回《${task.course.title}》吗？`,
    hint: `退回原因：${reasonText}。将生成 ${estimate.issueCount} 个问题项，其中必改 ${estimate.blockerCount} 项；课程会进入「已退回」列表，提交人修改后可重新提交。`,
    confirmText: '退回修改',
    cancelText: '再检查一下',
    tone: 'warning',
    icon: Undo2,
  })
  if (!confirmed) {
    return
  }
  busy.value = 'reject'
  try {
    const result = await submitReviewDecision(taskId.value, {
      decision: 'REJECT',
      reasonCodes: [...rejectReasons.value],
      opinion,
      checklist: built.payload,
      issues: customIssues.value.length
          ? customIssues.value.map(item => ({...item}))
          : undefined,
    })
    notify.success(result.issueCount != null
        ? `已退回修改，生成 ${result.issueCount} 个问题项`
        : '已退回修改')
    await router.push('/catalog/pending')
  } catch (cause) {
    handleActionError(cause)
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <section class="workspace">
    <header class="ws-bar">
      <RouterLink class="back" to="/catalog/pending">
        <ArrowLeft :size="16" aria-hidden="true"/>
        返回待审批
      </RouterLink>
      <template v-if="detail">
        <div class="ws-title">
          <h1>{{ detail.course.title }}</h1>
          <div class="ws-tags">
            <span class="rv-tag plain">第 {{ detail.roundNo }} 轮</span>
            <span class="rv-tag plain">{{ policyLabel(detail.policy) }}</span>
            <span class="rv-tag plain">{{ stageLabel(detail.stage) }}</span>
            <span class="rv-tag" :class="'tone-' + taskStatusMeta(detail.status).tone">
              {{ taskStatusMeta(detail.status).label }}
            </span>
            <span v-if="detail.overdue" class="rv-tag tone-danger">已超时 {{ detail.overdueHours }} 小时</span>
          </div>
          <p class="ws-meta">
            提交人 {{ detail.submittedByName || '—' }} · 提交于 {{ formatDateTime(detail.submittedTime) }} ·
            截止 {{ formatDateTime(detail.dueTime) }}
          </p>
        </div>
        <div class="ws-actions">
          <span v-if="detail.assigneeName" class="assignee-chip">
            <UserCheck :size="14" aria-hidden="true"/>
            审核人 {{ detail.assigneeName }}
          </span>
          <span v-else-if="detail.canClaim" class="assignee-chip muted">待认领</span>
          <RouterLink class="ghost"
                      :to="{path: `/catalog/${detail.courseId}`, query: {view: '1', back: `/catalog/review/${detail.taskId}`}}">
            <BookOpen :size="14" aria-hidden="true"/>
            课程详情
          </RouterLink>
          <button type="button" class="ghost" :disabled="refreshing" @click="refresh">
            <RefreshCw :size="14" aria-hidden="true" :class="{spin: refreshing}"/>
            刷新
          </button>
          <button v-if="detail.canAssign" type="button" class="ghost" :disabled="!!busy || !isActive"
                  @click="openAssign">
            <UserPlus :size="14" aria-hidden="true"/>
            {{ detail.assigneeId ? '转交' : '指派' }}
          </button>
          <button v-if="detail.canWithdraw" type="button" class="ghost warn" :disabled="!!busy" @click="doWithdraw">
            <Undo2 :size="14" aria-hidden="true"/>
            {{ busy === 'withdraw' ? '撤回中…' : '撤回提交' }}
          </button>
          <button v-if="detail.canClaim" type="button" class="primary" :disabled="!!busy" @click="doClaim">
            <UserCheck :size="14" aria-hidden="true"/>
            {{ busy === 'claim' ? '认领中…' : detail.stage === 'FINAL' ? '认领并终审' : '认领任务' }}
          </button>
        </div>
      </template>
    </header>

    <div v-if="actionError" class="action-error" role="alert">
      <AlertCircle :size="16" aria-hidden="true"/>
      <span>{{ actionError }}</span>
      <button v-if="actionConflict" type="button" class="mini" @click="refresh">刷新任务</button>
    </div>

    <div v-if="loading" class="pane state-pane">
      <p>正在加载审核任务…</p>
    </div>
    <div v-else-if="loadError" class="pane state-pane">
      <AlertCircle :size="30" aria-hidden="true"/>
      <h2>{{ loadStatus === 404 ? '审核任务不存在' : '审核任务加载失败' }}</h2>
      <p>{{ loadStatus === 404 ? '该任务可能已被撤回或编号有误。' : loadError }}</p>
      <div class="state-actions">
        <button v-if="loadStatus !== 404" type="button" class="ghost" @click="load(true)">重新加载</button>
        <RouterLink class="ghost" to="/catalog/pending">返回待审批列表</RouterLink>
      </div>
    </div>

    <template v-else-if="detail">
      <p v-if="modeNotice" class="ws-notice">
        <Lock :size="15" aria-hidden="true"/>
        {{ modeNotice }}
      </p>

      <div class="ws-grid">
        <!-- 左栏：课程内容预览与本轮变更 -->
        <div class="ws-col">
          <section class="ws-card">
            <header class="card-head">
              <h2>
                <BookOpen :size="17" aria-hidden="true"/>
                课程内容
              </h2>
              <small>提交时快照</small>
            </header>
            <div class="course-top">
              <span class="cover">
                <img v-if="detail.course.coverUrl" :src="detail.course.coverUrl" alt="" loading="lazy"/>
                <BookOpen v-else :size="24" aria-hidden="true"/>
              </span>
              <div class="course-brief">
                <div class="brief-tags">
                  <span class="rv-tag plain">{{ detail.course.categoryName || '未分类' }}</span>
                  <span class="rv-tag plain">{{ levelLabel(detail.course.level) }}</span>
                  <span class="rv-tag plain">讲师 {{ detail.course.teacherName || '—' }}</span>
                </div>
                <p class="brief-summary">{{ detail.course.summary || '暂无课程简介' }}</p>
              </div>
            </div>
            <dl class="stat-row">
              <div>
                <dt>章节</dt>
                <dd>{{ detail.course.chapterCount }}</dd>
              </div>
              <div>
                <dt>课时</dt>
                <dd>{{ detail.course.lessonCount }}</dd>
              </div>
              <div>
                <dt>总时长</dt>
                <dd>{{ formatDuration(detail.course.totalDurationSeconds) }}</dd>
              </div>
              <div>
                <dt>创建时间</dt>
                <dd>{{ formatDateTime(detail.course.createdTime) }}</dd>
              </div>
            </dl>
            <p v-if="detail.course.reviewReason && detail.course.status === 'REJECTED'" class="reason-note">
              上次退回摘要：{{ detail.course.reviewReason }}
            </p>

            <div class="catalog">
              <h3>章节目录</h3>
              <p v-if="!detail.course.chapters.length" class="muted-line">该课程还没有章节。</p>
              <details v-for="(chapter, ci) in detail.course.chapters" :key="chapter.chapterId" class="chapter" open>
                <summary>
                  <span class="chap-no">第 {{ ci + 1 }} 章</span>
                  <b>{{ chapter.title }}</b>
                  <small>{{ chapter.lessons.length }} 课时</small>
                </summary>
                <ul v-if="chapter.lessons.length" class="lesson-list">
                  <li v-for="(lesson, li) in chapter.lessons" :key="lesson.lessonId" class="lesson-row">
                    <span class="lesson-no">{{ ci + 1 }}.{{ li + 1 }}</span>
                    <span class="lesson-info">
                      <b>{{ lesson.title }}</b>
                      <small>
                        <span class="rv-tag plain">{{ lessonTypeLabel(lesson.contentType) }}</span>
                        <span>{{ formatDuration(lesson.durationSeconds ?? 0) }}</span>
                        <span v-if="lesson.freePreview" class="free-tag">可试看</span>
                      </small>
                    </span>
                    <a v-if="lesson.contentUrl" class="lesson-link" :href="lesson.contentUrl" target="_blank"
                       rel="noopener noreferrer">
                      打开
                      <ExternalLink :size="12" aria-hidden="true"/>
                    </a>
                    <span v-else class="lesson-link missing">无地址</span>
                  </li>
                </ul>
                <p v-else class="muted-line empty-lessons">该章节下暂无课时。</p>
              </details>
            </div>
          </section>

          <section class="ws-card">
            <header class="card-head">
              <h2>
                <FilePenLine :size="17" aria-hidden="true"/>
                本轮变更
              </h2>
              <small>{{ detail.diff.firstSubmission ? '首次提交' : `对比第 ${detail.diff.baselineRound} 轮` }}</small>
            </header>
            <p v-if="detail.diff.firstSubmission" class="muted-line">这是首次提交，暂无上一轮版本可对比。</p>
            <template v-else>
              <p class="diff-summary">{{ detail.diff.summary || '本轮内容与上一轮一致' }}</p>
              <ul v-if="detail.diff.items.length" class="diff-list">
                <li v-for="(item, index) in detail.diff.items" :key="index" class="diff-item">
                  <span class="rv-tag plain">{{ diffTypeLabel(item.type) }}</span>
                  <b>{{ item.label }}</b>
                  <span class="diff-change">
                    <span class="before">{{ item.before || '（空）' }}</span>
                    <span class="arrow">→</span>
                    <span class="after">{{ item.after || '（空）' }}</span>
                  </span>
                </li>
              </ul>
            </template>
          </section>
        </div>

        <!-- 右栏：预检、外链检测与审核表单 -->
        <div class="ws-col">
          <section class="ws-card">
            <header class="card-head">
              <h2>
                <ShieldAlert :size="17" aria-hidden="true"/>
                提交预检
              </h2>
              <small>基于提交快照</small>
            </header>
            <ul v-if="detail.precheck.failures.length" class="issue-lines fail">
              <li v-for="(text, index) in detail.precheck.failures" :key="'f' + index">
                <XCircle :size="14" aria-hidden="true"/>
                <span>{{ text }}</span>
              </li>
            </ul>
            <ul v-if="detail.precheck.warnings.length" class="issue-lines warn">
              <li v-for="(text, index) in detail.precheck.warnings" :key="'w' + index">
                <TriangleAlert :size="14" aria-hidden="true"/>
                <span>{{ text }}</span>
              </li>
            </ul>
            <p v-if="!detail.precheck.failures.length && !detail.precheck.warnings.length" class="ok-line">
              <CheckCircle2 :size="15" aria-hidden="true"/>
              未发现阻断性问题或风险提示
            </p>
            <dl class="stat-grid">
              <div>
                <dt>章节 / 课时</dt>
                <dd>{{ stats.chapterCount }} / {{ stats.lessonCount }}</dd>
              </div>
              <div>
                <dt>空章节</dt>
                <dd>{{ stats.emptyChapterCount }}</dd>
              </div>
              <div>
                <dt>无地址课时</dt>
                <dd>{{ stats.lessonWithoutUrl }}</dd>
              </div>
              <div>
                <dt>封面</dt>
                <dd>{{ stats.coverMissing ? '缺失' : '已设置' }}</dd>
              </div>
              <div>
                <dt>简介字数</dt>
                <dd>{{ stats.summaryLength }}</dd>
              </div>
              <div>
                <dt>总时长</dt>
                <dd>{{ formatDuration(stats.totalDurationSeconds) }}</dd>
              </div>
              <div>
                <dt>试看课时</dt>
                <dd>{{ stats.freePreviewCount }}</dd>
              </div>
            </dl>
          </section>

          <section class="ws-card">
            <header class="card-head">
              <h2>
                <Link2 :size="17" aria-hidden="true"/>
                外链检测
              </h2>
              <small>实时检测最多 8 条</small>
            </header>
            <p v-if="!detail.linkCheck.length" class="muted-line">课程没有需要检测的 http(s) 内容地址。</p>
            <ul v-else class="link-list">
              <li v-for="item in detail.linkCheck" :key="item.lessonId" class="link-row">
                <span class="rv-tag" :class="linkTone(item)">{{ linkLabel(item) }}</span>
                <span class="link-body">
                  <b>{{ item.title }}</b>
                  <small>
                    {{ item.url }}<template v-if="item.status"> · HTTP {{ item.status }}</template>
                    <template v-if="item.message"> · {{ item.message }}</template>
                  </small>
                </span>
                <a class="lesson-link" :href="item.url" target="_blank" rel="noopener noreferrer"
                   aria-label="在新窗口打开内容地址">
                  <ExternalLink :size="12" aria-hidden="true"/>
                </a>
              </li>
            </ul>
          </section>

          <section v-if="detail.previousChecklist.length" class="ws-card">
            <header class="card-head">
              <h2>
                <History :size="17" aria-hidden="true"/>
                上轮检查结果
              </h2>
              <small>第 {{ detail.roundNo - 1 }} 轮</small>
            </header>
            <div class="prev-checklist">
              <div v-for="item in detail.previousChecklist" :key="item.code" class="prev-item">
                <span class="rv-tag plain" :class="'tone-' + checklistResultTone(item.result)">
                  {{ item.label || item.code }}：{{ checklistResultLabel(item.result) }}
                </span>
                <p v-if="item.note">{{ item.note }}</p>
              </div>
            </div>
          </section>

          <section class="ws-card review-card">
            <header class="card-head">
              <h2>
                <ListChecks :size="17" aria-hidden="true"/>
                审核结论
              </h2>
              <small v-if="canReview">必查项 {{ answeredRequiredCount }}/{{ requiredItems.length }} 已确认</small>
            </header>

            <template v-if="canReview">
              <div class="review-body">
                <!-- 待处理问题项 -->
                <div class="form-block">
                  <div class="block-head">
                    <h3>待处理问题项</h3>
                    <button v-if="unresolvedBlockers.length" type="button" class="mini" @click="resolveAllBlockers">
                      必改项全部标记已解决
                    </button>
                  </div>
                  <p v-if="!openIssues.length" class="muted-line">当前没有待处理的问题项。</p>
                  <ul v-else class="open-issue-list">
                    <li v-for="issue in openIssues" :key="issue.issueId" class="open-issue"
                        :class="{resolved: resolvedIds.includes(issue.issueId)}">
                      <label class="issue-check">
                        <input type="checkbox" :checked="resolvedIds.includes(issue.issueId)"
                               @change="toggleResolved(issue.issueId)"/>
                        <span class="issue-body">
                          <span class="issue-top">
                            <span class="rv-tag plain"
                                  :class="issue.severity === 'BLOCKER' ? 'tone-danger' : 'tone-warning'">
                              {{ severityLabel(issue.severity) }}
                            </span>
                            <b>{{ issue.checkCodeLabel || issue.checkCode }}</b>
                            <small>第 {{ issue.roundNo }} 轮提出</small>
                          </span>
                          <span class="issue-comment">{{ issue.comment }}</span>
                        </span>
                      </label>
                    </li>
                  </ul>
                  <p v-if="openIssues.length" class="block-hint">
                    通过前必须确认全部必改问题已解决；建议项未勾选的会在通过时自动标记为已接受。
                  </p>
                </div>

                <!-- 检查清单 -->
                <div class="form-block">
                  <div class="block-head">
                    <h3>检查清单</h3>
                    <button type="button" class="mini" :disabled="!unansweredRequired.length"
                            @click="quickPassRequired">
                      未填必查项设为通过
                    </button>
                  </div>
                  <div v-for="group in checkGroups" :key="group.key" class="check-group">
                    <span class="group-title">{{ group.title }}</span>
                    <div v-for="item in group.items" :key="item.code" class="check-item">
                      <div class="check-main">
                        <div class="check-text">
                          <b>{{ item.label }}</b>
                          <small>{{ item.description }}</small>
                        </div>
                        <div class="result-picker" role="group" :aria-label="item.label + ' 检查结论'">
                          <button v-for="option in RESULT_OPTIONS" :key="option.value" type="button" class="rv-chip"
                                  :class="['opt-' + option.value.toLowerCase(), {active: resultOf(item.code) === option.value}]"
                                  :aria-pressed="resultOf(item.code) === option.value"
                                  @click="setResult(item.code, option.value)">
                            {{ option.label }}
                          </button>
                        </div>
                      </div>
                      <textarea v-if="resultOf(item.code) === 'FAIL'" v-model="checklist[item.code].note" rows="2"
                                maxlength="500" placeholder="请说明不通过的具体问题，退回时会自动生成问题项（必填）"
                                @input="actionError = ''"></textarea>
                    </div>
                  </div>
                </div>

                <!-- 自定义问题项 -->
                <div class="form-block">
                  <div class="block-head">
                    <h3>自定义问题项</h3>
                    <small>仅在退回时生成，可补充清单之外的具体问题</small>
                  </div>
                  <ul v-if="customIssues.length" class="custom-issue-list">
                    <li v-for="(issue, index) in customIssues" :key="index">
                      <span class="rv-tag plain"
                            :class="issue.severity === 'BLOCKER' ? 'tone-danger' : 'tone-warning'">
                        {{ severityLabel(issue.severity) }}
                      </span>
                      <b>{{ codeLabel(issue.checkCode) }}</b>
                      <span>{{ issue.comment }}</span>
                      <button type="button" class="icon-x" aria-label="移除问题项" @click="removeIssue(index)">
                        <X :size="13" aria-hidden="true"/>
                      </button>
                    </li>
                  </ul>
                  <div class="issue-adder">
                    <div class="adder-select">
                      <GlassSelect v-model="newIssue.checkCode" label="问题项所属检查项" :options="issueCodeOptions"/>
                    </div>
                    <div class="adder-select">
                      <GlassSelect v-model="newIssue.severity" label="问题项级别" :options="SEVERITY_OPTIONS"/>
                    </div>
                    <input v-model="newIssue.comment" type="text" maxlength="500" placeholder="问题说明，最多 500 字"
                           @keydown.enter.prevent="addIssue" @input="actionError = ''"/>
                    <button type="button" class="mini solid" :disabled="!newIssue.checkCode || !newIssue.comment.trim()"
                            @click="addIssue">
                      <Plus :size="13" aria-hidden="true"/>
                      添加
                    </button>
                  </div>
                </div>

                <!-- 退回设置 -->
                <div class="form-block reject-block">
                  <div class="block-head">
                    <h3>退回设置</h3>
                    <small>选择退回修改时必填</small>
                  </div>
                  <div class="reason-chips" role="group" aria-label="退回原因">
                    <button v-for="option in detail.reasonCodes" :key="option.code" type="button" class="rv-chip"
                            :class="{active: rejectReasons.includes(option.code)}"
                            :aria-pressed="rejectReasons.includes(option.code)"
                            @click="toggleReason(option.code)">
                      {{ option.label }}
                    </button>
                  </div>
                  <div class="quick-phrases">
                    <span>快捷话术</span>
                    <button v-for="(phrase, index) in rejectQuickPhrases" :key="index" type="button" class="phrase"
                            @click="applyQuickPhrase(phrase)">
                      {{ phrase }}
                    </button>
                  </div>
                  <textarea v-model="rejectOpinion" rows="4" maxlength="1000"
                            placeholder="请填写退回说明，至少 1 个字，最多 1000 字；摘要与说明会展示给提交人。"
                            @input="actionError = ''"></textarea>
                  <span class="counter">{{ rejectOpinion.length }}/1000</span>
                </div>

                <!-- 通过意见 -->
                <div class="form-block">
                  <label class="field-label" for="approve-opinion">审核意见（通过时可选）</label>
                  <textarea id="approve-opinion" v-model="approveOpinion" rows="2" maxlength="500"
                            placeholder="可填写通过说明，会记录到审核历史中。" @input="actionError = ''"></textarea>
                </div>

                <div class="action-bar">
                  <button type="button" class="reject-btn" :disabled="!!busy" @click="doReject">
                    <Undo2 :size="15" aria-hidden="true"/>
                    {{ busy === 'reject' ? '退回中…' : '退回修改' }}
                  </button>
                  <button type="button" class="approve-btn" :disabled="!!busy" @click="doApprove">
                    <Send :size="15" aria-hidden="true"/>
                    {{ busy === 'approve' ? '提交中…' : approveLabel }}
                  </button>
                </div>
              </div>
            </template>
            <div v-else class="readonly-note">
              <Lock :size="16" aria-hidden="true"/>
              <span>{{ modeNotice || '当前不可提交审核结论。' }}</span>
            </div>
          </section>
        </div>
      </div>

      <section class="ws-card">
        <header class="card-head">
          <h2>
            <History :size="17" aria-hidden="true"/>
            审批路径
          </h2>
          <small>共 {{ detail.history.length }} 轮 · 从提交到发布的完整流程</small>
        </header>
        <ReviewHistoryTimeline :history="detail.history"/>
      </section>
    </template>

    <dialog v-if="detail" ref="assignDialog" class="assign-dialog" aria-labelledby="assign-dialog-title"
            @cancel="onAssignCancel" @click="onAssignBackdrop">
      <div class="assign-card">
        <header class="assign-head">
          <span class="assign-icon" aria-hidden="true">
            <UserPlus :size="18"/>
          </span>
          <div>
            <h2 id="assign-dialog-title">{{ detail.assigneeId ? '转交审核任务' : '指派审核任务' }}</h2>
            <p>
              {{ detail.assigneeId
              ? `当前审核人为 ${detail.assigneeName}，转交后由新的审核人继续处理。`
              : '选择一位可审核管理员来处理该审核任务。' }}
            </p>
          </div>
        </header>
        <div class="assign-body">
          <span class="assign-label">选择审核人</span>
          <div class="assign-field">
            <GlassSelect v-model="assignTarget" label="选择审核人" :options="assignOptions"
                         @update:model-value="assignError = ''"/>
          </div>
          <p v-if="!assignSettings" class="assign-hint">
            审核人名单加载失败，请点击「重新加载」。
            <button type="button" class="mini" @click="loadAssignSettings">
              <RefreshCw :size="12" aria-hidden="true"/>
              重新加载
            </button>
          </p>
          <p v-else-if="assignError" class="assign-error" role="alert">
            <AlertCircle :size="14" aria-hidden="true"/>
            {{ assignError }}
          </p>
          <p v-else class="assign-tip">名单来自「审核设置」中的可审核管理员，当前审核人不在列表中。</p>
        </div>
        <footer class="assign-actions">
          <button type="button" class="mini" :disabled="busy === 'assign'" @click="closeAssign()">取消</button>
          <button type="button" class="mini solid" :disabled="!!busy || !assignTarget" @click="doAssign">
            {{ busy === 'assign' ? '提交中…' : detail.assigneeId ? '确认转交' : '确认指派' }}
          </button>
        </footer>
      </div>
    </dialog>
  </section>
</template>

<style scoped>
.workspace {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

/* 顶部任务栏：与课程编辑页页头一致的暖色玻璃吸顶条。 */
.ws-bar {
  position: sticky;
  top: 10px;
  z-index: 3;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 16px;
  border: 1px solid #ffffffcf;
  border-radius: 22px;
  background: #fff9f1e6;
  -webkit-backdrop-filter: blur(24px);
  backdrop-filter: blur(24px);
  box-shadow: inset 0 1px 1px #ffffff8c, 0 10px 30px #35200d12;
}

.back {
  display: inline-flex;
  align-items: center;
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

.ws-title {
  flex: 1 1 280px;
  min-width: 0;
}

.ws-title h1 {
  font-size: clamp(19px, 1.7vw, 26px);
  font-weight: 600;
  letter-spacing: -.02em;
  overflow-wrap: anywhere;
}

.ws-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.ws-meta {
  margin: 6px 0 0;
  font-size: 12px;
  color: #7a6b5f;
  line-height: 1.55;
}

.ws-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.ghost, .primary {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 8px 14px;
  border-radius: 20px;
  font-size: 13px;
  line-height: 1.4;
  white-space: nowrap;
  color: inherit;
}

.ghost {
  border: 1px solid #e2c8b3b3;
  background: #ffffffb8;
}

.ghost:hover:not(:disabled) {
  background: #fff;
  border-color: #d6b399;
}

.ghost.warn {
  color: #963119;
}

.primary {
  border: 1px solid transparent;
  background: var(--action);
  color: #fff;
  box-shadow: 0 6px 16px #b9391333;
}

.primary:hover:not(:disabled) {
  filter: brightness(1.05);
}

.ghost:disabled, .primary:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.assignee-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 11px;
  border-radius: 999px;
  background: #fff0d8;
  color: #8a4a08;
  font-size: 12px;
  white-space: nowrap;
}

.assignee-chip.muted {
  background: #f3efe9;
  color: #6b5e54;
}

.assign-dialog {
  width: min(480px, calc(100vw - 32px));
  max-width: none;
  margin: auto;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  overflow: visible;
}

/* 仅用半透明遮罩压暗背景，不做模糊处理。 */
.assign-dialog::backdrop {
  background: #21170f45;
}

.assign-dialog[open] {
  animation: assign-pop .18s cubic-bezier(.2, .8, .2, 1);
}

.assign-dialog[open]::backdrop {
  animation: assign-fade .18s ease;
}

@keyframes assign-pop {
  from {
    opacity: 0;
    transform: translateY(8px) scale(.97);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes assign-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.assign-card {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 22px 24px 20px;
  border: 1px solid #ffffffcf;
  border-radius: 22px;
  background: #fff9f1;
  box-shadow: 0 24px 70px #2c190e33,
  0 4px 16px #2c190e14;
}

.assign-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.assign-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  color: #fff;
  background: linear-gradient(140deg, #ff9a5f, var(--accent));
  box-shadow: inset 0 1px 0 #ffffff66, 0 6px 14px #2c190e1f;
}

.assign-head h2 {
  margin: 0;
  font-size: 17px;
  font-weight: 650;
  color: var(--charcoal);
}

.assign-head p {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.55;
  color: #7b6a5f;
}

.assign-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.assign-label {
  font-size: 13px;
  font-weight: 550;
  color: #6b4a33;
}

.assign-field {
  width: 100%;
}

.assign-field :deep(.glass-select) {
  width: 100%;
}

.assign-hint {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: #8a7a6c;
}

.assign-error {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: #b42318;
}

.assign-tip {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: #9c8b7e;
}

.assign-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.assign-actions .mini {
  padding: 7px 16px;
  font-size: 13px;
}

.ws-notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  padding: 10px 14px;
  border: 1px solid #ffe3cd;
  border-radius: 16px;
  background: #fff1e4c9;
  color: #6b4a33;
  font-size: 13px;
  line-height: 1.6;
}

.ws-notice svg, .readonly-note svg, .action-error svg {
  flex: none;
  margin-top: 2px;
}

.ws-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr);
  gap: 14px;
  align-items: start;
}

.ws-col {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.ws-card {
  min-width: 0;
  padding: 16px 18px;
  border: 1px solid #ffffffcf;
  border-radius: 20px;
  background: #ffffffed;
  box-shadow: inset 0 1px 1px #ffffff38, 0 10px 30px #35200d10;
}

.card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}

.card-head h2 {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 15px;
  font-weight: 650;
  color: #2b231e;
}

.card-head h2 svg {
  color: var(--accent);
}

.card-head small {
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 10px;
  background: #fff4e8;
  color: #8d7d70;
  font-size: 11.5px;
  white-space: nowrap;
}

/* 课程预览 */
.course-top {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.cover {
  flex: none;
  display: grid;
  place-items: center;
  width: 128px;
  height: 84px;
  border-radius: 14px;
  overflow: hidden;
  background: #f7ede3;
  color: #a3907f;
}

.cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.course-brief {
  flex: 1;
  min-width: 0;
}

.brief-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.brief-summary {
  margin: 8px 0 0;
  max-height: 108px;
  overflow: auto;
  font-size: 13px;
  line-height: 1.65;
  color: #3f352e;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  scrollbar-width: thin;
}

.stat-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin: 12px 0 0;
  padding-top: 10px;
  border-top: 1px dashed #eddfd2;
}

.stat-row div {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
  color: #7a6b5f;
}

.stat-row dd {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: #2b231e;
}

.reason-note {
  margin: 12px 0 0;
  padding: 9px 12px;
  border-radius: 12px;
  background: #ffe9e2b8;
  color: #8a3420;
  font-size: 12.5px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.catalog {
  margin-top: 14px;
}

.catalog h3 {
  margin-bottom: 8px;
  font-size: 13.5px;
  font-weight: 600;
  color: #3a322d;
}

.chapter {
  padding: 8px 12px;
  border: 1px solid #f0e2d6;
  border-radius: 14px;
  background: #fffdfa;
}

.chapter + .chapter {
  margin-top: 8px;
}

.chapter summary {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 0;
  font-size: 13px;
  list-style: none;
  cursor: pointer;
}

.chapter summary::-webkit-details-marker {
  display: none;
}

.chapter summary b {
  flex: 1;
  min-width: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.chapter summary small {
  color: #8d7d70;
  white-space: nowrap;
}

.chap-no {
  flex: none;
  padding: 2px 8px;
  border-radius: 8px;
  background: #fff0e2;
  color: #9a4a12;
  font-size: 11.5px;
  white-space: nowrap;
}

.lesson-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.lesson-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 10px;
  background: #fff7f0;
  font-size: 12.5px;
}

.lesson-no {
  flex: none;
  color: #a3907f;
  font-size: 11.5px;
}

.lesson-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.lesson-info b {
  font-weight: 550;
  overflow-wrap: anywhere;
}

.lesson-info small {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  color: #7a6b5f;
  font-size: 11.5px;
}

.lesson-info .rv-tag {
  padding: 1px 7px;
  font-size: 11px;
}

.free-tag {
  padding: 1px 6px;
  border-radius: 8px;
  background: #defff0b5;
  color: #075f50;
  font-size: 11px;
}

.lesson-link {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border: 1px solid #e2c8b3b3;
  border-radius: 999px;
  background: #fff;
  color: var(--brand);
  font-size: 11.5px;
  white-space: nowrap;
}

.lesson-link:hover {
  border-color: #d6b399;
}

.lesson-link.missing {
  color: #8d7d70;
  border-style: dashed;
}

.empty-lessons {
  margin-top: 6px;
}

/* 本轮变更 */
.muted-line {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: #8d7d70;
}

.diff-summary {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 550;
  color: #3a322d;
  line-height: 1.6;
}

.diff-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.diff-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 8px 10px;
  border-radius: 12px;
  background: #fff8f1;
  font-size: 12.5px;
}

.diff-item b {
  font-weight: 600;
  color: #3a322d;
}

.diff-change {
  flex: 1 1 100%;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  line-height: 1.6;
}

.diff-change .before {
  padding: 1px 7px;
  border-radius: 8px;
  background: #ffe9e2;
  color: #8a3420;
  text-decoration: line-through;
  text-decoration-color: #c98a7b;
  overflow-wrap: anywhere;
}

.diff-change .after {
  padding: 1px 7px;
  border-radius: 8px;
  background: #defff0b5;
  color: #075f50;
  overflow-wrap: anywhere;
}

.arrow {
  color: #a3907f;
}

/* 预检与外链 */
.issue-lines {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
  font-size: 12.5px;
  line-height: 1.6;
}

.issue-lines li {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 10px;
}

.issue-lines li svg {
  flex: none;
  margin-top: 2px;
}

.issue-lines.fail li {
  background: #ffe9e2b8;
  color: #8a3420;
}

.issue-lines.warn li {
  background: #fff4dd;
  color: #8a5a08;
}

.ok-line {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 8px;
  font-size: 12.5px;
  color: #075f50;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr));
  gap: 8px;
  margin: 10px 0 0;
}

.stat-grid div {
  padding: 8px 10px;
  border-radius: 12px;
  background: #fff7f0;
}

.stat-grid dt {
  font-size: 11.5px;
  color: #8d7d70;
}

.stat-grid dd {
  margin: 2px 0 0;
  font-size: 13.5px;
  font-weight: 600;
  color: #2b231e;
}

.link-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.link-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 12px;
  background: #fff8f1;
  font-size: 12px;
}

.link-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.link-body b {
  font-weight: 550;
  font-size: 12.5px;
  overflow-wrap: anywhere;
}

.link-body small {
  color: #7a6b5f;
  font-size: 11.5px;
  overflow-wrap: anywhere;
}

.prev-checklist {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.prev-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.prev-item .rv-tag {
  align-self: flex-start;
  white-space: normal;
  text-align: left;
}

.prev-item p {
  margin: 0;
  padding-left: 4px;
  font-size: 12px;
  line-height: 1.55;
  color: #7a6b5f;
  overflow-wrap: anywhere;
}

/* 审核表单 */
.review-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.form-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid #f4e7db;
  border-radius: 16px;
  background: #fffaf5;
}

.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 8px;
}

.block-head h3 {
  font-size: 13.5px;
  font-weight: 650;
  color: #2b231e;
}

.block-head small {
  font-size: 11.5px;
  color: #8d7d70;
}

.mini {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 10px;
  border: 1px solid #e2c8b3b3;
  border-radius: 999px;
  background: #fff;
  color: var(--brand);
  font-size: 12px;
  line-height: 1.4;
  white-space: nowrap;
}

.mini:hover:not(:disabled) {
  border-color: #d6b399;
  background: #fffaf5;
}

.mini:disabled {
  opacity: .45;
  cursor: not-allowed;
}

.mini.solid {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
}

.mini.solid:hover:not(:disabled) {
  background: var(--accent);
  color: #fff;
  filter: brightness(1.05);
}

.block-hint {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.6;
  color: #8d7d70;
}

.open-issue-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.open-issue {
  padding: 8px 10px;
  border: 1px solid #f0dfd0;
  border-radius: 12px;
  background: #fff;
}

.open-issue.resolved {
  border-color: #bfe8d7;
  background: #f2fdf8;
}

.issue-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  cursor: pointer;
}

.issue-check input {
  flex: none;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  accent-color: var(--accent);
  cursor: pointer;
}

.issue-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.issue-top {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px 6px;
  font-size: 12.5px;
}

.issue-top b {
  font-weight: 600;
  color: #2b231e;
}

.issue-top small {
  font-size: 11.5px;
  color: #8d7d70;
}

.issue-comment {
  font-size: 12.5px;
  line-height: 1.6;
  color: #3f352e;
  overflow-wrap: anywhere;
}

.check-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.group-title {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: .02em;
  color: #7a6b5f;
}

.check-item {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 9px 10px;
  border: 1px solid #f3e6da;
  border-radius: 12px;
  background: #fff;
}

.check-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 10px;
}

.check-text {
  flex: 1 1 180px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.check-text b {
  font-size: 13px;
  font-weight: 600;
  color: #2b231e;
}

.check-text small {
  font-size: 11.5px;
  line-height: 1.55;
  color: #8d7d70;
}

.result-picker {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}

.result-picker .rv-chip {
  padding: 4px 10px;
  font-size: 12px;
}

.result-picker .rv-chip.opt-fail.active {
  border-color: #b94226;
  background: #b94226;
  box-shadow: none;
}

.result-picker .rv-chip.opt-na.active {
  border-color: #6b5e54;
  background: #6b5e54;
  box-shadow: none;
}

.form-block textarea,
.form-block input[type='text'],
.check-item textarea {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid #e6d2c0;
  border-radius: 12px;
  background: #fffdfa;
  color: #2b231e;
  font: inherit;
  font-size: 12.5px;
  line-height: 1.6;
  outline: none;
  resize: vertical;
  transition: border-color .18s ease, box-shadow .18s ease;
}

.form-block textarea:focus,
.form-block input[type='text']:focus,
.check-item textarea:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px #e06a2b24;
}

.custom-issue-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.custom-issue-list li {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 5px 7px;
  padding: 7px 9px;
  border: 1px solid #f0dfd0;
  border-radius: 10px;
  background: #fff;
  font-size: 12.5px;
  line-height: 1.55;
}

.custom-issue-list b {
  font-weight: 600;
}

.custom-issue-list li > span:not(.rv-tag) {
  flex: 1 1 160px;
  min-width: 0;
  overflow-wrap: anywhere;
}

.icon-x {
  flex: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  margin-left: auto;
  border: 1px solid #f0dfd0;
  border-radius: 50%;
  background: #fff8f1;
  color: #8a5a4a;
}

.icon-x:hover {
  border-color: #e2b5a8;
  color: #a3341f;
}

.issue-adder {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.issue-adder input[type='text'] {
  flex: 1 1 160px;
  min-width: 0;
  width: auto;
}

.adder-select {
  width: 152px;
  max-width: 100%;
}

.adder-select :deep(.glass-select) {
  width: 100%;
}

.reason-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.quick-phrases {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 11.5px;
  color: #8d7d70;
}

.phrase {
  padding: 3px 9px;
  border: 1px dashed #dcc4b0;
  border-radius: 999px;
  background: #fffdfa;
  color: #6b5446;
  font-size: 11.5px;
  line-height: 1.5;
  text-align: left;
}

.phrase:hover {
  border-color: #c9a88e;
  background: #fff;
  color: var(--brand);
}

.counter {
  align-self: flex-end;
  font-size: 11.5px;
  color: #8d7d70;
}

.field-label {
  font-size: 12.5px;
  font-weight: 600;
  color: #4f463f;
}

.action-bar {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
}

.reject-btn, .approve-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 18px;
  border-radius: 22px;
  font-size: 13.5px;
  font-weight: 550;
  white-space: nowrap;
}

.reject-btn {
  border: 1px solid #f0b8a8;
  background: #fff5f1;
  color: #a3341f;
}

.reject-btn:hover:not(:disabled) {
  border-color: #e2a090;
  background: #ffe9e2;
}

.approve-btn {
  border: 1px solid transparent;
  background: var(--action);
  color: #fff;
  box-shadow: 0 6px 16px #b9391333;
}

.approve-btn:hover:not(:disabled) {
  filter: brightness(1.05);
}

.reject-btn:disabled, .approve-btn:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.action-error {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 9px 12px;
  border-radius: 12px;
  background: #ffe9e2;
  color: #8a3420;
  font-size: 12.5px;
  line-height: 1.6;
}

.action-error span {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.readonly-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 12px 14px;
  border-radius: 14px;
  background: #f6f0ea;
  color: #5b534c;
  font-size: 13px;
  line-height: 1.65;
}

.spin {
  animation: spin .8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.state-pane {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding-block: 8vh;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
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

@media (max-width: 1180px) {
  .ws-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 700px) {
  .ws-bar {
    position: static;
  }

  .ws-actions {
    margin-left: 0;
    width: 100%;
    justify-content: flex-end;
  }

  .cover {
    width: 96px;
    height: 66px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .spin {
    animation: none;
  }
}
</style>
