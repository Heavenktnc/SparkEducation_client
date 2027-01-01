<script setup lang="ts">
import {computed, ref, watch} from 'vue'
import {AlertCircle} from 'lucide-vue-next'
import GlassSelect from '../GlassSelect.vue'
import CoverUploader from './CoverUploader.vue'
import type {CourseCategory, CoursePayload} from '@/api/adminCourses'
import type {AdminUser} from '@/api/adminUsers'
import {courseLevelOptions} from './courseMeta'

/**
 * 课程基本信息表单，负责名称、分类、难度、讲师、课程封面和简介的展示与前端校验。
 * 只读状态下不渲染下拉选择器，所有输入框禁用，避免误改已锁定课程。
 */
const props = withDefaults(defineProps<{
  categories: CourseCategory[]
  teachers: AdminUser[]
  disabled?: boolean
}>(), {disabled: false})

const emit = defineEmits<{
  (e: 'pending-cover-change', pending: boolean): void
}>()

const model = defineModel<CoursePayload>({required: true})
const error = ref('')
/** 用户在封面上传控件中新选择、尚未上传到服务器的本地图片。 */
const pendingCover = ref<File | null>(null)

/** 本地封面选择变化时通知父级，便于编辑页把「选择了新封面但尚未保存」计入未保存状态。 */
watch(pendingCover, (file) => {
  emit('pending-cover-change', Boolean(file))
})

/** 分类下拉选项：只列启用分类，同时保留当前课程已选择的停用或未知分类，防止只读展示和保存时丢失原值。 */
const categoryOptions = computed(() => {
  const options: { label: string; value: string }[] = [{label: '请选择分类', value: ''}]
  for (const item of props.categories) {
    if (item.enabled || item.categoryId === model.value.categoryId) {
      options.push({label: item.enabled ? item.name : `${item.name}（已停用）`, value: item.categoryId})
    }
  }
  if (model.value.categoryId && !options.some(item => item.value === model.value.categoryId)) {
    options.push({label: `${model.value.categoryId}（未知分类）`, value: model.value.categoryId})
  }
  return options
})

/** 讲师下拉选项：只列启用中的教师账号，同时保留当前课程已选择的停用或未知讲师，避免编辑其他字段时被迫换人。 */
const teacherOptions = computed(() => {
  const options: { label: string; value: string }[] = [{label: '请选择讲师', value: ''}]
  for (const user of props.teachers) {
    if (user.role !== 'TEACHER') {
      continue
    }
    if (user.enabled || user.userId === model.value.teacherId) {
      options.push({
        label: user.enabled ? user.displayName : `${user.displayName}（已停用）`,
        value: user.userId,
      })
    }
  }
  if (model.value.teacherId && !options.some(item => item.value === model.value.teacherId)) {
    options.push({label: `${model.value.teacherId}（未知教师）`, value: model.value.teacherId})
  }
  return options
})

const categoryName = computed(() => categoryOptions.value.find(item => item.value === model.value.categoryId)?.label ?? '未选择')
const teacherName = computed(() => teacherOptions.value.find(item => item.value === model.value.teacherId)?.label ?? '未选择')
const levelName = computed(() => courseLevelOptions.find(item => item.value === model.value.level)?.label ?? '未选择')

/** 校验表单并返回是否通过，失败时在表单内展示具体中文原因。 */
function validate(): boolean {
  error.value = ''
  const title = model.value.title.trim()
  if (!title) {
    error.value = '请填写课程名称。'
    return false
  }
  if (title.length > 60) {
    error.value = '课程名称不能超过 60 个字符。'
    return false
  }
  const summary = model.value.summary.trim()
  if (summary.length > 500) {
    error.value = '课程简介不能超过 500 个字符。'
    return false
  }
  const coverUrl = model.value.coverUrl.trim()
  if (coverUrl.length > 500) {
    error.value = '封面地址不能超过 500 个字符。'
    return false
  }
  if (coverUrl && !/^https?:\/\/\S+$/.test(coverUrl)) {
    error.value = '封面地址必须是 http:// 或 https:// 开头的链接。'
    return false
  }
  if (pendingCover.value) {
    // 上传服务尚未接入，先拦截保存避免用户误以为新封面已经保存；接入后改为上传并回填 coverUrl。
    error.value = '封面图片上传服务尚未接入，新选择的封面暂不能保存；请点击「取消选择」后再保存。'
    return false
  }
  if (!model.value.categoryId) {
    error.value = '请选择课程分类。'
    return false
  }
  if (!model.value.teacherId) {
    error.value = '请选择讲师。'
    return false
  }
  if (!model.value.level) {
    error.value = '请选择课程难度。'
    return false
  }
  return true
}

