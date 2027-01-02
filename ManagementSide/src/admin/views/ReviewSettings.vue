<script setup lang="ts">
import {computed, onMounted, reactive, ref} from 'vue'
import {onBeforeRouteLeave} from 'vue-router'
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  History,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  TriangleAlert,
  Users
} from 'lucide-vue-next'
import {notify} from '@/utils/notify'
import {confirmAction, confirmWithInput} from '@/admin/confirm'
import GlassPagination from '../GlassPagination.vue'
import {courseLevelOptions, formatDateTime, levelLabel} from '../course/courseMeta'
import {listCourseCategories, type CourseCategory} from '@/api/adminCourses'
import {
  getReviewSettings,
  listReviewSettingLogs,
  reviewErrorMessage,
  reviewErrorStatus,
  saveReviewSettings,
  type ReviewAdminOption,
  type ReviewSettings,
  type ReviewSettingLog,
  type SaveReviewSettingsPayload
} from '@/api/adminReviews'
import {useReviewSettingsStore} from '@/stores/reviewSettings'

/** 表单模型：数字输入在使用 v-model.number 时清空会得到空字符串，因此允许 string 并用 normalized 统一解析。 */
interface SettingsForm {
  slaHours: number | string | null
  dueHoursFirst: number | string | null
  dueHoursFinal: number | string | null
  doubleLevels: string[]
  doubleCategoryIds: string[]
  rejectCountThreshold: number | string | null
  reviewerUserIds: string[]
  allowSelfReview: boolean
  allowSubmitterReview: boolean
  allowDirectPublish: boolean
}

/** 规范化后的表单值，用于校验、脏检查与提交。 */
interface NormalizedForm {
  slaHours: number | null
  dueHoursFirst: number | null
  dueHoursFinal: number | null
  rejectCountThreshold: number | null
  doubleLevels: string[]
  doubleCategoryIds: string[]
  reviewerUserIds: string[]
  allowSelfReview: boolean
  allowSubmitterReview: boolean
  allowDirectPublish: boolean
}

type SwitchField = 'allowSelfReview' | 'allowSubmitterReview' | 'allowDirectPublish'

interface SwitchRow {
  field: SwitchField
  label: string
  description: string
  whenOn: string
  whenOff: string
}

/** 三个回避与发布权限开关的说明文案。 */
const SWITCH_ROWS: SwitchRow[] = [
  {
    field: 'allowSelfReview',
    label: '允许讲师审核自己的课程',
    description: '关闭时，课程讲师不能认领或审核自己讲授的课程。',
    whenOn: '风险提示：开启后课程讲师可以审核自己讲授的课程，可能降低审核独立性。',
    whenOff: '当前关闭：课程讲师无法认领或审核自己讲授的课程。',
  },
  {
    field: 'allowSubmitterReview',
    label: '允许提交人审核自己提交的课程',
    description: '关闭时，提交该课程的管理员不能认领或审核该课程。',
    whenOn: '风险提示：开启后提交人可以审核自己提交的课程。',
    whenOff: '当前关闭：提交人不能审核自己提交的课程。',
  },
  {
    field: 'allowDirectPublish',
    label: '允许免审发布',
    description: '控制草稿、已退回与已下架课程是否可以使用免审发布，跳过审核队列直接发布课程。',
    whenOn: '风险提示：开启后管理员可免审直接发布课程，仅记录发布理由，不进入待审批列表。',
    whenOff: '当前关闭：提交审核是发布课程的唯一途径，免审发布入口会被隐藏。',
  },
]

/** 设置字段中文名，用于高风险变更确认弹窗。 */
const FIELD_LABELS: Record<string, string> = {
  slaHours: '默认审核时限',
  dueHoursFirst: '初审时限',
  dueHoursFinal: '终审时限',
  doubleLevels: '双审难度',
  doubleCategoryIds: '双审分类',
  rejectCountThreshold: '累计退回次数阈值',
  reviewerUserIds: '可审核管理员',
  allowSelfReview: '允许讲师审核自己的课程',
  allowSubmitterReview: '允许提交人审核自己提交的课程',
  allowDirectPublish: '允许免审发布',
}

/** 高风险字段：修改时必须填写变更说明并记入变更记录。 */
const HIGH_RISK_FIELDS = new Set(['reviewerUserIds', 'allowSelfReview', 'allowSubmitterReview', 'allowDirectPublish'])

/** 变更记录分页选项。 */
const LOG_PAGE_SIZES = [5, 10, 20]

const props = withDefaults(defineProps<{ embedded?: boolean }>(), {embedded: false})
const settingsStore = useReviewSettingsStore()

const settings = ref<ReviewSettings | null>(null)
const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const saveError = ref('')
const conflict = ref(false)

const categories = ref<CourseCategory[]>([])
const form = reactive<SettingsForm>(emptyForm())

const logs = ref<ReviewSettingLog[]>([])
const logTotal = ref(0)
const logPage = ref(1)
const logSize = ref(5)
const logsLoading = ref(false)
const logsError = ref('')
let logSeq = 0

