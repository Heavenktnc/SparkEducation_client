<script setup lang="ts">
import {nextTick, ref} from 'vue'
import {AlertCircle, Ban, PencilLine, Plus, RefreshCw, X} from 'lucide-vue-next'
import {notify} from '@/utils/notify'
import {confirmAction} from '@/admin/confirm'
import {
  courseErrorMessage,
  createCourseCategory,
  listCourseCategories,
  updateCourseCategory,
  updateCourseCategoryStatus,
  type CourseCategory
} from '@/api/adminCourses'

/**
 * 课程分类管理弹窗：展示全部分类及其课程数量，支持新增、改名、调整排序值和启用/停用。
 * 每次变更成功后重新拉取分类列表并通知父页面刷新筛选选项。
 */
const emit = defineEmits<{ changed: [] }>()

const dialog = ref<HTMLDialogElement>()
const categories = ref<CourseCategory[]>([])
const loading = ref(false)
const loadError = ref('')
const busy = ref(false)
const error = ref('')
const newDraft = ref({name: '', sortOrder: '0'})
const editingId = ref('')
const editDraft = ref({name: '', sortOrder: '0'})

/** 把排序值输入解析为非负整数，非法时返回 null。 */
function parseSortOrder(text: string): number | null {
  const value = Number(text.trim())
  if (text.trim() === '' || !Number.isInteger(value) || value < 0) {
    return null
  }
  return value
}

/** 校验分类表单的名称和排序值，返回可提交的数据，校验失败时写入错误提示并返回 null。 */
function validateDraft(draft: { name: string; sortOrder: string }): { name: string; sortOrder: number } | null {
  const name = draft.name.trim()
  if (!name) {
    error.value = '请填写分类名称。'
    return null
  }
  if (name.length > 30) {
    error.value = '分类名称不能超过 30 个字符。'
    return null
  }
  const sortOrder = parseSortOrder(draft.sortOrder)
  if (sortOrder === null) {
    error.value = '排序值需为不小于 0 的整数。'
    return null
  }
  return {name, sortOrder}
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    categories.value = await listCourseCategories()
  } catch (cause) {
    loadError.value = courseErrorMessage(cause, '分类列表加载失败，请稍后重试。')
  } finally {
    loading.value = false
  }
}

/** 打开分类管理弹窗并加载最新分类；新增分类的排序值默认排在当前最大排序值之后。 */
async function open() {
  error.value = ''
  loadError.value = ''
  editingId.value = ''
  newDraft.value = {name: '', sortOrder: '0'}
  await nextTick()
  if (!dialog.value?.open) {
    dialog.value?.showModal()
  }
  await load()
  if (!loadError.value) {
    const maxSort = categories.value.reduce((max, item) => Math.max(max, item.sortOrder), 0)
    newDraft.value.sortOrder = String(categories.value.length ? maxSort + 10 : 10)
  }
}

function close() {
  if (!busy.value) {
    dialog.value?.close()
  }
}

function onCancel(event: Event) {
  if (busy.value) {
    event.preventDefault()
  }
}

function onClosed() {
  categories.value = []
  editingId.value = ''
  error.value = ''
  loadError.value = ''
  busy.value = false
}

async function create() {
  if (busy.value) {
    return
  }
  error.value = ''
  const payload = validateDraft(newDraft.value)
  if (!payload) {
    return
  }
  busy.value = true
  try {
    await createCourseCategory({...payload, enabled: true})
    notify.success('已新增分类')
    newDraft.value = {name: '', sortOrder: String(payload.sortOrder + 10)}
    await load()
    emit('changed')
  } catch (cause) {
    error.value = courseErrorMessage(cause)
  } finally {
    busy.value = false
  }
}

function startEdit(item: CourseCategory) {
  if (busy.value) {
    return
  }
  editingId.value = item.categoryId
  editDraft.value = {name: item.name, sortOrder: String(item.sortOrder)}
  error.value = ''
}

function cancelEdit() {
  if (busy.value) {
    return
  }
  editingId.value = ''
  error.value = ''
}

