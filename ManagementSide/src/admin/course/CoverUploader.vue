<script setup lang="ts">
import {computed, onUnmounted, ref, watch} from 'vue'
import {ImagePlus, RefreshCw, Trash2} from 'lucide-vue-next'

/**
 * 课程封面上传控件：点击或拖拽选择本地图片并即时预览，支持更换与移除。
 * 当前阶段只做本地选择与预览，文件如何保管和上传尚未接入：选中的文件通过 v-model:pending 交给表单，
 * 由表单在保存前拦截提示；后续接入上传服务后，在 acceptFile 中调用上传接口，把返回的图片地址写入
 * coverUrl 并清空 pendingFile 即可。
 */
const props = withDefaults(defineProps<{disabled?: boolean}>(), {disabled: false})
const coverUrl = defineModel<string>({default: ''})
const pendingFile = defineModel<File | null>('pending', {default: null})

/** 图片大小上限 5MB，与提示文案保持一致。 */
const MAX_SIZE = 5 * 1024 * 1024
/** 允许选择的图片类型，与服务端后续接入的图片格式保持同一口径。 */
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

const fileInput = ref<HTMLInputElement>()
const localError = ref('')
const previewUrl = ref('')
const imgError = ref(false)
const dragging = ref(false)

const displayUrl = computed(() => previewUrl.value || coverUrl.value.trim())
const hasImage = computed(() => Boolean(displayUrl.value) && !imgError.value)

/** 待上传文件变化时同步创建或释放本地预览地址，避免切换图片时残留旧的内存链接。 */
watch(pendingFile, (file) => {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }
  if (file) {
    previewUrl.value = URL.createObjectURL(file)
    imgError.value = false
    localError.value = ''
  }
})

/** 封面地址变化时重置加载失败标记，例如保存成功后回填或清空封面。 */
watch(displayUrl, () => {
  imgError.value = false
})

onUnmounted(() => {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
  }
})

/** 打开系统文件选择框，只读状态下不响应。 */
function pick() {
  if (props.disabled) {
    return
  }
  localError.value = ''
  fileInput.value?.click()
}

/** 校验图片类型与大小，通过后写入待上传文件，由 watch 生成预览。 */
function acceptFile(file: File) {
  localError.value = ''
  if (!ACCEPTED_TYPES.includes(file.type)) {
    localError.value = '仅支持 JPG、PNG、WebP 或 GIF 格式的图片。'
    return
  }
  if (file.size > MAX_SIZE) {
    localError.value = '图片大小不能超过 5MB。'
    return
  }
  pendingFile.value = file
}

function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  // 清空选择记录，保证再次选择同一个文件时仍能触发 change 事件。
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

/** 放弃本次新选择的图片，恢复到原有封面或空状态。 */
function discardPending() {
  pendingFile.value = null
  localError.value = ''
}

/** 移除封面：同时清空已保存的封面链接和待上传文件。 */
function removeCover() {
  pendingFile.value = null
  coverUrl.value = ''
  localError.value = ''
}

/** 把字节数格式化为 MB，便于用户确认所选文件大小。 */
function formatSize(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
</script>

<template>
  <div class="cover-uploader" :class="{disabled, dragging}" @dragover.prevent="onDragOver"
       @dragleave.prevent="onDragLeave" @drop.prevent="onDrop">
    <input ref="fileInput" type="file" hidden accept="image/jpeg,image/png,image/webp,image/gif"
           :disabled="disabled" @change="onFileChange"/>

    <template v-if="hasImage">
      <div class="thumb">
        <img :src="displayUrl" alt="课程封面预览" @error="imgError = true"/>
      </div>
      <div class="meta">
        <div class="title-row">
          <strong class="name">{{ pendingFile ? pendingFile.name : '当前封面' }}</strong>
          <span v-if="pendingFile" class="tag pending">本地预览 · 待上传</span>
          <span v-else class="tag saved">已上传图片</span>
        </div>
        <p v-if="pendingFile" class="hint">
          {{ formatSize(pendingFile.size) }} · 图片上传服务尚未接入，当前仅本地预览，暂不能保存到服务器。
        </p>
        <p v-else class="hint">支持 JPG / PNG / WebP / GIF，单张不超过 5MB，建议 16:9 横图。</p>
        <div v-if="!disabled" class="actions">
          <button type="button" class="pick" @click="pick">
            <RefreshCw :size="13" aria-hidden="true"/>
            {{ pendingFile ? '更换图片' : '更换封面' }}
          </button>
          <button v-if="pendingFile" type="button" class="drop" @click="discardPending">取消选择</button>
          <button v-if="coverUrl" type="button" class="drop" @click="removeCover">
            <Trash2 :size="13" aria-hidden="true"/>
            移除封面
          </button>
        </div>
      </div>
    </template>

    <template v-else>
      <button v-if="!disabled" type="button" class="empty" @click="pick">
        <ImagePlus :size="22" aria-hidden="true"/>
        <strong>点击上传封面</strong>
        <span>或将图片拖拽到此处，支持 JPG / PNG / WebP / GIF，单张不超过 5MB</span>
      </button>
      <div v-else class="empty readonly">
        <ImagePlus :size="22" aria-hidden="true"/>
        <span>{{ imgError ? '封面图片加载失败' : '未设置封面' }}</span>
      </div>
    </template>

    <p v-if="localError" class="local-error" role="alert">{{ localError }}</p>
  </div>
</template>

<style scoped>
.cover-uploader {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  min-width: 0;
}

.thumb {
  flex: none;
  width: 168px;
  height: 94px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid #483a2926;
  background: #f5efe9;
}

.thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.meta {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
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

.actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 2px;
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
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
  min-height: 104px;
  padding: 14px 16px;
  border: 1px dashed #d9c0aa;
  border-radius: 14px;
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

.cover-uploader.dragging .empty {
  border-color: #ff9c62;
  background: #fff3e7;
  color: #a3541f;
}

.local-error {
  flex: 1 0 100%;
  margin: 0;
  font-size: 12px;
  color: #a3341f;
}

@media (max-width: 560px) {
  .thumb {
    width: 128px;
    height: 72px;
  }
}
</style>