function emptyForm(): SettingsForm {
  return {
    slaHours: 24,
    dueHoursFirst: null,
    dueHoursFinal: null,
    doubleLevels: [],
    doubleCategoryIds: [],
    rejectCountThreshold: 2,
    reviewerUserIds: [],
    allowSelfReview: false,
    allowSubmitterReview: true,
    allowDirectPublish: true,
  }
}

/** 把服务端设置转换为表单模型，数组复制一份避免直接改动响应式缓存。 */
function toForm(data: ReviewSettings): SettingsForm {
  return {
    slaHours: data.slaHours,
    dueHoursFirst: data.dueHoursFirst ?? null,
    dueHoursFinal: data.dueHoursFinal ?? null,
    doubleLevels: [...data.doubleLevels],
    doubleCategoryIds: [...data.doubleCategoryIds],
    rejectCountThreshold: data.rejectCountThreshold,
    reviewerUserIds: [...data.reviewerUserIds],
    allowSelfReview: data.allowSelfReview,
    allowSubmitterReview: data.allowSubmitterReview,
    allowDirectPublish: data.allowDirectPublish,
  }
}

/** 把输入框的值解析为数字，空字符串解析为 null，非数字与 Infinity 解析为 null由校验拦截。 */
function asNumber(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function isIntInRange(value: number | null, min: number, max: number): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) {
    return false
  }
  const known = new Set(b)
  return a.every(id => known.has(id))
}

const normalized = computed<NormalizedForm>(() => ({
  slaHours: asNumber(form.slaHours),
  dueHoursFirst: asNumber(form.dueHoursFirst),
  dueHoursFinal: asNumber(form.dueHoursFinal),
  rejectCountThreshold: asNumber(form.rejectCountThreshold),
  doubleLevels: [...form.doubleLevels],
  doubleCategoryIds: [...form.doubleCategoryIds],
  reviewerUserIds: [...form.reviewerUserIds],
  allowSelfReview: form.allowSelfReview,
  allowSubmitterReview: form.allowSubmitterReview,
  allowDirectPublish: form.allowDirectPublish,
}))

/** 与已保存设置逐项对比，得到发生变化的字段名列表。 */
const dirtyFields = computed<string[]>(() => {
  const saved = settings.value
  if (!saved) {
    return []
  }
  const next = normalized.value
  const fields: string[] = []
  if (next.slaHours !== saved.slaHours) {
    fields.push('slaHours')
  }
  if (next.dueHoursFirst !== (saved.dueHoursFirst ?? null)) {
    fields.push('dueHoursFirst')
  }
  if (next.dueHoursFinal !== (saved.dueHoursFinal ?? null)) {
    fields.push('dueHoursFinal')
  }
  if (!sameIdSet(next.doubleLevels, saved.doubleLevels)) {
    fields.push('doubleLevels')
  }
  if (!sameIdSet(next.doubleCategoryIds, saved.doubleCategoryIds)) {
    fields.push('doubleCategoryIds')
  }
  if (next.rejectCountThreshold !== saved.rejectCountThreshold) {
    fields.push('rejectCountThreshold')
  }
  if (!sameIdSet(next.reviewerUserIds, saved.reviewerUserIds)) {
    fields.push('reviewerUserIds')
  }
  if (next.allowSelfReview !== saved.allowSelfReview) {
    fields.push('allowSelfReview')
  }
  if (next.allowSubmitterReview !== saved.allowSubmitterReview) {
    fields.push('allowSubmitterReview')
  }
  if (next.allowDirectPublish !== saved.allowDirectPublish) {
    fields.push('allowDirectPublish')
  }
  return fields
})

const dirty = computed(() => dirtyFields.value.length > 0)

/** 本次未保存修改中涉及高风险字段的列表，保存时必须补充变更说明。 */
const highRiskChanges = computed(() => dirtyFields.value.filter(field => HIGH_RISK_FIELDS.has(field)))

/** 可审核管理员候选项：管理员列表加上当前已选但不在候选中的账号，避免历史名单无法展示。 */
const reviewerOptions = computed<ReviewAdminOption[]>(() => {
  const list = [...(settings.value?.adminCandidates ?? [])]
  const known = new Set(list.map(user => user.userId))
  for (const user of settings.value?.reviewerUsers ?? []) {
    if (!known.has(user.userId)) {
      list.push(user)
      known.add(user.userId)
    }
  }
  return list
})

/** 当前已选审核员姓名，保持与候选项一致的顺序。 */
const selectedReviewerNames = computed(() => {
  const selected = new Set(form.reviewerUserIds)
  return reviewerOptions.value.filter(user => selected.has(user.userId)).map(user => user.displayName).join('、')
})

/** 双审分类候选项：全部分类加上已选但列表里找不到的编号，避免未知编号被悄悄丢弃。 */
const categoryOptions = computed(() => {
  const list = categories.value.map(category => ({
    categoryId: category.categoryId,
    name: category.enabled ? category.name : `${category.name}（已停用）`,
    rawName: category.name,
  }))
  const known = new Set(list.map(category => category.categoryId))
  for (const id of form.doubleCategoryIds) {
    if (!known.has(id)) {
      list.push({categoryId: id, name: `${id}（未知分类）`, rawName: id})
    }
  }
  return list
})

