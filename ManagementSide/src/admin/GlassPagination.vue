<script setup lang="ts">
import {nextTick, ref} from 'vue'
import {Check, ChevronDown, ChevronLeft, ChevronRight} from 'lucide-vue-next'
import {ClickOutside as vClickOutside} from 'element-plus'

const page = defineModel<number>('page', {required: true})
const pageSize = defineModel<number>('pageSize', {required: true})
const props = withDefaults(defineProps<{
  pages: number;
  total: number;
  noun: string;
  measure?: string;
  sizes?: number[]
}>(), {
  measure: '位',
  sizes: () => [10, 50, 100, 200, 500],
})
const open = ref(false)
const trigger = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()

function close() {
  open.value = false
}

function dismiss() {
  close()
  trigger.value?.focus()
}

function focusOption(index: number) {
  const options = menu.value?.querySelectorAll('button')
  options?.[(index + props.sizes.length) % props.sizes.length]?.focus()
}

async function show() {
  open.value = true
  await nextTick()
  focusOption(props.sizes.indexOf(pageSize.value))
}

function choose(size: number) {
  pageSize.value = size
  dismiss()
}

function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) close()
}
</script>

<template>
  <nav class="pagination" aria-label="分页">
    <span class="record-count" aria-live="polite">共 <span :key="total" class="data-number">{{ total }}</span> {{ measure }}{{ noun }}</span>
    <div v-click-outside="close" class="picker" @focusout="onFocusOut" @keydown.esc.stop.prevent="dismiss">
      <button ref="trigger" class="glass size" aria-haspopup="listbox" :aria-expanded="open"
              :aria-label="'每页展示条数，当前 ' + pageSize + ' 条'" @mousedown.prevent
              @click="open ? dismiss() : show()" @keydown.down.prevent="show" @keydown.up.prevent="show">
        {{ pageSize }} 条/页
        <ChevronDown :size="15"/>
      </button>
      <Transition name="float">
        <div v-if="open" ref="menu" class="glass options" role="listbox" aria-label="每页展示条数"
             @keydown.home.prevent="focusOption(0)" @keydown.end.prevent="focusOption(-1)">
          <button v-for="(size, i) in props.sizes" :key="size" role="option" :aria-selected="size === pageSize"
                  tabindex="-1" @keydown.down.prevent="focusOption(i + 1)" @keydown.up.prevent="focusOption(i - 1)"
                  @mousedown.prevent @click="choose(size)">
            {{ size }} 条/页
            <Check v-if="size === pageSize" :size="15" :stroke-width="2.5"/>
          </button>
        </div>
      </Transition>
    </div>
    <div class="glass pager">
      <button aria-label="上一页" :disabled="page <= 1" @click="page--">
        <ChevronLeft :size="16"/>
      </button>
      <span aria-live="polite"><b :key="page" class="data-number">{{ page }}</b> / {{ pages }}</span>
      <button aria-label="下一页" :disabled="page >= pages" @click="page++">
        <ChevronRight :size="16"/>
      </button>
    </div>
  </nav>
</template>

<style scoped>
.pagination, .pager {
  display: flex;
  align-items: center;
  gap: 8px;
}

.pagination {
  flex: none;
  flex-wrap: wrap;
  justify-content: flex-end;
  margin-top: 12px;
  font-size: 13px;
}

.record-count {
  margin-right: auto;
}

.glass {
  background: linear-gradient(135deg, #ffffffa8, #fff9f348);
  border: 1px solid #ffffff9c;
  border-radius: 24px;
  box-shadow: inset 0 1px 1px #fffc, inset 0 -1px 2px #ffffff75, 0 3px 9px #4a301814;
  -webkit-backdrop-filter: blur(20px) saturate(145%);
  backdrop-filter: blur(20px) saturate(145%);
}

.picker {
  position: relative;
  z-index: 2;
}

.size {
  height: 38px;
  padding: 0 13px;
  gap: 9px;
}

.size svg {
  transition: transform .2s;
}

.size[aria-expanded=true] svg {
  transform: rotate(180deg);
}

.size[aria-expanded=true], .size:hover, .pager button:enabled:hover {
  background-color: #fffa;
  color: var(--brand);
}

.options {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  width: 124px;
  padding: 5px;
  border-radius: 20px;
  background-color: #fff7ee70;
  box-shadow: inset 0 1px 2px #fff, 0 10px 32px #3c281b29, 0 2px 5px #3c281b12;
  transform-origin: bottom left;
}

.options button {
  width: 100%;
  height: 36px;
  justify-content: space-between;
  padding: 0 12px;
  border-radius: 15px;
}

.options button:hover, .options button:focus-visible {
  background: #fff9;
  color: var(--brand);
  outline-offset: -2px;
}

.options button[aria-selected=true] {
  background: var(--highlight);
  color: var(--brand);
  font-weight: 600;
}

.pager {
  padding: 3px;
  color: var(--muted);
}

.pager span {
  min-width: 40px;
  text-align: center;
  word-spacing: 2px;
}

.pager b {
  color: var(--charcoal);
}

.pager button {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: #ffffff85;
  color: var(--charcoal);
}

.pager button:disabled {
  opacity: .4;
  cursor: default;
}

@media (prefers-reduced-motion: no-preference) {
  .float-enter-active, .float-leave-active {
    transition: opacity .16s, transform .16s;
  }

  .float-enter-from, .float-leave-to {
    opacity: 0;
    transform: translateY(5px) scale(.96);
  }
}

@container (max-width: 460px) {
  .pagination, .pager {
    gap: 4px;
    font-size: 12px;
  }

  .size {
    padding: 0 9px;
    gap: 4px;
  }
}

@container (max-width: 340px) {
  .record-count {
    flex-basis: 100%;
  }

  .picker {
    margin-right: auto;
  }
}

@media (max-height: 650px) {
  .pagination {
    margin-top: 6px;
  }
}
</style>
