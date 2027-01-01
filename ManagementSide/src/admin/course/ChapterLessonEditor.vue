<script setup lang="ts">
import {computed, nextTick, ref, watch} from 'vue'
import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GripVertical,
  PencilLine,
  Plus,
  Trash2,
  X
} from 'lucide-vue-next'
import GlassSelect from '../GlassSelect.vue'
import LessonFileUploader from './LessonFileUploader.vue'
import {notify} from '@/utils/notify'
import {confirmAction} from '@/admin/confirm'
import {
  courseErrorMessage,
  createCourseChapter,
  createCourseLesson,
  deleteCourseChapter,
  deleteCourseLesson,
  reorderCourseChapters,
  reorderCourseLessons,
  updateCourseChapter,
  updateCourseLesson,
  type CourseChapter,
  type CourseLesson,
  type LessonContentType,
  type SaveLessonPayload
} from '@/api/adminCourses'
import {formatDuration, lessonTypeLabels} from './courseMeta'

/**
 * 课程章节与课时编排组件：章节折叠展示，支持章节和课时的增删改、上移下移以及按住整行拖拽排序。
 * 章节课时操作成功后通过 changed 事件通知父页面重新拉取课程详情，父页面负责保留未保存的基本信息草稿。
 */
const props = withDefaults(defineProps<{
  courseId: string
  chapters: CourseChapter[]
  disabled?: boolean
}>(), {disabled: false})

const emit = defineEmits<{ changed: [] }>()

/** 当前展开的章节编号列表，默认展开第一章，章节被删后自动清理失效编号。 */
const openIds = ref<string[]>([])

watch(() => props.chapters, chapters => {
  const valid = new Set(chapters.map(chapter => chapter.chapterId))
  openIds.value = openIds.value.filter(id => valid.has(id))
  if (!openIds.value.length && chapters.length > 0) {
    openIds.value = [chapters[0].chapterId]
  }
}, {immediate: true})

const totalLessons = computed(() => props.chapters.reduce((sum, chapter) => sum + chapter.lessons.length, 0))
const busy = ref(false)

function isOpen(chapterId: string) {
  return openIds.value.includes(chapterId)
}

function toggleChapter(chapterId: string) {
  if (isOpen(chapterId)) {
    openIds.value = openIds.value.filter(id => id !== chapterId)
  } else {
    openIds.value = [...openIds.value, chapterId]
  }
}

function openChapter(chapterId: string) {
  if (!isOpen(chapterId)) {
    openIds.value = [...openIds.value, chapterId]
  }
}

/** 章节名称弹窗：新增时只有标题输入，编辑时带上原章节编号，只提交标题，排序由排序按钮维护。 */
const chapterDialog = ref<HTMLDialogElement>()
const chapterMode = ref<'add' | 'edit'>('add')
const chapterDraft = ref({chapterId: '', title: ''})
const chapterError = ref('')

async function openAddChapter() {
  if (props.disabled || busy.value) {
    return
  }
  chapterMode.value = 'add'
  chapterDraft.value = {chapterId: '', title: ''}
  chapterError.value = ''
  await nextTick()
  chapterDialog.value?.showModal()
}

async function openEditChapter(chapter: CourseChapter) {
  if (props.disabled || busy.value) {
    return
  }
  chapterMode.value = 'edit'
  chapterDraft.value = {chapterId: chapter.chapterId, title: chapter.title}
  chapterError.value = ''
  await nextTick()
  chapterDialog.value?.showModal()
}

async function saveChapter() {
  if (busy.value) {
    return
  }
  const title = chapterDraft.value.title.trim()
  chapterError.value = ''
  if (!title) {
    chapterError.value = '请填写章节名称。'
    return
  }
  if (title.length > 120) {
    chapterError.value = '章节名称不能超过 120 个字符。'
    return
  }
  busy.value = true
  try {
    if (chapterMode.value === 'add') {
      await createCourseChapter(props.courseId, {title})
      notify.success('已新增章节')
    } else {
      await updateCourseChapter(props.courseId, chapterDraft.value.chapterId, {title})
      notify.success('已保存章节')
    }
    chapterDialog.value?.close()
    emit('changed')
  } catch (cause) {
    chapterError.value = courseErrorMessage(cause)
  } finally {
    busy.value = false
  }
}