/** 生效的初审与终审时限（小时），用于规则摘要。 */
const effectiveFirstHours = computed(() => normalized.value.dueHoursFirst ?? normalized.value.slaHours ?? 24)
const effectiveFinalHours = computed(() => normalized.value.dueHoursFinal ?? normalized.value.slaHours ?? 24)

/** 双审规则摘要，随表单实时变化。 */
const ruleSummary = computed(() => {
  const next = normalized.value
  const conditions: string[] = []
  const levels = next.doubleLevels.map(level => levelLabel(level))
  if (levels.length) {
    conditions.push(`难度「${levels.join('、')}」`)
  }
  const names = next.doubleCategoryIds.map(id => categoryOptions.value.find(item => item.categoryId === id)?.rawName ?? id)
  if (names.length) {
    conditions.push(`分类「${names.join('、')}」`)
  }
  if (isIntInRange(next.rejectCountThreshold, 1, 20)) {
    conditions.push(`累计退回达到 ${next.rejectCountThreshold} 次`)
  }
  if (!conditions.length) {
    return '当前未配置双审条件：所有提交将按单审处理。'
  }
  return `命中以下任一条件自动进入初审+终审：${conditions.join('、')}。`
})

/** 判断某个字段相对已保存设置是否被修改过。 */
function isChanged(field: keyof SettingsForm): boolean {
  return dirtyFields.value.includes(field)
}

function toggleInArray(list: string[], value: string) {
  const index = list.indexOf(value)
  if (index >= 0) {
    list.splice(index, 1)
  } else {
    list.push(value)
  }
}

function toggleLevel(level: string) {
  toggleInArray(form.doubleLevels, level)
}

function toggleCategory(categoryId: string) {
  toggleInArray(form.doubleCategoryIds, categoryId)
}

function toggleReviewer(userId: string) {
  toggleInArray(form.reviewerUserIds, userId)
}

function clearReviewers() {
  form.reviewerUserIds = []
}

/** 表单校验：数字范围与整数、最多选择数量，返回空字符串表示通过。 */
function validateSettings(): string {
  const next = normalized.value
  if (!isIntInRange(next.slaHours, 1, 240)) {
    return '默认审核时限需为 1–240 的整数'
  }
  if (next.dueHoursFirst !== null && !isIntInRange(next.dueHoursFirst, 1, 240)) {
    return '初审时限需为 1–240 的整数，留空表示沿用默认时限'
  }
  if (next.dueHoursFinal !== null && !isIntInRange(next.dueHoursFinal, 1, 240)) {
    return '终审时限需为 1–240 的整数，留空表示沿用默认时限'
  }
  if (!isIntInRange(next.rejectCountThreshold, 0, 20)) {
    return '累计退回次数阈值需为 0–20 的整数（0 表示不启用）'
  }
  if (next.doubleCategoryIds.length > 50) {
    return '需要双审的分类最多选择 50 个'
  }
  if (next.reviewerUserIds.length > 50) {
    return '可审核管理员最多选择 50 人'
  }
  return ''
}

/** 读取最新审核设置；initial 为 true 时展示整页加载与错误状态，否则只静默刷新表单。 */
async function fetchSettings(initial: boolean) {
  if (initial) {
    loading.value = true
    loadError.value = ''
  }
  try {
    const data = await getReviewSettings()
    settings.value = data
    Object.assign(form, toForm(data))
    settingsStore.apply(data)
    if (initial) {
      saveError.value = ''
      conflict.value = false
    }
  } catch (cause) {
    if (initial) {
      loadError.value = reviewErrorMessage(cause, '审核设置加载失败，请稍后重试。')
    } else {
      notify.error('审核设置刷新失败：' + reviewErrorMessage(cause))
    }
  } finally {
    if (initial) {
      loading.value = false
    }
  }
}

/** 读取课程分类，供双审分类选择与规则摘要使用。 */
async function loadCategories() {
  try {
    categories.value = await listCourseCategories()
  } catch {
    categories.value = []
  }
}

/** 刷新设置与变更记录；存在冲突时同时清除冲突提示。 */
async function reloadFromServer() {
  if (loading.value) {
    return
  }
  saveError.value = ''
  conflict.value = false
  await fetchSettings(false)
  void loadLogs(1)
}

/** 把表单恢复为内置默认值，只回填不保存，后续仍需点击保存设置并填写变更说明。 */
async function restoreDefaults() {
  const defaults = settings.value?.defaults
  if (!defaults) {
    return
  }
  const confirmed = await confirmAction({
    title: '恢复默认值',
    message: '确定将表单恢复为内置默认设置吗？',
    hint: '只会回填当前表单，点击「保存设置」后才会生效；尚未保存的修改会被覆盖。',
    confirmText: '恢复默认',
    tone: 'warning',
    icon: RotateCcw,
  })
  if (!confirmed) {
    return
  }
  Object.assign(form, {
    slaHours: defaults.slaHours,
    dueHoursFirst: defaults.dueHoursFirst ?? null,
    dueHoursFinal: defaults.dueHoursFinal ?? null,
    doubleLevels: [...defaults.doubleLevels],
    doubleCategoryIds: [...defaults.doubleCategoryIds],
    rejectCountThreshold: defaults.rejectCountThreshold,
    reviewerUserIds: [...defaults.reviewerUserIds],
    allowSelfReview: defaults.allowSelfReview,
    allowSubmitterReview: defaults.allowSubmitterReview,
    allowDirectPublish: defaults.allowDirectPublish,
  })
  saveError.value = ''
  conflict.value = false
}