/** 重置内部临时状态：弹窗重新打开时清空本地封面选择和错误提示，表单数据由父级重置。 */
function reset() {
  error.value = ''
  pendingCover.value = null
}

defineExpose({validate, reset})
</script>

<template>
  <div class="basic-form" @input="error = ''">
    <label class="full">
      <span>课程名称</span>
      <input v-model="model.title" :disabled="disabled" maxlength="60" required
             placeholder="例如：从零搭建 Vue 3 应用" autocomplete="off"/>
    </label>
    <div class="field">
      <span class="field-label">课程分类</span>
      <GlassSelect v-if="!disabled" v-model="model.categoryId" label="课程分类" :options="categoryOptions"
                   @update:model-value="error = ''"/>
      <div v-else class="readonly-value">{{ categoryName }}</div>
    </div>
    <div class="field">
      <span class="field-label">课程难度</span>
      <GlassSelect v-if="!disabled" v-model="model.level" label="课程难度" :options="courseLevelOptions"
                   @update:model-value="error = ''"/>
      <div v-else class="readonly-value">{{ levelName }}</div>
    </div>
    <div class="field">
      <span class="field-label">讲师</span>
      <GlassSelect v-if="!disabled" v-model="model.teacherId" label="讲师" :options="teacherOptions"
                   @update:model-value="error = ''"/>
      <div v-else class="readonly-value">{{ teacherName }}</div>
    </div>
    <div class="full field">
      <span class="field-label">课程封面</span>
      <CoverUploader v-model="model.coverUrl" v-model:pending="pendingCover" :disabled="disabled"
                     @update:pending="error = ''"/>
    </div>
    <label class="full">
      <span>课程简介</span>
      <textarea v-model="model.summary" :disabled="disabled" maxlength="500" rows="4"
                placeholder="选填，介绍课程适合人群、学习目标和主要内容"></textarea>
      <small>{{ model.summary.length }} / 500</small>
    </label>
    <p v-if="error" class="glass-error full" role="alert">
      <AlertCircle aria-hidden="true"/>
      {{ error }}
    </p>
  </div>
</template>

<style scoped>
.basic-form {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px 18px;
}

.basic-form label, .basic-form .field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 13px;
  min-width: 0;
}

.basic-form .full {
  grid-column: 1 / -1;
}

.basic-form label > span, .field-label {
  color: #5b4f46;
  font-size: 12px;
}

.basic-form input, .basic-form textarea, .readonly-value {
  width: 100%;
  font: inherit;
  padding: 9px 12px;
  border: 1px solid #483a2926;
  border-radius: 12px;
  background: #fffc;
  color: inherit;
}

.basic-form input, .readonly-value {
  height: 42px;
}

.basic-form textarea {
  resize: vertical;
  min-height: 92px;
  line-height: 1.55;
}

.basic-form input:disabled, .basic-form textarea:disabled {
  background: #f5efe9;
  color: #6d625a;
  cursor: not-allowed;
}

.basic-form label small {
  align-self: flex-end;
  margin-top: -2px;
}

.readonly-value {
  display: flex;
  align-items: center;
  background: #f5efe9;
  color: #6d625a;
  overflow-wrap: anywhere;
}

.basic-form input:focus, .basic-form textarea:focus {
  outline: none;
  border-color: #ff9c62;
  box-shadow: 0 0 0 3px #ff8a4c2b;
}

.basic-form .full .glass-error {
  margin: 0;
}

@media (max-width: 860px) {
  .basic-form {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .basic-form {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