async function removeChapter(chapter: CourseChapter) {
  if (props.disabled || busy.value) {
    return
  }
  const confirmed = await confirmAction({
    title: '删除章节',
    message: `确定删除章节「${chapter.title}」吗？`,
    hint: chapter.lessons.length
        ? `该章节下的 ${chapter.lessons.length} 个课时也会一并删除，且无法恢复。`
        : '删除后无法恢复。',
    confirmText: '删除',
    tone: 'danger',
    icon: Trash2,
  })
  if (!confirmed) {
    return
  }
  busy.value = true
  try {
    await deleteCourseChapter(props.courseId, chapter.chapterId)
    notify.success('已删除章节')
    emit('changed')
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    busy.value = false
  }
}

/** 提交章节完整顺序，排序接口要求传入当前全部章节编号。 */
async function submitChapterOrder(ordered: string[]) {
  busy.value = true
  try {
    await reorderCourseChapters(props.courseId, ordered)
    emit('changed')
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    busy.value = false
  }
}

/** 上移或下移章节：交换数组位置后提交完整顺序。 */
async function moveChapter(index: number, offset: number) {
  if (props.disabled || busy.value) {
    return
  }
  const target = index + offset
  if (target < 0 || target >= props.chapters.length) {
    return
  }
  const ordered = props.chapters.map(chapter => chapter.chapterId)
  const swapped = ordered[index]
  ordered[index] = ordered[target]
  ordered[target] = swapped
  await submitChapterOrder(ordered)
}

/** 拖拽排序状态：拖动手柄时记录被拖项，经过目标项时记录插入到其前还是后。 */
interface DropTarget {
  targetId: string
  position: 'before' | 'after'
}

const draggingChapter = ref<{chapterId: string} | null>(null)
const chapterDropTarget = ref<DropTarget | null>(null)
const draggingLesson = ref<{chapterId: string; lessonId: string} | null>(null)
const lessonDropTarget = ref<DropTarget | null>(null)

/** 按拖放目标计算新顺序：先移除被拖项，再按目标的前/后位置插回。 */
function reorderIds(ids: string[], draggedId: string, target: DropTarget) {
  const rest = ids.filter(id => id !== draggedId)
  const anchor = rest.indexOf(target.targetId)
  if (anchor < 0) {
    return ids
  }
  const insertAt = target.position === 'before' ? anchor : anchor + 1
  return [...rest.slice(0, insertAt), draggedId, ...rest.slice(insertAt)]
}

function isSameOrder(ids: string[], current: string[]) {
  return ids.length === current.length && ids.every((id, index) => id === current[index])
}

/** 记录按下点是否落在操作按钮区；dragstart 的 target 是整行本身，需要在 mousedown 时记下起点。 */
let pressOnControl = false

function onDragPressStart(event: MouseEvent) {
  const target = event.target instanceof Element ? event.target : null
  pressOnControl = Boolean(target?.closest('.chapter-actions, .lesson-actions, input, textarea, select, a'))
}

/** 记录拖动位置与自定义拖拽图像，用整行/整个章节标题作为拖影，光标在拖影上的位置跟随实际按下点。 */
function startDrag(event: DragEvent, payload: string, dragImage: Element | null | undefined) {
  if (!event.dataTransfer) {
    return
  }
  event.dataTransfer.effectAllowed = 'move'
  // Firefox 需要写入数据才会开始拖拽。
  event.dataTransfer.setData('text/plain', payload)
  if (dragImage instanceof HTMLElement) {
    const rect = dragImage.getBoundingClientRect()
    const offsetX = Math.min(Math.max(event.clientX - rect.left, 16), Math.max(rect.width - 16, 16))
    const offsetY = Math.min(Math.max(event.clientY - rect.top, 10), Math.max(rect.height - 10, 10))
    event.dataTransfer.setDragImage(dragImage, offsetX, offsetY)
  }
}