async function saveEdit(item: CourseCategory) {
  if (busy.value) {
    return
  }
  error.value = ''
  const payload = validateDraft(editDraft.value)
  if (!payload) {
    return
  }
  busy.value = true
  try {
    await updateCourseCategory(item.categoryId, payload)
    editingId.value = ''
    notify.success('已保存分类')
    await load()
    emit('changed')
  } catch (cause) {
    error.value = courseErrorMessage(cause)
  } finally {
    busy.value = false
  }
}

/** 启用或停用分类；停用前确认，说明停用只影响后续新建和变更归属，不影响已有课程展示。 */
async function toggle(item: CourseCategory) {
  if (busy.value) {
    return
  }
  if (item.enabled) {
    const confirmed = await confirmAction({
      title: '停用分类',
      message: `确定停用分类「${item.name}」吗？`,
      hint: '停用后新建或变更课程时不能再选择该分类，已有课程不受影响。',
      confirmText: '停用',
      tone: 'warning',
      icon: Ban,
    })
    if (!confirmed) {
      return
    }
  }
  error.value = ''
  busy.value = true
  try {
    await updateCourseCategoryStatus(item.categoryId, !item.enabled)
    notify.success(item.enabled ? '已停用分类' : '已启用分类')
    await load()
    emit('changed')
  } catch (cause) {
    error.value = courseErrorMessage(cause)
  } finally {
    busy.value = false
  }
}

defineExpose({open})
</script>

<template>
  <dialog ref="dialog" class="category-dialog" aria-labelledby="category-dialog-title" @cancel="onCancel"
          @close="onClosed">
    <div class="dialog-head">
      <h2 id="category-dialog-title">分类管理</h2>
      <button type="button" aria-label="关闭" :disabled="busy" @click="close">
        <X :size="18"/>
      </button>
    </div>
    <p class="tip">分类只支持启用或停用，不支持删除；停用后已有课程仍正常展示，新建或变更课程时不能再选择。</p>

    <form class="add-row" @submit.prevent="create" @input="error = ''">
      <input v-model="newDraft.name" maxlength="30" placeholder="新增分类名称" aria-label="新增分类名称"/>
      <input v-model="newDraft.sortOrder" class="order-input" type="number" min="0" step="1" inputmode="numeric"
             placeholder="排序" aria-label="新增分类排序值"/>
      <button type="submit" class="save" :disabled="busy || loading">
        <Plus :size="15"/>
        {{ busy ? '处理中…' : '新增分类' }}
      </button>
    </form>

    <p v-if="error" class="glass-error" role="alert">
      <AlertCircle aria-hidden="true"/>
      {{ error }}
    </p>

    <div class="category-body">
      <p v-if="loading && !categories.length" class="loading">正在加载分类…</p>
      <template v-else-if="loadError">
        <p class="glass-error" role="alert">
          <AlertCircle aria-hidden="true"/>
          {{ loadError }}
        </p>
        <div class="retry-row">
          <button type="button" class="retry" :disabled="loading" @click="load">
            <RefreshCw :size="14"/>
            重新加载
          </button>
        </div>
      </template>
      <p v-else-if="!categories.length" class="loading">还没有分类，请在上方新增分类。</p>
      <ul v-else class="category-list">
        <li v-for="item in categories" :key="item.categoryId">
          <template v-if="editingId === item.categoryId">
            <input v-model="editDraft.name" maxlength="30" aria-label="分类名称" @input="error = ''"/>
            <input v-model="editDraft.sortOrder" class="order-input" type="number" min="0" step="1"
                   inputmode="numeric" aria-label="排序值" @input="error = ''"/>
            <div class="row-actions">
              <button type="button" class="save" :disabled="busy" @click="saveEdit(item)">
                {{ busy ? '保存中…' : '保存' }}
              </button>
              <button type="button" :disabled="busy" @click="cancelEdit">取消</button>
            </div>
          </template>
          <template v-else>
            <div class="info">
              <b>{{ item.name }}</b>
              <small>排序 {{ item.sortOrder }} · {{ item.courseCount }} 门课程</small>
            </div>
            <span class="state" :class="{off: !item.enabled}">{{ item.enabled ? '已启用' : '已停用' }}</span>
            <div class="row-actions">
              <button type="button" :disabled="busy || editingId !== ''" @click="startEdit(item)">
                <PencilLine :size="13"/>
                编辑
              </button>
              <button type="button" :class="item.enabled ? 'disable' : 'enable'" :disabled="busy"
                      @click="toggle(item)">
                {{ item.enabled ? '停用' : '启用' }}
              </button>
            </div>
          </template>
        </li>
      </ul>
    </div>
  </dialog>
