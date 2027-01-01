<script setup lang="ts" generic="T extends string | number | boolean">
import {computed, nextTick, ref, useId} from 'vue'
import {Check, ChevronDown} from 'lucide-vue-next'

/** 单个下拉选项：label 用于展示，value 写回 v-model。 */
interface Choice {
  label: string
  value: T
}

const props = withDefaults(defineProps<{
  /** 全部可选项，顺序即下拉列表的展示顺序。 */
  options: readonly Choice[]
  /** 读屏软件朗读用的控件名称，例如「筛选角色」。 */
  label: string
  /** 胶囊圆角样式，用于筛选工具栏；默认是表单内联样式。 */
  pill?: boolean
}>(), {pill: false})

const model = defineModel<T>({required: true})

const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()
const open = ref(false)
const up = ref(false)
const active = ref(-1)
const listId = useId()

const selectedIndex = computed(() => props.options.findIndex(item => item.value === model.value))
const currentLabel = computed(() => props.options[selectedIndex.value]?.label ?? '')
const activeId = computed(() => open.value && active.value >= 0 ? optionId(active.value) : undefined)

/** 每个选项的唯一 id，供 aria-activedescendant 指向当前高亮项。 */
function optionId(index: number) {
  return `${listId}-${index}`
}

/** 下拉展开期间监听外部点击、窗口缩放和 Esc 键。 */
function bind() {
  document.addEventListener('pointerdown', outside, true)
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', escape, true)
}

function unbind() {
  document.removeEventListener('pointerdown', outside, true)
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', escape, true)
}

/** 窗口尺寸变化后触发按钮位置会改变，直接收起下拉。 */
function resize() {
  close()
}

/** 点击组件外部时收起下拉。 */
function outside(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) close()
}

/** 对话框里按 Esc 只收起下拉，不关闭外层弹窗。 */
function escape(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) {
    event.preventDefault()
    event.stopPropagation()
    close(true)
  }
}

function close(refocus = false) {
  if (!open.value) {
    return
  }
  open.value = false
  active.value = -1
  unbind()
  if (refocus) {
    trigger.value?.focus()
  }
}

async function show() {
  if (open.value) {
    return
  }
  open.value = true
  active.value = Math.max(selectedIndex.value, 0)
  bind()
  await nextTick()
  const box = trigger.value?.getBoundingClientRect()
  const height = menu.value?.offsetHeight ?? 0
  const host = root.value?.closest('dialog')
  const bounds = host ? host.getBoundingClientRect() : {top: 0, bottom: window.innerHeight}
  const below = box ? bounds.bottom - box.bottom : 0
  const above = box ? box.top - bounds.top : 0
  // 下方空间不够且上方更宽裕时向上展开，避免被弹窗或视口底部裁掉。
  up.value = below < height + 16 && above > below
  scrollActive()
}

/** 让键盘高亮的选项保持在列表可视区域内。 */
function scrollActive() {
  const item = menu.value?.children[active.value] as HTMLElement | undefined
  item?.scrollIntoView({block: 'nearest'})
}

function move(step: number) {
  const last = props.options.length - 1
  active.value = Math.min(last, Math.max(0, active.value + step))
  scrollActive()
}

function choose(item?: Choice) {
  if (!item) {
    return
  }
  model.value = item.value
  close(true)
}

function press(event: KeyboardEvent) {
  if (!open.value) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      show()
    }
    return
  }
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      move(1)
      break
    case 'ArrowUp':
      event.preventDefault()
      move(-1)
      break
    case 'Home':
      event.preventDefault()
      active.value = 0
      scrollActive()
      break
    case 'End':
      event.preventDefault()
      active.value = props.options.length - 1
      scrollActive()
      break
    case 'Enter':
    case ' ':
      event.preventDefault()
      choose(props.options[active.value])
      break
    case 'Tab':
      close()
      break
  }
}

/** 焦点移出组件（例如按 Tab 或点击其他输入框）时收起下拉。 */
function blur(event: FocusEvent) {
  if (!root.value?.contains(event.relatedTarget as Node | null)) close()
}
</script>