function onChapterDragStart(event: DragEvent, chapter: CourseChapter) {
  if (props.disabled || busy.value || pressOnControl) {
    pressOnControl = false
    event.preventDefault()
    return
  }
  pressOnControl = false
  draggingChapter.value = {chapterId: chapter.chapterId}
  chapterDropTarget.value = null
  startDrag(event, chapter.chapterId, event.currentTarget as HTMLElement)
}

function onChapterDragEnd() {
  draggingChapter.value = null
  chapterDropTarget.value = null
}

function onChapterDragOver(event: DragEvent, chapter: CourseChapter) {
  const drag = draggingChapter.value
  if (!drag || drag.chapterId === chapter.chapterId) {
    return
  }
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  chapterDropTarget.value = {
    targetId: chapter.chapterId,
    position: event.clientY < rect.top + rect.height / 2 ? 'before' : 'after',
  }
}

/** 松手后按落点计算章节新顺序，顺序有变化才调用排序接口。 */
async function onChapterDrop(chapter: CourseChapter) {
  const drag = draggingChapter.value
  const target = chapterDropTarget.value
  draggingChapter.value = null
  chapterDropTarget.value = null
  if (!drag || !target || target.targetId !== chapter.chapterId) {
    return
  }
  const current = props.chapters.map(item => item.chapterId)
  const ordered = reorderIds(current, drag.chapterId, target)
  if (isSameOrder(ordered, current)) {
    return
  }
  await submitChapterOrder(ordered)
}

function chapterDragClass(chapter: CourseChapter) {
  return {
    dragging: draggingChapter.value?.chapterId === chapter.chapterId,
    'drop-before': chapterDropTarget.value?.targetId === chapter.chapterId
        && chapterDropTarget.value.position === 'before',
    'drop-after': chapterDropTarget.value?.targetId === chapter.chapterId
        && chapterDropTarget.value.position === 'after',
  }
}

/** 课时弹窗草稿：时长按分钟填写，提交时转换为秒；编辑时把已有秒数换算回分钟；pendingFile 为本地新选、尚未上传的文件。 */
interface LessonDraft {
  lessonId: string
  title: string
  contentType: LessonContentType
  contentUrl: string
  durationMinutes: string
  freePreview: boolean
  pendingFile: File | null
}

const contentTypeOptions: { label: string; value: LessonContentType }[] = [
  {label: '视频', value: 'VIDEO'},
  {label: '图文', value: 'TEXT'},
]

const lessonDialog = ref<HTMLDialogElement>()
const lessonMode = ref<'add' | 'edit'>('add')
const lessonChapterId = ref('')
const lessonDraft = ref<LessonDraft>({
  lessonId: '', title: '', contentType: 'VIDEO', contentUrl: '', durationMinutes: '', freePreview: false,
  pendingFile: null,
})
const lessonError = ref('')

function toMinutes(seconds: number) {
  if (!seconds) {
    return ''
  }
  const minutes = seconds / 60
  return Number.isInteger(minutes) ? String(minutes) : String(Number(minutes.toFixed(2)))
}

async function openAddLesson(chapterId: string) {
  if (props.disabled || busy.value) {
    return
  }
  openChapter(chapterId)
  lessonMode.value = 'add'
  lessonChapterId.value = chapterId
  lessonDraft.value = {
    lessonId: '', title: '', contentType: 'VIDEO', contentUrl: '', durationMinutes: '', freePreview: false,
    pendingFile: null,
  }
  lessonError.value = ''
  await nextTick()
  lessonDialog.value?.showModal()
}

