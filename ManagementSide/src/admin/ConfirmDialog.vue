<script setup lang="ts">
import {computed, nextTick, ref, type Component} from 'vue'
import {CircleHelp, ShieldAlert, TriangleAlert} from 'lucide-vue-next'
import type {ConfirmOptions, ConfirmTone} from './confirm'

/**
 * 应用内确认弹窗：用原生 dialog 替掉浏览器自带的 confirm，视觉与管理台暖色玻璃风格一致。
 * 组件由 confirm.ts 全局挂载一次，通过 open() 排队展示，等待用户选择后以 Promise 返回结果。
 */
/** 确认框结果：无输入项时返回是否确认，有输入项时返回去除首尾空白的输入文本，取消统一返回 false / null。 */
type ConfirmResult = boolean | string | null

interface QueuedConfirm {
  options: ConfirmOptions
  resolve: (result: ConfirmResult) => void
}

const queue: QueuedConfirm[] = []
let current: QueuedConfirm | null = null

const dialog = ref<HTMLDialogElement>()
const cancelButton = ref<HTMLButtonElement>()
const inputEl = ref<HTMLTextAreaElement>()
const view = ref<ConfirmOptions | null>(null)
/** 输入框当前文本与校验错误；每次打开新的确认请求时重置。 */
const entered = ref('')
const inputError = ref('')

const tone = computed<ConfirmTone>(() => view.value?.tone ?? 'primary')
const icon = computed<Component>(() => {
  const custom = view.value?.icon
  if (custom) {
    return custom
  }
  if (tone.value === 'danger') {
    return ShieldAlert
  }
  if (tone.value === 'warning') {
    return TriangleAlert
  }
  return CircleHelp
})

/** 展示确认框并等待用户选择；同一时间只保留一个顶层弹窗，后续请求排队展示。 */
function open(options: ConfirmOptions): Promise<ConfirmResult> {
  return new Promise(resolve => {
    queue.push({options, resolve})
    void showNext()
  })
}

/** 展示队列中的下一个确认请求；当前已有弹窗时等它关闭后再继续。 */
async function showNext() {
  if (current || !queue.length) {
    return
  }
  const request = queue.shift()
  if (!request) {
    return
  }
  current = request
  view.value = request.options
  entered.value = request.options.input?.initialValue ?? ''
  inputError.value = ''
  await nextTick()
  const el = dialog.value
  if (!el) {
    settle(false)
    return
  }
  if (!el.open) {
    el.showModal()
  }
  if (request.options.input) {
    // 需要填写内容时直接聚焦输入框，用户填完即可确认。
    inputEl.value?.focus()
  } else {
    // 默认聚焦取消按钮，避免直接回车执行删除等不可恢复操作。
    cancelButton.value?.focus()
  }
}

/** 点击确认：带输入项时先做必填与长度校验，通过后把输入内容作为结果；否则直接返回 true。 */
function submit() {
  const currentView = view.value
  if (!currentView) {
    return
  }
  const input = currentView.input
  if (!input) {
    settle(true)
    return
  }
  const value = entered.value.trim()
  if (input.required !== false && !value) {
    inputError.value = `请填写${input.label}`
    inputEl.value?.focus()
    return
  }
  if (input.maxLength && entered.value.length > input.maxLength) {
    inputError.value = `${input.label}不能超过 ${input.maxLength} 个字符`
    inputEl.value?.focus()
    return
  }
  settle(value)
}

/** 关闭确认框并按用户选择结束当前请求，再继续处理排队中的下一个请求。 */
function settle(result: ConfirmResult) {
  const request = current
  if (!request) {
    return
  }
  current = null
  view.value = null
  entered.value = ''
  inputError.value = ''
  if (dialog.value?.open) {
    dialog.value.close()
  }
  request.resolve(result)
  void nextTick(() => showNext())
}

/** 按 Esc 时不走浏览器默认关闭，统一交给 settle 结束请求并继续队列。 */
function onCancel(event: Event) {
  event.preventDefault()
  settle(false)
}

/** 点击遮罩区域视为取消；点击内容区时事件目标是内部元素，不会命中 dialog 自身。 */
function onBackdropClick(event: MouseEvent) {
  if (event.target === dialog.value) {
    settle(false)
  }
}

defineExpose({open})
</script>

<template>
  <dialog ref="dialog" class="confirm-dialog" :class="['tone-' + tone, { 'has-input': !!view?.input }]"
          aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-message"
          @cancel="onCancel" @click="onBackdropClick">
    <div v-if="view" class="confirm-card">
      <div class="confirm-body">
        <span class="confirm-icon" aria-hidden="true">
          <component :is="icon" :size="20"/>
        </span>
        <div class="confirm-text">
          <h2 id="confirm-dialog-title">{{ view.title || '请确认操作' }}</h2>
          <p id="confirm-dialog-message" class="confirm-message">{{ view.message }}</p>
          <p v-if="view.hint" class="confirm-hint">{{ view.hint }}</p>
        </div>
      </div>
      <label v-if="view.input" class="confirm-field" :class="{ invalid: !!inputError }">
        <span class="confirm-field-label">
          {{ view.input.label }}<em v-if="view.input.required !== false" aria-hidden="true">*</em>
        </span>
        <textarea ref="inputEl" v-model="entered" :maxlength="view.input.maxLength"
                  :placeholder="view.input.placeholder" :rows="view.input.rows ?? 3"
                  :aria-invalid="!!inputError" @input="inputError = ''"
                  @keydown.enter.ctrl.prevent="submit" @keydown.enter.meta.prevent="submit"></textarea>
        <span class="confirm-field-foot">
          <span class="confirm-field-note" :role="inputError ? 'alert' : undefined">
            {{ inputError || view.input.hint || '' }}
          </span>
          <span v-if="view.input.maxLength" class="confirm-field-count">
            {{ entered.length }}/{{ view.input.maxLength }}
          </span>
        </span>
      </label>
      <div class="confirm-actions">
        <button ref="cancelButton" type="button" class="confirm-cancel" @click="settle(false)">
          {{ view.cancelText || '取消' }}
        </button>
        <button type="button" class="confirm-submit" @click="submit">
          {{ view.confirmText || '确定' }}
        </button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.confirm-dialog {
  width: min(460px, calc(100vw - 32px));
  max-width: none;
  max-height: 90dvh;
  margin: auto;
  padding: 0;
  color: inherit;
  border: 1px solid #ffffffcf;
  border-radius: 24px;
  background: #fff9f1f2;
  -webkit-backdrop-filter: blur(30px);
  backdrop-filter: blur(30px);
  box-shadow: 0 24px 80px #2c190e33,
  0 4px 16px #2c190e14;
  overflow: hidden;
}

