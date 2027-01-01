<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {FileText, Film, RefreshCw, Trash2, Upload} from 'lucide-vue-next'
import type {LessonContentType} from '@/api/adminCourses'

/**
 * 课时内容文件上传控件：按课时内容类型选择本地文件并展示文件信息，支持更换、取消选择和移除。
 * 与封面上传一致，当前阶段只做本地选择，文件如何保管和上传尚未接入：选中的文件通过 v-model:pending
 * 交给课时弹窗，保存前由弹窗拦截提示；后续接入上传服务后，在 acceptFile 中调用上传接口，把返回的
 * 文件地址写入 contentUrl 并清空 pendingFile 即可。
 */
const props = withDefaults(defineProps<{
  contentType: LessonContentType
  disabled?: boolean
}>(), {disabled: false})

const contentUrl = defineModel<string>({default: ''})
const pendingFile = defineModel<File | null>('pending', {default: null})

const isVideo = computed(() => props.contentType === 'VIDEO')

/** 视频与图文各自允许的文件大小上限，与界面提示文案保持一致。 */
const MAX_VIDEO_SIZE = 500 * 1024 * 1024
const MAX_TEXT_SIZE = 50 * 1024 * 1024

const fileInput = ref<HTMLInputElement>()
const localError = ref('')
const dragging = ref(false)

const accept = computed(() => isVideo.value
    ? 'video/*,.mp4,.webm,.mov,.m4v,.ogv'
    : 'image/*,application/pdf,text/plain,text/markdown,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.md,.txt,.pdf,.doc,.docx')
const hint = computed(() => isVideo.value
    ? '支持 MP4 / WebM / MOV，单个不超过 500MB'
    : '支持 PDF、图片、Word、Markdown、TXT，单个不超过 50MB')
const maxSize = computed(() => (isVideo.value ? MAX_VIDEO_SIZE : MAX_TEXT_SIZE))
const hasFile = computed(() => Boolean(pendingFile.value || contentUrl.value.trim()))

/** 已有内容地址只展示链接末段的文件名（旧数据为 http 链接），解析失败时退回显示原地址。 */
const existingName = computed(() => {
  const url = contentUrl.value.trim()
  if (!url) {
    return ''
  }
  try {
    const parsed = new URL(url)
    const last = decodeURIComponent(parsed.pathname.split('/').filter(Boolean).pop() ?? '')
    return last || parsed.hostname
  } catch {
    return url
  }
})

/** 内容类型切换后，之前选择的文件可能不再匹配，清空并提示重新选择。 */
watch(() => props.contentType, () => {
  const file = pendingFile.value
  if (file && !isAccepted(file)) {
    pendingFile.value = null
    localError.value = `内容类型已切换为${isVideo.value ? '视频' : '图文'}，请重新选择匹配的文件。`
  }
})

/** 按当前内容类型判断文件是否允许选择，对浏览器未提供 MIME 类型的文件用扩展名兜底。 */
function isAccepted(file: File) {
  const type = file.type
  const name = file.name.toLowerCase()
  if (isVideo.value) {
    return type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv|mkv|avi)$/.test(name)
  }
  return type.startsWith('image/')
      || ['application/pdf', 'text/plain', 'text/markdown', 'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(type)
      || /\.(md|txt|pdf|doc|docx|ppt|pptx)$/.test(name)
}

/** 打开系统文件选择框，只读状态下不响应。 */
function pick() {
  if (props.disabled) {
    return
  }
  localError.value = ''
  fileInput.value?.click()
}

/** 校验文件类型与大小，通过后写入待上传文件。 */
function acceptFile(file: File) {
  localError.value = ''
  if (!isAccepted(file)) {
    localError.value = isVideo.value
        ? '请选择视频文件（MP4、WebM、MOV 等）。'
        : '请选择图文文件（PDF、图片、Word、Markdown 或 TXT）。'
    return
  }
  if (file.size > maxSize.value) {
    localError.value = isVideo.value ? '视频文件不能超过 500MB。' : '图文文件不能超过 50MB。'
    return
  }
  pendingFile.value = file
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // 清空选择记录，保证再次选择同一个文件时仍会触发 change 事件。
  input.value = ''
  if (file) {
    acceptFile(file)
  }
}

function onDragOver() {
  if (props.disabled) {
    return
  }
  dragging.value = true
}

function onDragLeave(event: DragEvent) {
  const next = event.relatedTarget as Node | null
  if (!next || !(event.currentTarget as HTMLElement).contains(next)) {
    dragging.value = false
  }
}

function onDrop(event: DragEvent) {
  dragging.value = false
  if (props.disabled) {
    return
  }
  const file = event.dataTransfer?.files?.[0]
  if (file) {
    acceptFile(file)
  }
}