async function openEditLesson(chapterId: string, lesson: CourseLesson) {
  if (props.disabled || busy.value) {
    return
  }
  openChapter(chapterId)
  lessonMode.value = 'edit'
  lessonChapterId.value = chapterId
  lessonDraft.value = {
    lessonId: lesson.lessonId,
    title: lesson.title,
    contentType: lesson.contentType,
    contentUrl: lesson.contentUrl ?? '',
    durationMinutes: toMinutes(lesson.durationSeconds),
    freePreview: lesson.freePreview,
    pendingFile: null,
  }
  lessonError.value = ''
  await nextTick()
  lessonDialog.value?.showModal()
}

async function saveLesson() {
  if (busy.value) {
    return
  }
  const draft = lessonDraft.value
  lessonError.value = ''
  const title = draft.title.trim()
  if (!title) {
    lessonError.value = '请填写课时名称。'
    return
  }
  if (title.length > 120) {
    lessonError.value = '课时名称不能超过 120 个字符。'
    return
  }
  const contentUrl = draft.contentUrl.trim()
  if (contentUrl.length > 500) {
    lessonError.value = '内容地址不能超过 500 个字符。'
    return
  }
  if (contentUrl && !/^https?:\/\/\S+$/.test(contentUrl)) {
    lessonError.value = '内容地址必须是 http:// 或 https:// 的链接。'
    return
  }
  if (draft.pendingFile) {
    // 文件上传服务尚未接入，先拦截保存避免用户误以为新文件已经上传；接入后改为上传并回填 contentUrl。
    lessonError.value = '文件上传服务尚未接入，新选择的文件暂不能保存；请点击「取消选择」后再保存。'
    return
  }
  let durationSeconds = 0
  const minutesText = draft.durationMinutes.trim()
  if (minutesText) {
    const minutes = Number(minutesText)
    if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440) {
      lessonError.value = '课时时长需为 0 至 1440 分钟之间的数字。'
      return
    }
    durationSeconds = Math.round(minutes * 60)
  }
  const payload: SaveLessonPayload = {
    title,
    contentType: draft.contentType,
    contentUrl,
    durationSeconds,
    freePreview: draft.freePreview,
  }
  busy.value = true
  try {
    if (lessonMode.value === 'add') {
      await createCourseLesson(props.courseId, lessonChapterId.value, payload)
      notify.success('已新增课时')
    } else {
      await updateCourseLesson(props.courseId, lessonChapterId.value, draft.lessonId, payload)
      notify.success('已保存课时')
    }
    lessonDialog.value?.close()
    emit('changed')
  } catch (cause) {
    lessonError.value = courseErrorMessage(cause)
  } finally {
    busy.value = false
  }
}

async function removeLesson(chapterId: string, lesson: CourseLesson) {
  if (props.disabled || busy.value) {
    return
  }
  const confirmed = await confirmAction({
    title: '删除课时',
    message: `确定删除课时「${lesson.title}」吗？`,
    hint: '删除后该课时及内容将无法恢复。',
    confirmText: '删除',
    tone: 'danger',
    icon: Trash2,
  })
  if (!confirmed) {
    return
  }
  busy.value = true
  try {
    await deleteCourseLesson(props.courseId, chapterId, lesson.lessonId)
    notify.success('已删除课时')
    emit('changed')
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    busy.value = false
  }
}

/** 提交某章节的完整课时顺序；上移、下移和拖拽排序共用。 */
async function submitLessonOrder(chapterId: string, ordered: string[]) {
  busy.value = true
  try {
    await reorderCourseLessons(props.courseId, chapterId, ordered)
    emit('changed')
  } catch (cause) {
    notify.error(courseErrorMessage(cause))
  } finally {
    busy.value = false
  }
}

/** 上移或下移课时：在同一章节内交换位置并提交该章节的完整课时顺序。 */
async function moveLesson(chapter: CourseChapter, index: number, offset: number) {
  if (props.disabled || busy.value) {
    return
  }
  const target = index + offset
  if (target < 0 || target >= chapter.lessons.length) {
    return
  }
  const ordered = chapter.lessons.map(lesson => lesson.lessonId)
  const swapped = ordered[index]
  ordered[index] = ordered[target]
  ordered[target] = swapped
  await submitLessonOrder(chapter.chapterId, ordered)
}