/** 保存设置：先校验，再按是否涉及高风险变更选择输入变更说明或普通确认，成功后刷新设置与变更记录。 */
async function save() {
  const saved = settings.value
  if (!saved || saving.value || !dirty.value) {
    return
  }
  saveError.value = ''
  conflict.value = false
  const validation = validateSettings()
  if (validation) {
    saveError.value = validation
    return
  }
  const next = normalized.value
  const payload: SaveReviewSettingsPayload = {
    slaHours: next.slaHours as number,
    dueHoursFirst: next.dueHoursFirst,
    dueHoursFinal: next.dueHoursFinal,
    doubleLevels: [...next.doubleLevels],
    doubleCategoryIds: [...next.doubleCategoryIds],
    rejectCountThreshold: next.rejectCountThreshold as number,
    reviewerUserIds: [...next.reviewerUserIds],
    allowSelfReview: next.allowSelfReview,
    allowSubmitterReview: next.allowSubmitterReview,
    allowDirectPublish: next.allowDirectPublish,
    version: saved.version,
  }
  const highRisk = highRiskChanges.value
  if (highRisk.length) {
    const labels = highRisk.map(field => FIELD_LABELS[field] ?? field)
    const note = await confirmWithInput({
      title: '修改高风险审核设置',
      message: `即将修改 ${highRisk.length} 项高风险设置：${labels.join('、')}。`,
      hint: '高风险变更必须填写变更说明并记入变更记录，保存后对之后新提交的课程生效。',
      confirmText: '保存设置',
      tone: 'warning',
      icon: ShieldAlert,
      input: {
        label: '变更说明',
        placeholder: '请说明修改原因，例如：新增审核员、临时开启免审发布',
        required: true,
        maxLength: 200,
        hint: '1–200 个字符，将记录到变更记录中',
      },
    })
    if (note === null) {
      return
    }
    payload.changeNote = note
  } else {
    const confirmed = await confirmAction({
      title: '保存审核设置',
      message: '确定保存审核设置吗？',
      hint: '保存后对之后新提交的课程生效；在途审核任务保持提交时的审核策略与时限。',
      confirmText: '保存',
      tone: 'primary',
      icon: Save,
    })
    if (!confirmed) {
      return
    }
  }
  saving.value = true
  try {
    const result = await saveReviewSettings(payload)
    notify.success(result.changedHighRiskFields?.length
        ? '审核设置已保存，高风险变更已记录'
        : '审核设置已保存')
    await fetchSettings(false)
    await loadLogs(1)
  } catch (cause) {
    const message = reviewErrorMessage(cause, '审核设置保存失败，请稍后重试。')
    saveError.value = message
    if (reviewErrorStatus(cause) === 409) {
      conflict.value = true
    } else {
      notify.error(message)
    }
  } finally {
    saving.value = false
  }
}

/** 拉取审核设置变更记录；页码超出范围时自动回退到最后一页。 */
async function loadLogs(page = logPage.value) {
  const seq = ++logSeq
  logsLoading.value = true
  logsError.value = ''
  try {
    const result = await listReviewSettingLogs({page, size: logSize.value})
    if (seq !== logSeq) {
      return
    }
    const maxPage = Math.max(1, Math.ceil(result.total / logSize.value))
    if (result.total > 0 && page > maxPage) {
      logPage.value = maxPage
      void loadLogs(maxPage)
      return
    }
    logs.value = result.records
    logTotal.value = result.total
    logPage.value = page
  } catch (cause) {
    if (seq !== logSeq) {
      return
    }
    logs.value = []
    logTotal.value = 0
    logsError.value = reviewErrorMessage(cause, '变更记录加载失败，请稍后重试。')
  } finally {
    if (seq === logSeq) {
      logsLoading.value = false
    }
  }
}

const logPages = computed(() => Math.max(1, Math.ceil(logTotal.value / logSize.value)))

function changeLogPage(value: number) {
  logPage.value = value
  void loadLogs(value)
}

function changeLogSize(value: number) {
  logSize.value = value
  logPage.value = 1
  void loadLogs(1)
}

onMounted(() => {
  void fetchSettings(true)
  void loadCategories()
  void loadLogs(1)
})

onBeforeRouteLeave(async () => {
  if (saving.value || !dirty.value) {
    return true
  }
  return await confirmAction({
    title: '未保存的审核设置',
    message: '当前审核设置有未保存的修改，确定离开本页吗？',
    hint: '离开后未保存的修改将会丢失，已保存的设置不受影响。',
    confirmText: '离开',
    cancelText: '继续编辑',
    tone: 'warning',
    icon: TriangleAlert,
  })
})
</script>