.confirm-dialog::backdrop {
  background: #21170f52;
}

.confirm-dialog[open] {
  animation: confirm-pop .2s cubic-bezier(.2, .8, .2, 1);
}

.confirm-dialog[open]::backdrop {
  animation: confirm-fade .2s ease;
}

@keyframes confirm-pop {
  from {
    opacity: 0;
    transform: translateY(6px) scale(.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

@keyframes confirm-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.confirm-card {
  padding: 22px 24px 20px;
}

.confirm-body {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}

/* 语气图标：圆形渐变底与高光，颜色随 primary / warning / danger 变化。 */
.confirm-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  color: #fff;
  box-shadow: inset 0 1px 0 #ffffff66, 0 6px 14px #2c190e1f;
}

.tone-primary .confirm-icon {
  background: linear-gradient(140deg, #ff9a5f, var(--accent));
}

.tone-warning .confirm-icon {
  background: linear-gradient(140deg, #ffc266, #d9820d);
}

.tone-danger .confirm-icon {
  background: linear-gradient(140deg, #ef7a5c, #a43721);
}

.confirm-text {
  flex: 1;
  min-width: 0;
}

.confirm-text h2 {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: #2b231e;
}

.confirm-message {
  margin-top: 6px;
  font-size: 13.5px;
  line-height: 1.65;
  color: #4f463f;
  overflow-wrap: anywhere;
}

.confirm-hint {
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.6;
  color: #7a6b5f;
  overflow-wrap: anywhere;
}

.confirm-dialog.has-input {
  width: min(500px, calc(100vw - 32px));
}

/* 确认框内的选填/必填输入区：与暖色玻璃卡片一致，校验失败时边框与提示变红。 */
.confirm-field {
  display: block;
  margin-top: 16px;
}

.confirm-field-label {
  display: block;
  margin-bottom: 6px;
  font-size: 12.5px;
  font-weight: 500;
  color: #4f463f;
}

.confirm-field-label em {
  margin-left: 3px;
  color: #b94226;
  font-style: normal;
}

.confirm-field textarea {
  display: block;
  width: 100%;
  min-height: 82px;
  padding: 10px 12px;
  border: 1px solid #d9c2b1;
  border-radius: 14px;
  background: #fffdfa;
  color: #2b231e;
  font: inherit;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
  outline: none;
  transition: border-color .18s ease, box-shadow .18s ease;
}

.confirm-field textarea:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px #e06a2b29;
}

.confirm-field.invalid textarea {
  border-color: #c9553a;
  box-shadow: 0 0 0 3px #c9553a1f;
}

.confirm-field-foot {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: #7a6b5f;
}

.confirm-field.invalid .confirm-field-note {
  color: #a3341f;
}

.confirm-field-count {
  flex: none;
  color: #9b8b7f;
  font-variant-numeric: tabular-nums;
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

.confirm-actions button {
  padding: 9px 18px;
  border-radius: 22px;
  font-size: 13px;
  line-height: 1.4;
  white-space: nowrap;
  transition: background-color .2s, color .2s, box-shadow .2s, transform .2s;
}

.confirm-actions button:focus-visible {
  outline: 3px solid var(--spark);
  outline-offset: 2px;
}

.confirm-cancel {
  border: 1px solid #483a2926;
  background: #fffc;
  color: #4f463f;
}

.confirm-cancel:hover {
  background: #fff;
  border-color: #d6b399;
  color: var(--brand);
}

.confirm-submit {
  border: 1px solid transparent;
  color: #fff;
  background: var(--action);
  box-shadow: 0 6px 16px #b9391333;
}

.confirm-submit:hover {
  filter: brightness(1.05);
}

.tone-warning .confirm-submit {
  background: linear-gradient(115deg, #b4600f, #d9820d);
  box-shadow: 0 6px 16px #b4600f33;
}

.tone-danger .confirm-submit {
  background: linear-gradient(115deg, #9c2f1a, #b94226);
  box-shadow: 0 6px 16px #9c2f1a33;
}

.confirm-actions button:active {
  transform: translateY(1px);
}

@media (max-width: 520px) {
  .confirm-card {
    padding: 18px;
  }

  .confirm-actions {
    flex-wrap: wrap;
  }

  .confirm-actions button {
    flex: 1 1 auto;
  }
}

@media (prefers-reduced-motion: reduce) {
  .confirm-dialog[open],
  .confirm-dialog[open]::backdrop {
    animation: none;
  }
}
</style>