function onLessonDragStart(event: DragEvent, chapter: CourseChapter, lesson: CourseLesson) {
  if (props.disabled || busy.value || pressOnControl) {
    pressOnControl = false
    event.preventDefault()
    return
  }
  pressOnControl = false
  draggingLesson.value = {chapterId: chapter.chapterId, lessonId: lesson.lessonId}
  lessonDropTarget.value = null
  startDrag(event, lesson.lessonId, event.currentTarget as HTMLElement)
}

function onLessonDragEnd() {
  draggingLesson.value = null
  lessonDropTarget.value = null
}

/** 仅支持同一章节内的课时拖动排序，跨章节拖动不显示落点，松手也不会提交。 */
function onLessonDragOver(event: DragEvent, chapter: CourseChapter, lesson: CourseLesson) {
  const drag = draggingLesson.value
  if (!drag || drag.chapterId !== chapter.chapterId || drag.lessonId === lesson.lessonId) {
    return
  }
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  lessonDropTarget.value = {
    targetId: lesson.lessonId,
    position: event.clientY < rect.top + rect.height / 2 ? 'before' : 'after',
  }
}

/** 松手后按落点计算课时新顺序，顺序有变化才调用排序接口。 */
async function onLessonDrop(chapter: CourseChapter) {
  const drag = draggingLesson.value
  const target = lessonDropTarget.value
  draggingLesson.value = null
  lessonDropTarget.value = null
  if (!drag || !target || drag.chapterId !== chapter.chapterId) {
    return
  }
  const current = chapter.lessons.map(lesson => lesson.lessonId)
  const ordered = reorderIds(current, drag.lessonId, target)
  if (isSameOrder(ordered, current)) {
    return
  }
  await submitLessonOrder(chapter.chapterId, ordered)
}

function lessonDragClass(lesson: CourseLesson) {
  return {
    dragging: draggingLesson.value?.lessonId === lesson.lessonId,
    'drop-before': lessonDropTarget.value?.targetId === lesson.lessonId
        && lessonDropTarget.value.position === 'before',
    'drop-after': lessonDropTarget.value?.targetId === lesson.lessonId
        && lessonDropTarget.value.position === 'after',
  }
}
</script>