<template>
  <section class="settings-page" :class="{ embedded: props.embedded }">
    <div v-if="!props.embedded" class="overview">
      <div>
        <h1>审核设置</h1>
        <p>配置可审核管理员、回避规则、审核时限与双审条件；修改后对之后新提交的课程生效，在途任务保持提交时的策略与时限。</p>
      </div>
      <div class="head-actions">
        <RouterLink class="ghost" to="/catalog/pending">
          <ArrowLeft :size="15" aria-hidden="true"/>
          返回待审批
        </RouterLink>
        <button type="button" class="ghost" :disabled="loading" @click="reloadFromServer">
          <RefreshCw :size="14" aria-hidden="true"/>
          刷新设置
        </button>
      </div>
    </div>
    <div v-else class="embedded-toolbar">
      <button type="button" class="ghost" :disabled="loading" @click="reloadFromServer">
        <RefreshCw :size="14" aria-hidden="true"/>
        刷新设置
      </button>
    </div>

    <div v-if="loading" class="pane state-pane">
      <p>正在加载审核设置…</p>
    </div>
    <div v-else-if="loadError" class="pane state-pane">
      <AlertCircle :size="30" aria-hidden="true"/>
      <h2>审核设置加载失败</h2>
      <p>{{ loadError }}</p>
      <div class="state-actions">
        <button type="button" class="ghost" @click="fetchSettings(true)">重新加载</button>
        <RouterLink class="ghost" to="/catalog/pending">返回待审批列表</RouterLink>
      </div>
    </div>

    <template v-else-if="settings">
      <div class="version-strip">
        <span class="rv-tag plain">当前版本 v{{ settings.version }}</span>
        <span class="version-meta">
          {{ settings.updatedByName ? `最近修改：${settings.updatedByName} · ${formatDateTime(settings.updatedTime)}` : '尚未修改过，当前为初始设置' }}
        </span>
        <span v-if="dirty" class="dirty-flag">有 {{ dirtyFields.length }} 项未保存的修改</span>
      </div>

      <div v-if="conflict" class="conflict-banner" role="alert">
        <AlertCircle :size="17" aria-hidden="true"/>
        <span>{{ saveError || '审核设置已被其他管理员修改，请刷新后重试。' }}</span>
        <button type="button" class="mini solid" @click="reloadFromServer">
          <RefreshCw :size="13" aria-hidden="true"/>
          重新加载
        </button>
      </div>

      <div class="rule-grid">
        <!-- 权限与回避 -->
        <section class="pane rule-card permissions-card">
          <header class="rule-head">
            <span class="rule-icon"><Users :size="17" aria-hidden="true"/></span>
            <div>
              <h2>审核权限与回避</h2>
              <p>控制谁可以处理审核任务，以及讲师、提交人与终审人之间的回避规则。</p>
            </div>
          </header>

          <div class="rule-block">
            <div class="block-title">
              <div>
                <h3>可审核管理员</h3>
                <p>仅名单内的管理员可以认领、审核、终审与指派任务；不选表示所有管理员均可审核。</p>
              </div>
              <button v-if="form.reviewerUserIds.length" type="button" class="mini" @click="clearReviewers">
                清空为全部管理员
              </button>
            </div>
            <div v-if="reviewerOptions.length" class="chip-wrap">
              <button v-for="user in reviewerOptions" :key="user.userId" type="button" class="rv-chip"
                      :class="{active: form.reviewerUserIds.includes(user.userId)}"
                      :aria-pressed="form.reviewerUserIds.includes(user.userId)"
                      @click="toggleReviewer(user.userId)">
                {{ user.displayName }}
                <small>{{ user.account }}</small>
              </button>
            </div>
            <p v-else class="hint-line">暂无管理员账号。</p>
            <p v-if="form.reviewerUserIds.length" class="selected-line">
              已选 {{ form.reviewerUserIds.length }} 人：{{ selectedReviewerNames }}
              <span v-if="isChanged('reviewerUserIds')" class="changed-flag">已修改</span>
            </p>
            <p v-else class="hint-line strong">
              未指定：所有管理员均可审核。
              <span v-if="isChanged('reviewerUserIds')" class="changed-flag">已修改</span>
            </p>
          </div>

          <div class="switch-list">
            <div v-for="item in SWITCH_ROWS" :key="item.field" class="switch-row"
                 :class="{relaxed: form[item.field] && isChanged(item.field)}">
              <div class="switch-text">
                <div class="switch-title">
                  <b>{{ item.label }}</b>
                  <span v-if="isChanged(item.field)" class="changed-flag">已修改</span>
                  <span class="rv-tag plain tone-warning">高风险</span>
                </div>
                <p>{{ item.description }}</p>
                <p v-if="form[item.field]" class="risk-line">
                  <TriangleAlert :size="13" aria-hidden="true"/>
                  {{ item.whenOn }}
                </p>
                <p v-else class="hint-line">{{ item.whenOff }}</p>
              </div>
              <button type="button" class="rv-switch" role="switch" :aria-checked="form[item.field]"
                      :aria-label="item.label" @click="form[item.field] = !form[item.field]"></button>
            </div>
          </div>
        </section>

        <!-- 审核时效 -->
        <section class="pane rule-card">
          <header class="rule-head">
            <span class="rule-icon"><Clock :size="17" aria-hidden="true"/></span>
            <div>
              <h2>审核时效</h2>
              <p>设置任务截止时间与超时统计的依据，超时任务会在工作台标红提示。</p>
            </div>
          </header>
          <div class="time-grid">
            <label class="field">
              <span class="field-name">默认审核时限（必填）</span>
              <span class="input-unit">
                <input v-model.number="form.slaHours" type="number" min="1" max="240" step="1" inputmode="numeric"
                       aria-label="默认审核时限"/>
                <em>小时</em>
              </span>
              <small>未单独设置阶段时限时使用，范围 1–240 小时。</small>
            </label>
            <label class="field">
              <span class="field-name">初审时限（选填）</span>
              <span class="input-unit">
                <input v-model.number="form.dueHoursFirst" type="number" min="1" max="240" step="1" inputmode="numeric"
                       placeholder="沿用默认" aria-label="初审时限"/>
                <em>小时</em>
              </span>
              <small>留空沿用默认时限；填写后初审任务按该时长计算截止时间。</small>
            </label>
            <label class="field">
              <span class="field-name">终审时限（选填）</span>
              <span class="input-unit">
                <input v-model.number="form.dueHoursFinal" type="number" min="1" max="240" step="1" inputmode="numeric"
                       placeholder="沿用默认" aria-label="终审时限"/>
                <em>小时</em>
              </span>
              <small>双审终审阶段按该时长计算截止时间；留空沿用默认时限。</small>
            </label>
          </div>
          <p class="summary-line">
            当前生效：初审 {{ effectiveFirstHours }} 小时 · 终审 {{ effectiveFinalHours }} 小时（提交时计算截止时间并固化到任务）。
          </p>
        </section>

        <!-- 双审规则 -->
        <section class="pane rule-card">
          <header class="rule-head">
            <span class="rule-icon"><SlidersHorizontal :size="17" aria-hidden="true"/></span>
            <div>
              <h2>双审规则</h2>
              <p>命中任一条件的课程提交后自动进入「初审 + 终审」，需两名不同管理员分别通过。</p>
            </div>
          </header>

          <div class="rule-block">
            <div class="block-title">
              <div>
                <h3>需要双审的难度</h3>
                <p>选择后，该难度的课程提交时自动进入双审。</p>
              </div>
              <span v-if="isChanged('doubleLevels')" class="changed-flag">已修改</span>
            </div>
            <div class="chip-wrap">
              <button v-for="option in courseLevelOptions" :key="option.value" type="button" class="rv-chip"
                      :class="{active: form.doubleLevels.includes(option.value)}"
                      :aria-pressed="form.doubleLevels.includes(option.value)"
                      @click="toggleLevel(option.value)">
                {{ option.label }}（{{ option.value }}）
              </button>
            </div>
          </div>

          <div class="rule-block">
            <div class="block-title">
              <div>
                <h3>需要双审的分类</h3>
                <p>可多选；已停用的分类仍保留在规则中，直到手动取消。</p>
              </div>
              <button v-if="form.doubleCategoryIds.length" type="button" class="mini"
                      @click="form.doubleCategoryIds = []">
                清空选择
              </button>
            </div>
            <div v-if="categoryOptions.length" class="chip-wrap">
              <button v-for="category in categoryOptions" :key="category.categoryId" type="button" class="rv-chip"
                      :class="{active: form.doubleCategoryIds.includes(category.categoryId)}"
                      :aria-pressed="form.doubleCategoryIds.includes(category.categoryId)"
                      @click="toggleCategory(category.categoryId)">
                {{ category.name }}
              </button>
            </div>
            <p v-else class="hint-line">暂无课程分类，可先到课程管理「分类管理」中创建。</p>
            <p v-if="isChanged('doubleCategoryIds')" class="hint-line"><span class="changed-flag">已修改</span></p>
          </div>

          <div class="rule-block">
            <div class="block-title">
              <div>
                <h3>累计退回次数阈值</h3>
                <p>同一门课程累计被退回达到该次数后，下一次提交自动进入双审；设为 0 表示不启用。</p>
              </div>
              <span v-if="isChanged('rejectCountThreshold')" class="changed-flag">已修改</span>
            </div>
            <label class="field inline-field">
              <span class="input-unit">
                <input v-model.number="form.rejectCountThreshold" type="number" min="0" max="20" step="1"
                       inputmode="numeric" aria-label="累计退回次数阈值"/>
                <em>次</em>
              </span>
              <small>范围 0–20 次，0 表示关闭该规则。</small>
            </label>
          </div>

          <p class="summary-line">{{ ruleSummary }}</p>
        </section>
      </div>

      <p v-if="saveError && !conflict" class="save-error" role="alert">
        <AlertCircle :size="15" aria-hidden="true"/>
        {{ saveError }}
      </p>

      <div class="save-bar">
        <span class="save-state" :class="{dirty}">
          {{ dirty ? `有 ${dirtyFields.length} 项未保存的修改` : '所有更改已保存' }}
        </span>
        <button type="button" class="ghost" :disabled="saving" @click="restoreDefaults">
          <RotateCcw :size="14" aria-hidden="true"/>
          恢复默认值
        </button>
        <button type="button" class="save-btn" :disabled="!dirty || saving" @click="save">
          <Save :size="15" aria-hidden="true"/>
          {{ saving ? '保存中…' : '保存设置' }}
        </button>
      </div>

      <!-- 变更记录 -->
      <section class="pane logs-card">
        <header class="log-head">
          <div class="rule-head">
            <span class="rule-icon"><History :size="17" aria-hidden="true"/></span>
            <div>
              <h2>变更记录</h2>
              <p>每次保存都会记录修改人与变更项旧值 → 新值，高风险变更附带变更说明。</p>
            </div>
          </div>
          <button type="button" class="mini" :disabled="logsLoading" @click="loadLogs(logPage)">
            <RefreshCw :size="13" aria-hidden="true" :class="{spin: logsLoading}"/>
            刷新
          </button>
        </header>

        <div v-if="logsLoading && !logs.length" class="logs-state">正在加载变更记录…</div>
        <div v-else-if="logsError" class="logs-state error" role="alert">
          <AlertCircle :size="24" aria-hidden="true"/>
          <p>{{ logsError }}</p>
          <button type="button" class="mini" @click="loadLogs(logPage)">重新加载</button>
        </div>
        <div v-else-if="!logs.length" class="logs-state">
          <p>暂无变更记录</p>
          <small>保存审核设置后，修改内容会记录在这里。</small>
        </div>
        <ol v-else class="log-list">
          <li v-for="log in logs" :key="log.logId" class="log-item">
            <div class="log-head-line">
              <span class="version-badge">v{{ log.settingVersion }}</span>
              <b>{{ log.operatorName || '管理员' }}</b>
              <time>{{ formatDateTime(log.createdTime) }}</time>
              <span v-if="log.changeNote" class="log-note">变更说明：{{ log.changeNote }}</span>
            </div>
            <ul v-if="log.changes.length" class="change-list">
              <li v-for="change in log.changes" :key="change.field">
                <span class="change-label">{{ change.label }}</span>
                <span class="rv-tag plain tone-neutral">{{ change.before }}</span>
                <span class="arrow">→</span>
                <span class="rv-tag plain tone-info">{{ change.after }}</span>
                <span v-if="change.highRisk" class="rv-tag plain tone-warning">高风险</span>
              </li>
            </ul>
            <p v-else class="hint-line">本次保存未产生字段变化</p>
          </li>
        </ol>

        <GlassPagination v-if="!logsError && logTotal > 0" :page="logPage" :page-size="logSize" :pages="logPages"
                         :total="logTotal" noun="条记录" measure="条" :sizes="LOG_PAGE_SIZES"
                         @update:page="changeLogPage" @update:page-size="changeLogSize"/>
      </section>
    </template>
  </section>