</template>

<style scoped>
.category-dialog {
  width: min(660px, 96vw);
  max-height: 90dvh;
  padding: 24px;
  color: inherit;
  border-radius: 24px;
  border: 1px solid #ffffffcf;
  background: #fff9f1ed;
  backdrop-filter: blur(30px);
  box-shadow: 0 24px 80px #2c190e33;
}

.category-dialog::backdrop {
  background: #21170f52;
}

.category-dialog[open] {
  display: flex;
  flex-direction: column;
}

.dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
  flex: none;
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

.tip {
  margin: 0 0 12px;
  padding: 9px 12px;
  border-radius: 12px;
  background: #fff1e4b8;
  color: #6b5446;
  font-size: 12px;
  line-height: 1.55;
  flex: none;
}

.add-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  flex: none;
}

.add-row input, .category-list input {
  font: inherit;
  font-size: 13px;
  height: 40px;
  padding: 0 12px;
  border: 1px solid #483a2926;
  border-radius: 12px;
  background: #fffc;
  color: inherit;
  min-width: 0;
}

.add-row input:not(.order-input) {
  flex: 1 1 160px;
}

.order-input {
  width: 84px;
  flex: none;
}

.add-row input:focus, .category-list input:focus {
  outline: none;
  border-color: #ff9c62;
  box-shadow: 0 0 0 3px #ff8a4c2b;
}

.save {
  gap: 5px;
  padding: 9px 16px;
  border-radius: 22px;
  color: white;
  background: var(--action);
  font-size: 13px;
  white-space: nowrap;
}

.save:disabled {
  opacity: .6;
  cursor: not-allowed;
}

.category-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  margin-top: 14px;
  padding-right: 2px;
  scrollbar-width: thin;
  scrollbar-color: #69504180 transparent;
}

.loading {
  padding: 28px 0;
  text-align: center;
  color: var(--muted);
  font-size: 13px;
}

.retry-row {
  display: flex;
  justify-content: center;
}

.retry {
  gap: 5px;
  padding: 8px 14px;
  border-radius: 20px;
  border: 1px solid #e2c8b3b3;
  background: #ffffffb8;
  font-size: 13px;
  color: var(--brand);
}

.category-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.category-list li {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: 14px;
  background: #fffaf4c4;
  border: 1px solid #ffffffb3;
}

.category-list li > input:not(.order-input) {
  flex: 1 1 140px;
}

.info {
  flex: 1;
  min-width: 0;
}

.info b {
  display: block;
  font-size: 14px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.info small {
  display: block;
  margin-top: 2px;
}

.state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  color: #075f50;
  background: #defff0b5;
  border-radius: 20px;
  white-space: nowrap;
  font-size: 12px;
}

.state::before {
  content: '';
  height: 6px;
  width: 6px;
  border-radius: 50%;
  background: currentColor;
}

.state.off {
  background: #fff0e2bc;
  color: #953d20;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.row-actions button {
  gap: 4px;
  padding: 6px 12px;
  border: 1px solid #e2c8b3b3;
  border-radius: 999px;
  background: #ffffffb8;
  font-size: 12.5px;
  white-space: nowrap;
}

.row-actions button:hover:not(:disabled) {
  background: #fff;
  border-color: #d6b399;
  box-shadow: 0 4px 12px #6b3a1a1a;
}

.row-actions button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.row-actions .disable {
  color: #963119;
}

.row-actions .enable {
  color: var(--brand);
}

@media (max-width: 560px) {
  .category-dialog {
    padding: 18px;
  }

  .row-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