<template>
  <section class="structure">
    <div class="structure-head">
      <div>
        <h2>章节与课时</h2>
        <small>共 {{ chapters.length }} 章 · {{ totalLessons }} 课时</small>
      </div>
      <button type="button" class="add-button" :disabled="disabled || busy" @click="openAddChapter">
        <Plus :size="16"/>
        新增章节
      </button>
    </div>

    <p v-if="!chapters.length" class="structure-empty">
      <template v-if="disabled">这门课程还没有章节内容。</template>
      <template v-else>还没有章节，点击「新增章节」开始编排课程内容。</template>
    </p>

    <article v-for="(chapter, chapterIndex) in chapters" :key="chapter.chapterId" class="chapter"
             :class="chapterDragClass(chapter)" @dragover.prevent="onChapterDragOver($event, chapter)"
             @drop.prevent="onChapterDrop(chapter)">
      <header :draggable="!disabled && !busy" @mousedown="onDragPressStart"
              @dragstart="onChapterDragStart($event, chapter)" @dragend="onChapterDragEnd">
        <span v-if="!disabled" class="drag-handle" title="按住标题或拖拽手柄拖动章节" aria-hidden="true">
          <GripVertical :size="15" aria-hidden="true"/>
        </span>
        <div class="toggle" role="button" tabindex="0" :aria-expanded="isOpen(chapter.chapterId)"
             @click="toggleChapter(chapter.chapterId)" @keydown.enter.prevent="toggleChapter(chapter.chapterId)"
             @keydown.space.prevent="toggleChapter(chapter.chapterId)">
          <component :is="isOpen(chapter.chapterId) ? ChevronDown : ChevronRight" :size="17" aria-hidden="true"/>
          <strong>{{ chapter.title }}</strong>
          <small>{{ chapter.lessons.length }} 课时</small>
        </div>
        <div v-if="!disabled" class="chapter-actions">
          <button type="button" title="上移章节" aria-label="上移章节" :disabled="chapterIndex === 0 || busy"
                  @click="moveChapter(chapterIndex, -1)">
            <ChevronUp :size="15"/>
          </button>
          <button type="button" title="下移章节" aria-label="下移章节"
                  :disabled="chapterIndex === chapters.length - 1 || busy"
                  @click="moveChapter(chapterIndex, 1)">
            <ChevronDown :size="15"/>
          </button>
          <button type="button" :disabled="busy" @click="openEditChapter(chapter)">
            <PencilLine :size="14"/>
            重命名
          </button>
          <button type="button" class="danger" :disabled="busy" @click="removeChapter(chapter)">
            <Trash2 :size="14"/>
            删除
          </button>
        </div>
      </header>

      <div v-if="isOpen(chapter.chapterId)" class="lessons" @dragover.prevent
           @drop.prevent="onLessonDrop(chapter)">
        <p v-if="!chapter.lessons.length" class="lessons-empty">这个章节还没有课时。</p>
        <div v-for="(lesson, lessonIndex) in chapter.lessons" :key="lesson.lessonId" class="lesson-item"
             :class="lessonDragClass(lesson)" :draggable="!disabled && !busy"
             @mousedown="onDragPressStart"
             @dragover.prevent="onLessonDragOver($event, chapter, lesson)"
             @drop.prevent="onLessonDrop(chapter)"
             @dragstart="onLessonDragStart($event, chapter, lesson)" @dragend="onLessonDragEnd">
          <span v-if="!disabled" class="drag-handle" title="按住课时行或拖拽手柄拖动课时" aria-hidden="true">
            <GripVertical :size="15" aria-hidden="true"/>
          </span>
          <span class="type">{{ lessonTypeLabels[lesson.contentType] ?? lesson.contentType }}</span>
          <div class="lesson-main">
            <b>{{ lesson.title }}</b>
            <small>
              时长：{{ formatDuration(lesson.durationSeconds) }} ·
              {{ lesson.freePreview ? '可试看' : '不可试看' }}
            </small>
          </div>
          <div v-if="!disabled" class="lesson-actions">
            <button type="button" title="上移课时" aria-label="上移课时" :disabled="lessonIndex === 0 || busy"
                    @click="moveLesson(chapter, lessonIndex, -1)">
              <ChevronUp :size="14"/>
            </button>
            <button type="button" title="下移课时" aria-label="下移课时"
                    :disabled="lessonIndex === chapter.lessons.length - 1 || busy"
                    @click="moveLesson(chapter, lessonIndex, 1)">
              <ChevronDown :size="14"/>
            </button>
            <button type="button" :disabled="busy" @click="openEditLesson(chapter.chapterId, lesson)">
              编辑
            </button>
            <button type="button" class="danger" :disabled="busy"
                    @click="removeLesson(chapter.chapterId, lesson)">
              删除
            </button>
          </div>
        </div>
        <button v-if="!disabled" type="button" class="add-lesson" :disabled="busy"
                @click="openAddLesson(chapter.chapterId)">
          <Plus :size="15"/>
          新增课时
        </button>
      </div>
    </article>

    <dialog ref="chapterDialog" class="course-dialog" aria-labelledby="chapter-dialog-title">
      <form @submit.prevent="saveChapter" @input="chapterError = ''">
        <div class="dialog-head">
          <h2 id="chapter-dialog-title">{{ chapterMode === 'add' ? '新增章节' : '重命名章节' }}</h2>
          <button type="button" aria-label="关闭" @click="chapterDialog?.close()">
            <X :size="18"/>
          </button>
        </div>
        <label>章节名称
          <input v-model="chapterDraft.title" autofocus required maxlength="120"
                 placeholder="例如：第一章 初识 Vue"/>
        </label>
        <p v-if="chapterError" class="glass-error" role="alert">
          <AlertCircle aria-hidden="true"/>
          {{ chapterError }}
        </p>
        <div class="buttons">
          <button type="button" @click="chapterDialog?.close()">取消</button>
          <button type="submit" class="save" :disabled="busy">{{ busy ? '保存中…' : '保存' }}</button>
        </div>
      </form>
    </dialog>

    <dialog ref="lessonDialog" class="course-dialog" aria-labelledby="lesson-dialog-title">
      <form @submit.prevent="saveLesson" @input="lessonError = ''">
        <div class="dialog-head">
          <h2 id="lesson-dialog-title">{{ lessonMode === 'add' ? '新增课时' : '编辑课时' }}</h2>
          <button type="button" aria-label="关闭" @click="lessonDialog?.close()">
            <X :size="18"/>
          </button>
        </div>
        <label>课时名称
          <input v-model="lessonDraft.title" autofocus required maxlength="120"
                 placeholder="例如：1.1 环境准备与项目创建"/>
        </label>
        <div class="field">
          <span class="field-label">内容类型</span>
          <GlassSelect v-model="lessonDraft.contentType" label="内容类型" :options="contentTypeOptions"/>
        </div>
        <div class="field">
          <span class="field-label">内容文件</span>
          <LessonFileUploader v-model="lessonDraft.contentUrl" v-model:pending="lessonDraft.pendingFile"
                              :content-type="lessonDraft.contentType"/>
        </div>
        <label>预计时长（分钟）
          <input v-model="lessonDraft.durationMinutes" type="number" step="any" min="0" max="1440"
                 inputmode="decimal" placeholder="选填，0 表示未设置"/>
        </label>
        <label class="check">
          <input v-model="lessonDraft.freePreview" type="checkbox"/>
          <span>允许试看</span>
        </label>
        <p v-if="lessonError" class="glass-error" role="alert">
          <AlertCircle aria-hidden="true"/>
          {{ lessonError }}
        </p>
        <div class="buttons">
          <button type="button" @click="lessonDialog?.close()">取消</button>
          <button type="submit" class="save" :disabled="busy">{{ busy ? '保存中…' : '保存' }}</button>
        </div>
      </form>
    </dialog>
  </section>