</template>

<style scoped>
.settings-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-bottom: 12px;
}

.settings-page.embedded {
  gap: 12px;
  padding-bottom: 0;
}

.embedded-toolbar {
  display: flex;
  justify-content: flex-end;
}

.head-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.ghost {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 9px 15px;
  border: 1px solid #e2c8b3b3;
  border-radius: 22px;
  background: #ffffffb8;
  color: inherit;
  font-size: 13px;
  white-space: nowrap;
}

.ghost:hover:not(:disabled) {
  background: #fff;
  border-color: #d6b399;
}

.ghost:disabled {
  opacity: .55;
  cursor: not-allowed;
}

/* 版本与保存状态条。 */
.version-strip {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  padding: 10px 14px;
  border: 1px solid #ffe3cd;
  border-radius: 16px;
  background: #fff4e8d9;
  font-size: 12.5px;
  color: #6b4a33;
}

.version-meta {
  flex: 1;
  min-width: 0;
}

.dirty-flag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: #fff0d8;
  color: #a3541f;
  font-size: 11.5px;
  white-space: nowrap;
}

.conflict-banner {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 14px;
  border: 1px solid #f0b8a8;
  border-radius: 16px;
  background: #ffe9e2;
  color: #8a3420;
  font-size: 13px;
}

.conflict-banner svg {
  flex: none;
}