<template>
  <div ref="root" class="glass-select" :class="{ open, up, pill }" @focusout="blur">
    <button ref="trigger" type="button" class="trigger" role="combobox" aria-haspopup="listbox"
            :aria-expanded="open" :aria-label="label" :aria-controls="listId" :aria-activedescendant="activeId"
            @click="open ? close() : show()" @keydown="press">
      <span>{{ currentLabel }}</span>
      <ChevronDown :size="15" aria-hidden="true"/>
    </button>
    <!-- 选项按下时阻止默认聚焦行为，避免触发按钮 focusout 先把菜单收起导致点击落空。 -->
    <ul v-if="open" :id="listId" ref="menu" class="menu" role="listbox" :aria-label="label">
      <li v-for="(item, index) in options" :id="optionId(index)" :key="String(item.value)" role="option"
          :aria-selected="item.value === model" :data-active="index === active"
          @pointerenter="active = index" @mousedown.prevent @click="choose(item)">
        <span>{{ item.label }}</span>
        <Check v-if="item.value === model" :size="15" aria-hidden="true"/>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.glass-select {
  position: relative;
  width: 100%;
  font-size: 13px;
  line-height: 1.4;
  color: #211d1a;
}

.trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  height: 42px;
  padding: 0 12px;
  font: inherit;
  color: inherit;
  text-align: left;
  background: #fffc;
  border: 1px solid #483a2926;
  border-radius: 12px;
  cursor: pointer;
}

.trigger > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trigger svg {
  flex: none;
  color: #7b6d62;
  transition: transform .2s ease, color .2s ease;
}

.trigger:hover {
  border-color: #483a2947;
  background: #fff;
}

.open .trigger {
  border-color: #ff9c62;
  background: #fff;
  box-shadow: 0 0 0 3px #ff8a4c2b;
}

.open .trigger svg {
  transform: rotate(180deg);
  color: #c4531f;
}

/* 筛选工具栏里的胶囊样式，宽度跟随文字由外层控制。 */
.pill {
  width: auto;
}

.pill .trigger {
  height: 42px;
  padding: 0 14px 0 16px;
  background: var(--tile);
  border-color: var(--line);
  border-radius: 28px;
}

.pill .trigger:hover {
  background: #fffaf5;
  border-color: #ffcfab;
}

.menu {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 6px);
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 240px;
  margin: 0;
  padding: 5px;
  overflow: auto;
  list-style: none;
  background: #fffaf4f2;
  border: 1px solid #ffffffd9;
  border-radius: 14px;
  box-shadow: inset 0 1px #fff, 0 16px 36px -12px #5a2f1238, 0 2px 8px #5a2f1214;
  backdrop-filter: blur(24px) saturate(160%);
  transform-origin: top center;
  animation: drop-in .15s ease both;
  scrollbar-width: thin;
  scrollbar-color: #69504180 transparent;
}

.up .menu {
  top: auto;
  bottom: calc(100% + 6px);
  transform-origin: bottom center;
  animation-name: drop-in-up;
}

.pill .menu {
  right: auto;
  width: max-content;
  min-width: 100%;
  max-width: 260px;
}

.menu li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex: none;
  padding: 9px 11px;
  border-radius: 10px;
  cursor: pointer;
  transition: background-color .12s ease, color .12s ease;
}

.menu li[data-active=true] {
  background: #ffe9d9;
}

.menu li[aria-selected=true] {
  color: #b8481a;
  font-weight: 600;
}

.menu li svg {
  flex: none;
  color: var(--brand, #ff6b35);
}

/* 展开时从触发按钮一侧滑出，收起直接隐藏。 */
@keyframes drop-in {
  from {
    opacity: 0;
    transform: translateY(-6px) scale(.97);
  }
}

@keyframes drop-in-up {
  from {
    opacity: 0;
    transform: translateY(6px) scale(.97);
  }
}
</style>