</template>

<style scoped>
.structure {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.structure-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.structure-head h2 {
  font-size: 17px;
}

.structure-head small {
  display: block;
  margin-top: 2px;
}

.add-button, .save {
  gap: 6px;
  padding: 9px 16px;
  border-radius: 22px;
  color: white;
  background: var(--action);
  font-size: 13px;
}

.add-button:disabled, .save:disabled {
  opacity: .6;
  cursor: not-allowed;
}

.structure-empty, .lessons-empty {
  padding: 20px;
  text-align: center;
  color: var(--muted);
  background: #fff8f0b8;
  border-radius: 14px;
  font-size: 13px;
}

.chapter {
  border: 1px solid #ffffffb3;
  border-radius: 16px;
  background: #fffaf4c4;
  overflow: hidden;
  transition: box-shadow .15s ease, opacity .15s ease;
}

.chapter.dragging {
  opacity: .55;
}

/* 拖拽章节时用内侧阴影在目标章节顶部或底部画出插入位置，不改变布局高度。 */
.chapter.drop-before {
  box-shadow: inset 0 3px 0 #ff9c62;
}

.chapter.drop-after {
  box-shadow: inset 0 -3px 0 #ff9c62;
}

/* 课程管理页面里的课时行使用独立类名，避免和旧演示页面的全局 .lesson 样式冲突。 */
.drag-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 24px;
  height: 28px;
  border-radius: 8px;
  color: #a89485;
  cursor: grab;
  user-select: none;
  transition: background-color .15s ease, color .15s ease;
}

.drag-handle:hover {
  background: #ffe9d9;
  color: #b8481a;
}