.conflict-banner span {
  flex: 1;
  min-width: 160px;
}

.rule-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.04fr) minmax(0, .96fr);
  gap: 14px;
  align-items: start;
}

.permissions-card {
  grid-row: span 2;
}

.rule-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.rule-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.rule-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #ffe9d5;
  color: var(--brand);
}

.rule-head h2 {
  font-size: 16px;
  font-weight: 650;
  color: #2b231e;
}

.rule-head p {
  margin: 3px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: #7a6b5f;
}

.rule-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid #f4e7db;
  border-radius: 16px;
  background: #fffaf5;
}

.block-title {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.block-title h3 {
  font-size: 13.5px;
  font-weight: 650;
  color: #2b231e;
}

.block-title p {
  margin: 2px 0 0;
  font-size: 12px;
  line-height: 1.55;
  color: #8d7d70;
}

.chip-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip-wrap .rv-chip small {
  font-size: 11px;
  color: inherit;
  opacity: .72;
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

.selected-line {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: #4f463f;
  overflow-wrap: anywhere;
}

.hint-line {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: #8d7d70;
}

.hint-line.strong {
  color: #6b5446;
  font-weight: 500;
}

/* 开关列表：每个开关占一行，开启放宽类开关时琥珀色底提示风险。 */
.switch-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.switch-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 11px 14px;
  border: 1px solid #f1e4d8;
  border-radius: 14px;
  background: #fffdfa;
}

.switch-row.relaxed {
  border-color: #ffe0b8;
  background: #fff7e8;
}

.switch-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.switch-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.switch-title b {
  font-size: 13.5px;
  font-weight: 600;
  color: #2b231e;
}

.switch-text p {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
}

.risk-line {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  color: #9a5a08;
}

.risk-line svg {
  flex: none;
  margin-top: 2px;
}

.time-grid {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-name {
  font-size: 12.5px;
  font-weight: 600;
  color: #4f463f;
}

.field small {
  font-size: 11.5px;
  line-height: 1.55;
  color: #8d7d70;
}

.input-unit {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 6px;
  padding: 0 12px 0 0;
  border: 1px solid #e6d2c0;
  border-radius: 12px;
  background: #fffdfa;
  transition: border-color .18s ease, box-shadow .18s ease;
}

.input-unit:focus-within {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px #e06a2b24;
}

.input-unit input {
  width: 108px;
  height: 38px;
  padding: 0 4px 0 12px;
  border: 0;
  outline: none;
  background: transparent;
  color: #2b231e;
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.input-unit em {
  font-style: normal;
  font-size: 12.5px;
  color: #7a6b5f;
}

.inline-field {
  align-self: flex-start;
}

.summary-line {
  margin: 0;
  padding: 9px 12px;
  border-radius: 12px;
  background: #fff1e4b8;
  color: #6b4a33;
  font-size: 12.5px;
  line-height: 1.65;
}

/* 保存栏吸底，滚动变更记录时也可随时保存。 */
.save-bar {
  position: sticky;
  bottom: 12px;
  z-index: 2;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 16px;
  border: 1px solid #ffffffcf;
  border-radius: 20px;
  background: #fff9f1ed;
  -webkit-backdrop-filter: blur(24px);
  backdrop-filter: blur(24px);
  box-shadow: inset 0 1px 1px #ffffff8c, 0 10px 30px #35200d1f;
}

.save-state {
  flex: 1;
  min-width: 140px;
  font-size: 12.5px;
  color: #7a6b5f;
}

.save-state.dirty {
  color: #a3541f;
  font-weight: 550;
}

.save-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 10px 20px;
  border: 1px solid transparent;
  border-radius: 22px;
  background: var(--action);
  color: #fff;
  font-size: 13.5px;
  font-weight: 550;
  white-space: nowrap;
  box-shadow: 0 6px 16px #b9391333;
}

.save-btn:hover:not(:disabled) {
  filter: brightness(1.05);
}

.save-btn:disabled {
  opacity: .5;
  cursor: not-allowed;
  box-shadow: none;
}

.save-error {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin: 0;
  padding: 9px 12px;
  border-radius: 12px;
  background: #ffe9e2;
  color: #8a3420;
  font-size: 12.5px;
  line-height: 1.6;
}

.save-error svg {
  flex: none;
  margin-top: 2px;
}

/* 变更记录 */
.logs-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.log-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.logs-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 28px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}

.logs-state.error {
  color: #8a3420;
}

.logs-state p {
  margin: 0;
  color: #4f463f;
}

.log-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.log-item {
  padding: 12px 14px;
  border: 1px solid #f4e7db;
  border-radius: 14px;
  background: #fffdfa;
}

.log-head-line {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 5px 10px;
  font-size: 12.5px;
  color: #4f463f;
}

.version-badge {
  padding: 1px 8px;
  border-radius: 8px;
  background: #ffe9d5;
  color: #9a4a12;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}

.log-head-line time {
  color: #8d7d70;
  font-size: 11.5px;
  white-space: nowrap;
}

.log-note {
  flex: 1 1 100%;
  padding: 7px 10px;
  border-radius: 10px;
  background: #fff6ee;
  border: 1px dashed #ead6c6;
  color: #5b4a3d;
  font-size: 12.5px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.change-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 9px 0 0;
  padding: 0;
  list-style: none;
}

.change-list li {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px 6px;
  font-size: 12px;
}

.change-label {
  min-width: 96px;
  font-weight: 600;
  color: #4f463f;
}

.change-list .rv-tag {
  white-space: normal;
  text-align: left;
}

.arrow {
  color: #a3907f;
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

.spin {
  animation: spin .8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1080px) {
  .rule-grid {
    grid-template-columns: 1fr;
  }

  .permissions-card {
    grid-row: auto;
  }
}

@media (max-width: 700px) {
  .save-bar {
    position: static;
  }

  .switch-row {
    gap: 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .spin {
    animation: none;
  }
}
</style>