/** 放弃本次新选择的文件，恢复到已保存的文件或空状态。 */
function discardPending() {
  pendingFile.value = null
  localError.value = ''
}

/** 移除已保存的文件：清空内容地址，保存课时后生效。 */
function removeFile() {
  pendingFile.value = null
  contentUrl.value = ''
  localError.value = ''
}

/** 把字节数格式化为 KB 或 MB，便于用户确认所选文件大小。 */
function formatSize(bytes: number) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}
</script>

<template>
  <div class="lesson-file" :class="{disabled, dragging}" @dragover.prevent="onDragOver"
       @dragleave.prevent="onDragLeave" @drop.prevent="onDrop">
    <input ref="fileInput" type="file" hidden :accept="accept" :disabled="disabled" @change="onFileChange"/>

    <template v-if="hasFile">
      <div class="file-row">
        <span class="file-icon" :class="{video: isVideo}" aria-hidden="true">
          <component :is="isVideo ? Film : FileText" :size="18"/>
        </span>
        <div class="file-meta">
          <div class="title-row">
            <strong class="name">{{ pendingFile ? pendingFile.name : existingName }}</strong>
            <span v-if="pendingFile" class="tag pending">本地选择 · 待上传</span>
            <span v-else class="tag saved">已保存文件</span>
          </div>
          <p v-if="pendingFile" class="hint">
            {{ formatSize(pendingFile.size) }} · 上传服务尚未接入，当前仅本地选择，暂不能保存。
          </p>
          <p v-else class="hint link">{{ contentUrl.trim() }}</p>
        </div>
      </div>
      <div v-if="!disabled" class="actions">
        <button type="button" class="pick" @click="pick">
          <RefreshCw :size="13" aria-hidden="true"/>
          更换文件
        </button>
        <button v-if="pendingFile" type="button" class="drop" @click="discardPending">取消选择</button>
        <button v-else type="button" class="drop" @click="removeFile">
          <Trash2 :size="13" aria-hidden="true"/>
          移除文件
        </button>
      </div>
    </template>

    <button v-else-if="!disabled" type="button" class="empty" @click="pick">
      <Upload :size="20" aria-hidden="true"/>
      <strong>点击或拖拽上传{{ isVideo ? '视频' : '图文' }}文件</strong>
      <span>{{ hint }}</span>
    </button>
    <div v-else class="empty readonly">
      <Upload :size="20" aria-hidden="true"/>
      <span>未设置内容文件</span>
    </div>

    <p v-if="localError" class="local-error" role="alert">{{ localError }}</p>
  </div>
</template>

<style scoped>
.lesson-file {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.file-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid #483a2926;
  border-radius: 12px;
  background: #fffc;
  transition: border-color .18s, background .18s;
}

.file-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #ffe9d9;
  color: #a13a12;
}

.file-icon.video {
  background: #ffe3d2;
  color: #b8481a;
}

.file-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  max-width: 100%;
}

.name {
  font-size: 13px;
  color: #3a322d;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.tag {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  white-space: nowrap;
}

.tag.pending {
  background: #fff0d8;
  color: #9a5a08;
}

.tag.saved {
  background: #defff0b5;
  color: #075f50;
}

.hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: #8a7a6d;
}

.hint.link {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 100%;
}

.actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.pick, .drop {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 6px 12px;
  border-radius: 16px;
  border: 1px solid #e2c8b3b3;
  background: #ffffffb8;
  color: inherit;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  transition: background .18s, border-color .18s, box-shadow .18s;
}

.pick:hover, .drop:hover {
  background: #fff;
  border-color: #d6b399;
  box-shadow: 0 4px 12px #6b3a1a1a;
}

.drop {
  color: #8a4a32;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
  min-height: 88px;
  padding: 12px 16px;
  border: 1px dashed #d9c0aa;
  border-radius: 12px;
  background: #fffaf4b3;
  color: #7a6555;
  font: inherit;
  font-size: 13px;
  text-align: center;
  cursor: pointer;
  transition: border-color .18s, background .18s, color .18s;
}

.empty strong {
  font-size: 13px;
  font-weight: 600;
}

.empty span {
  font-size: 12px;
  color: #8a7a6d;
  overflow-wrap: anywhere;
}

.empty svg {
  color: #b8a596;
}

.empty.readonly {
  cursor: default;
  background: #f5efe9;
  border-style: solid;
  border-color: #483a291a;
  color: #6d625a;
}

button.empty:hover {
  border-color: #ff9c62;
  background: #fff3e7;
  color: #a3541f;
}

button.empty:hover span {
  color: #a3541f;
}

button.empty:hover svg {
  color: #e07833;
}

.lesson-file.dragging .empty, .lesson-file.dragging .file-row {
  border-color: #ff9c62;
  background: #fff3e7;
}

.local-error {
  margin: 0;
  font-size: 12px;
  color: #a3341f;
}
</style>