.drag-handle:active {
  cursor: grabbing;
}

.chapter > header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 12px;
}

.toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 180px;
  min-width: 0;
  text-align: left;
  justify-content: flex-start;
  padding: 6px 4px;
  color: inherit;
  cursor: pointer;
}

.toggle strong {
  font-size: 14px;
  overflow-wrap: anywhere;
}

.toggle small {
  white-space: nowrap;
}

.toggle svg {
  flex: none;
  color: #8b7462;
}

.chapter-actions, .lesson-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

.chapter-actions button, .lesson-actions button, .add-lesson {
  gap: 4px;
  padding: 5px 10px;
  border: 1px solid #e2c8b3b3;
  border-radius: 999px;
  background: #ffffffc9;
  font-size: 12px;
  white-space: nowrap;
}

.chapter-actions button:disabled, .lesson-actions button:disabled, .add-lesson:disabled {
  opacity: .45;
  cursor: not-allowed;
}

.chapter-actions .danger, .lesson-actions .danger {
  color: #963119;
}

.lessons {
  border-top: 1px solid #6745251a;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 整个章节标题栏和整行课时都能按住拖动，不再只限于左侧手柄；操作按钮仍保持点击手势。 */
.chapter > header[draggable="true"], .lesson-item[draggable="true"] {
  cursor: grab;
  user-select: none;
}

.chapter > header[draggable="true"]:active, .lesson-item[draggable="true"]:active {
  cursor: grabbing;
}

.chapter > header[draggable="true"] button:not(:disabled), .lesson-item[draggable="true"] button:not(:disabled) {
  cursor: pointer;
}

.lesson-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 12px;
  background: #ffffffba;
  border: 1px solid #ffffffd1;
  transition: box-shadow .15s ease, opacity .15s ease, background-color .15s ease;
}

.lesson-item.dragging {
  opacity: .55;
}

/* 拖拽课时时在目标课时上方或下方画出插入线，落在列表间隙里也能看清。 */
.lesson-item.drop-before {
  box-shadow: 0 -3px 0 #ff9c62;
}

.lesson-item.drop-after {
  box-shadow: 0 3px 0 #ff9c62;
}

.type {
  flex: none;
  padding: 3px 9px;
  border-radius: 999px;
  background: #ffe9d9;
  color: #a13a12;
  font-size: 12px;
}

.lesson-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.lesson-main b {
  font-size: 13px;
  font-weight: 550;
  overflow-wrap: anywhere;
}

.lesson-main small {
  font-size: 12px;
}

.add-lesson {
  align-self: flex-start;
  color: var(--brand);
}

.course-dialog {
  width: min(480px, 94vw);
  padding: 24px;
  color: inherit;
  border-radius: 24px;
  border: 1px solid #ffffffcf;
  background: #fff9f1ed;
  backdrop-filter: blur(30px);
  box-shadow: 0 24px 80px #2c190e33;
}

.course-dialog::backdrop {
  background: #21170f52;
}

.dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.dialog-head button {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #fff9;
}

.course-dialog label, .course-dialog .field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 13px;
  margin-block: 12px;
}

/* 课时弹窗里的原生输入框样式；GlassSelect 自带边框、高度与圆角，不能在这里重复叠加，否则会出现双层框并溢出遮挡下方字段。 */
.course-dialog input:not([type="checkbox"]), .course-dialog textarea {
  width: 100%;
  font: inherit;
  padding: 9px 12px;
  height: 42px;
  border: 1px solid #483a2926;
  border-radius: 12px;
  background: #fffc;
  color: inherit;
}

.course-dialog .check {
  flex-direction: row;
  align-items: center;
  gap: 8px;
}

.course-dialog .check input {
  width: 17px;
  height: 17px;
  accent-color: var(--brand);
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
}

.buttons button:first-child {
  border: 1px solid #483a2926;
  background: #fffc;
}

@media (max-width: 720px) {
  .lesson-item {
    flex-wrap: wrap;
  }

  .lesson-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
