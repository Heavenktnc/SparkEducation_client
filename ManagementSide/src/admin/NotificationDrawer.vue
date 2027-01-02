<script setup lang="ts">
import {computed, nextTick, onUnmounted, ref, watch} from 'vue'
import {useRouter} from 'vue-router'
import {
  ArrowLeft, ArrowUpRight, Bell, CheckCheck, ChevronLeft, ChevronRight, ClipboardCheck, Inbox,
  MailOpen, Maximize, Megaphone, Minimize, RefreshCw, Search, Send, Trash2, X,
} from 'lucide-vue-next'
import {type Notice, useNotificationStore} from '@/stores/notifications'
import {useUserStore} from '@/stores/user'
import {confirmAction} from './confirm'
import AnnouncementForm from './AnnouncementForm.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const user = useUserStore()
const store = useNotificationStore()
const drawer = ref<HTMLElement>()
const closeButton = ref<HTMLButtonElement>()
let lastFocus: HTMLElement | null = null
const list = ref<HTMLElement>()
const reader = ref<HTMLElement>()
const expanded = ref(false)
const composing = ref(false)
const search = ref('')
const selected = ref<Notice>()
const mobileDetail = ref(false)
const updating = ref(false)
const checked = ref<string[]>([])
const allChecked = computed(() => checked.value.length > 0 && checked.value.length === store.notices.length)
const hasUnread = computed(() => store.notices.some(item => item.unread && checked.value.includes(item.id)))

function togglePage() {
  checked.value = allChecked.value ? [] : store.notices.map(item => item.id)
}

async function batch(action: 'read' | 'delete') {
  const ids = [...checked.value]
  if (!ids.length || updating.value || store.busy) {
    return
  }
  if (action === 'delete') {
    const confirmed = await confirmAction({
      title: '批量删除通知',
      message: '确定删除选中的 ' + ids.length + ' 条通知吗？',
      hint: '仅从你的收件箱删除，无法恢复。关联的审核任务不受影响。',
      confirmText: '确认删除',
      tone: 'danger',
    })
    if (!confirmed || !props.open) {
      return
    }
  }
  updating.value = true
  try {
    if (await store.batch(ids, action)) {
      checked.value = []
      if (selected.value && ids.includes(selected.value.id)) {
        if (action === 'delete') {
          clearDetail()
        } else {
          selected.value = {...selected.value, unread: false}
        }
      }
    }
  } finally {
    updating.value = false
  }
}

// 拖动或用方向键调整抽屉宽度，不沿用原单列抽屉的窄宽度。
const WIDTH_KEY = 'admin-notice-center-width'
const MIN_WIDTH = 920
const width = ref(readWidth())
const resizing = ref(false)
let dragStartX = 0
let dragStartWidth = 0

function readWidth() {
  try {
    return Number(localStorage.getItem(WIDTH_KEY)) || 0
  } catch {
    return 0
  }
}

function clampWidth(value: number) {
  return Math.min(Math.max(Math.round(value), MIN_WIDTH), window.innerWidth - 24)
}

function persistWidth() {
  try {
    localStorage.setItem(WIDTH_KEY, String(width.value))
  } catch {
    // 忽略隐私模式等场景下的写入失败。
  }
}

/** 拖动左边缘时以指针横向位移反向计算宽度：向左拖变宽，向右拖变窄。 */
function startResize(event: PointerEvent) {
  if (event.pointerType === 'mouse' && event.button !== 0) {
    return
  }
  dragStartX = event.clientX
  dragStartWidth = drawer.value?.getBoundingClientRect().width ?? width.value
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  resizing.value = true
  document.body.style.cursor = 'col-resize'
  event.preventDefault()
}

function moveResize(event: PointerEvent) {
  if (!resizing.value) {
    return
  }
  width.value = clampWidth(dragStartWidth + (dragStartX - event.clientX))
}

function endResize(event: PointerEvent) {
  if (!resizing.value) {
    return
  }
  resizing.value = false
  document.body.style.cursor = ''
  const handle = event.currentTarget as HTMLElement
  if (handle.hasPointerCapture(event.pointerId)) {
    handle.releasePointerCapture(event.pointerId)
  }
  persistWidth()
}

/** 键盘调整：← 变宽、→ 变窄，按住 Shift 加速。 */
function keyResize(event: KeyboardEvent) {
  const step = event.shiftKey ? 48 : 16
  if (event.key === 'ArrowLeft') {
    width.value = clampWidth((drawer.value?.offsetWidth ?? MIN_WIDTH) + step)
  } else if (event.key === 'ArrowRight') {
    width.value = clampWidth(width.value - step)
  } else {
    return
  }
  event.preventDefault()
  persistWidth()
}


const categories = [
  {key: 'all', label: '收件箱', icon: Inbox},
  {key: 'review', label: '审核通知', icon: ClipboardCheck},
  {key: 'system', label: '系统通知', icon: Megaphone},
] as const
const states = [
  {key: undefined, label: '全部'},
  {key: false, label: '未读'},
  {key: true, label: '已读'},
] as const
const visibleNotices = computed(() => store.failed || (store.busy && !updating.value) ? [] : store.notices)
const pages = computed(() => Math.max(1, Math.ceil((store.inbox?.total ?? 0) / (store.inbox?.size || 1))))
// 首条仅供预览，点击后才标记已读。未读筛选刷新后保留刚刚打开的正文。
const detail = computed(() => {
  if (selected.value) {
    return store.notices.find(item => item.id === selected.value?.id) ?? selected.value
  }
  return store.notices[0]
})

function load(page = 1) {
  checked.value = []
  composing.value = false
  mobileDetail.value = false
  selected.value = undefined
  list.value?.scrollTo(0, 0)
  reader.value?.scrollTo(0, 0)
  void store.refresh(page)
}

function selectCategory(key: typeof store.filter) {
  store.filter = key
  load()
}

function selectState(state: boolean | undefined) {
  store.read = state
  load()
}

watch(search, (text, _, cleanup) => {
  if (!props.open || text.trim() === store.keyword) {
    return
  }
  const timer = window.setTimeout(() => {
    if (!props.open) {
      return
    }
    store.keyword = text.trim()
    load()
  }, 280)
  cleanup(() => window.clearTimeout(timer))
})

async function openNotice(item: Notice) {
  composing.value = false
  selected.value = item
  mobileDetail.value = true
  await nextTick()
  reader.value?.scrollTo(0, 0)
  if (item.unread) {
    await mark(item.id)
  }
}

async function mark(id?: string) {
  if (updating.value) {
    return
  }
  if (id && detail.value?.id === id) {
    selected.value = detail.value
  }
  updating.value = true
  try {
    if (await store.markRead(id)) {
      if (selected.value && (!id || selected.value.id === id)) {
        selected.value = {...selected.value, unread: false}
      }
    }
  } finally {
    updating.value = false
  }
}

function clearDetail() {
  selected.value = undefined
  mobileDetail.value = false
  reader.value?.scrollTo(0, 0)
}

// 另一端删除当前通知时关闭旧详情。未读视图中刚读完的消息仍可继续阅读。
watch(() => store.inbox, (page, previous) => {
  // 实时刷新只保留仍在本页的勾选项，新到通知不会被自动选中。
  const ids = new Set(page?.records.map(item => item.id))
  checked.value = page?.page === previous?.page ? checked.value.filter(id => ids.has(id)) : []
  const item = selected.value
  if (item && !updating.value && !(store.read === false && !item.unread)
      && !store.notices.some(notice => notice.id === item.id)) {
    clearDetail()
  }
})

async function remove(item: Notice) {
  if (updating.value) {
    return
  }
  const confirmed = await confirmAction({
    title: '删除通知',
    message: '确定删除“' + item.title + '”吗？',
    hint: '仅从你的收件箱删除，无法恢复。关联的审核任务不受影响。',
    confirmText: '删除',
    tone: 'danger',
  })
  if (!confirmed || !props.open) {
    return
  }
  updating.value = true
  try {
    if (await store.remove(item.id) && (!selected.value || selected.value.id === item.id)) {
      clearDetail()
    }
  } finally {
    updating.value = false
  }
}

function visitTask(path: string) {
  emit('close')
  void router.push(path)
}

function handleKey(event: KeyboardEvent) {
  if (event.target instanceof Element && event.target.closest('dialog[open]')) {
    return
  }
  if (event.key === 'Escape') {
    emit('close')
  }
  if (event.key !== 'Tab' || !drawer.value) {
    return
  }
  const focusable = Array.from(drawer.value.querySelectorAll<HTMLElement>(
      'button:enabled, input:enabled, select:enabled, textarea:enabled, [tabindex="0"]',
  )).filter(el => el.getClientRects().length)
  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  if (!drawer.value.contains(document.activeElement) || document.activeElement === (event.shiftKey ? first : last)) {
    event.preventDefault()
    const target = event.shiftKey ? last : first
    target?.focus()
  }
}

let previousOverflow = ''

function releaseDrawer() {
  window.removeEventListener('keydown', handleKey)
  if (resizing.value) {
    resizing.value = false
    document.body.style.cursor = ''
  }
  document.body.style.overflow = previousOverflow
  lastFocus?.focus({preventScroll: true})
  lastFocus = null
}

watch(() => props.open, async open => {
  if (!open) {
    if (lastFocus) {
      releaseDrawer()
    }
    return
  }
  lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : document.body
  window.addEventListener('keydown', handleKey)
  previousOverflow = document.body.style.overflow
  document.body.style.overflow = 'hidden'
  expanded.value = false
  store.filter = 'all'
  store.read = undefined
  search.value = store.keyword = ''
  load()
  await nextTick()
  if (props.open) {
    closeButton.value?.focus({preventScroll: true})
  }
}, {immediate: true})

onUnmounted(() => {
  if (lastFocus) {
    releaseDrawer()
  }
})
</script>

<template>
  <Teleport to="body">
    <Transition name="notice-scrim" appear>
      <div v-if="open" class="notice-scrim" @click="emit('close')"></div>
    </Transition>
    <Transition name="notice-drawer" appear>
      <aside v-if="open" ref="drawer" class="notice-drawer" role="dialog" aria-modal="true"
             aria-labelledby="notice-title" :class="{expanded, resizing, reading: mobileDetail || composing}"
             :style="width ? {'--notice-width': width + 'px'} : undefined">
        <div v-if="!expanded" class="resize-handle" role="separator" aria-orientation="vertical"
             aria-label="调整通知抽屉宽度" tabindex="0" @pointerdown="startResize" @pointermove="moveResize"
             @pointerup="endResize" @pointercancel="endResize" @keydown="keyResize"><span/></div>
        <div class="surface">
          <header class="topbar">
            <span class="title-icon"><Bell :size="18"/></span>
            <button v-if="mobileDetail || composing" class="tool back" type="button" aria-label="返回通知列表"
                    @click="mobileDetail = composing = false">
              <ArrowLeft :size="19"/>
            </button>
            <h2 id="notice-title">{{ composing ? '发送用户通知' : '通知' }}</h2>
            <button type="button" class="tool" aria-label="刷新通知" title="刷新通知" :disabled="store.busy"
                    @click="store.refresh()">
              <RefreshCw :size="17"/>
            </button>
            <button type="button" class="tool expand" :aria-label="expanded ? '还原窗口' : '最大化窗口'"
                    :title="expanded ? '还原窗口' : '最大化窗口'" @click="expanded = !expanded">
              <component :is="expanded ? Minimize : Maximize" :size="18"/>
            </button>
            <button ref="closeButton" type="button" class="tool" aria-label="关闭通知" title="关闭"
                    @click="emit('close')">
              <X :size="21"/>
            </button>
          </header>

          <div class="columns">
            <aside class="categories" aria-label="通知类型">
              <label class="search-box">
                <Search :size="17"/>
                <input v-model="search" type="search" placeholder="搜索通知" aria-label="搜索通知标题或正文"
                       maxlength="120">
              </label>
              <div class="category-list">
                <p>常用视图</p>
                <template v-for="category in categories" :key="category.key">
                  <p v-if="category.key === 'review'">通知类型</p>
                  <button type="button" :aria-pressed="store.filter === category.key"
                          @click="selectCategory(category.key)">
                    <component :is="category.icon" :size="18"/>
                    {{ category.label }}
                    <span v-if="category.key === 'all' && store.unread" class="badge" :title="store.unread + ' 条未读'">
                  {{ store.unread > 99 ? '99+' : store.unread }}
                </span>
                  </button>
                </template>
              </div>
              <button v-if="store.inbox?.canPublish" type="button" class="publish" @click="composing = !composing">
                <Send :size="16"/>
                {{ composing ? '返回通知详情' : '发送用户通知' }}
              </button>
            </aside>

            <section class="mailbox" aria-label="通知列表" :aria-busy="store.busy">
              <div class="tabs" role="group" aria-label="阅读状态">
                <button v-for="state in states" :key="state.label" type="button"
                        :aria-pressed="store.read === state.key" @click="selectState(state.key)">
                  {{ state.label }}
                </button>
                <button v-if="!checked.length" type="button" class="read-all" :disabled="!store.unread || updating"
                        @click="mark()">
                  <CheckCheck :size="16"/>
                  全部已读
                </button>
              </div>
              <div class="batch-bar" role="group" aria-label="批量操作">
                <label>
                  <input type="checkbox" :checked="allChecked" :indeterminate="!!checked.length && !allChecked"
                         :disabled="!visibleNotices.length || updating || store.busy" @change="togglePage"/>
                  全选本页
                </label>
                <template v-if="checked.length">
                  <span>已选 {{ checked.length }}</span>
                  <button type="button" class="text-action"
                          :disabled="!hasUnread || updating || store.busy || store.failed"
                          @click="batch('read')">标为已读
                  </button>
                  <button type="button" class="delete-notice" :disabled="updating || store.busy || store.failed"
                          @click="batch('delete')">批量删除
                  </button>
                </template>
              </div>
              <div ref="list" class="messages">
                <div v-if="store.failed" class="notice-empty" role="alert">
                  通知加载失败
                  <button type="button" class="text-action" @click="store.refresh()">重新加载</button>
                </div>
                <div v-else-if="store.busy && !updating" class="notice-empty" role="status">正在加载通知…</div>
                <div v-else-if="!store.notices.length" class="notice-empty">
                  <Inbox :size="36" :stroke-width="1.4"/>
                  {{ store.keyword ? '没有匹配的通知' : store.read === false ? '没有未读通知' : '暂无通知' }}
                </div>
                <div v-for="item in visibleNotices" :key="item.id" class="message-row">
                  <label class="message-check">
                    <input v-model="checked" type="checkbox" :value="item.id" :disabled="updating"
                           :aria-label="'选择通知 ' + item.title"/>
                  </label>
                  <button type="button" class="message"
                          :class="{chosen: !composing && detail?.id === item.id, unread: item.unread}"
                          :aria-current="!composing && detail?.id === item.id" :disabled="updating"
                          @click="openNotice(item)">
              <span class="subject">
                <i v-if="item.unread" aria-label="未读"/>
                <strong>{{ item.title }}</strong>
                <span class="tag" :class="item.type">{{ item.type === 'review' ? '审核' : '系统' }}</span>
              </span>
                    <span class="excerpt">{{ item.body }}</span>
                    <span class="stamp">
                <span>{{ item.type === 'review' ? '课程审核' : '系统通知' }}</span>
                <time>{{ item.time }}</time>
              </span>
                  </button>
                </div>
              </div>
              <footer v-if="store.inbox && !store.failed" class="paging">
                <span>共 {{ store.inbox.total }} 条</span>
                <button type="button" class="tool" aria-label="上一页" :disabled="store.inbox.page <= 1 || store.busy"
                        @click="load(store.inbox.page - 1)">
                  <ChevronLeft :size="17"/>
                </button>
                {{ store.inbox.page }} / {{ pages }}
                <button type="button" class="tool" aria-label="下一页"
                        :disabled="store.inbox.page >= pages || store.busy"
                        @click="load(store.inbox.page + 1)">
                  <ChevronRight :size="17"/>
                </button>
              </footer>
            </section>

            <section ref="reader" class="reader" aria-label="通知详情" aria-live="polite">
              <template v-if="composing">
                <h3 class="compose-title">发送用户通知</h3>
                <AnnouncementForm @sent="composing = false"/>
              </template>
              <article v-else-if="detail && (selected || (!store.failed && !store.busy))">
                <header>
                  <h3>{{ detail.title }}</h3>
                  <dl>
                    <div>
                      <dt>收件人</dt>
                      <dd>{{ user.account || user.username }}</dd>
                    </div>
                    <div>
                      <dt>时间</dt>
                      <dd>{{ detail.createdTime.replace('T', ' ').slice(0, 19) }}</dd>
                    </div>
                  </dl>
                  <div class="metadata">
                    <component :is="detail.type === 'review' ? ClipboardCheck : Megaphone" :size="16"/>
                    {{ detail.type === 'review' ? '审核通知' : '系统通知' }}
                    <button v-if="detail.unread" type="button" class="text-action" :disabled="updating"
                            @click="mark(detail.id)">
                      <MailOpen :size="15"/>
                      标为已读
                    </button>
                    <span v-else><CheckCheck :size="15"/>已读</span>
                    <button type="button" class="delete-notice" :disabled="updating" @click="remove(detail)">
                      <Trash2 :size="15"/>
                      删除
                    </button>
                  </div>
                </header>
                <p class="content">{{ detail.body }}</p>
                <button v-if="detail.to" type="button" class="task" @click="visitTask(detail.to)">
                  查看审核任务
                  <ArrowUpRight :size="16"/>
                </button>
              </article>
              <div v-else class="notice-empty">
                <MailOpen :size="40" :stroke-width="1.3"/>
                选择通知查看详情
              </div>
            </section>
          </div>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>

<style scoped>
.notice-scrim {
  position: fixed;
  inset: 0;
  z-index: 20;
  background: #29190f24;
}

/* 右侧悬浮液态玻璃面板：暖色高光和模糊背景与管理台的资料弹窗一致。 */
.notice-drawer {
  position: fixed;
  z-index: 21;
  top: 12px;
  right: 12px;
  bottom: 12px;
  --border: #8a56331c;
  --quiet: #79695e;
  --pad: clamp(18px, 1.8vw, 32px);
  width: clamp(920px, var(--notice-width, min(84vw, 1440px)), calc(100vw - 24px));
  max-width: calc(100vw - 24px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  isolation: isolate;
  border-radius: 30px;
  border: 1px solid #ffffffd9;
  font: 14px/1.5 'Inter Variable', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-variant-numeric: tabular-nums;
  color: #211d1a;
  background: radial-gradient(ellipse at 92% 0%, #ffc29970, transparent 40%), linear-gradient(150deg, #ffffffde 0%, #fff4eacc 52%, #ffe9dbbd 100%);
  -webkit-backdrop-filter: blur(38px) saturate(180%);
  backdrop-filter: blur(38px) saturate(180%);
  box-shadow: inset 0 2px 1px #ffffffee,
  inset 0 -20px 36px -28px #ffffffcc,
  inset 0 0 0 1px #ffffff59,
  0 30px 90px #38190142,
  0 8px 24px #3819011f;
}


/* 左边缘拖拽条：平时隐藏抓手，悬停或聚焦时显示，避免干扰阅读。 */
.resize-handle {
  position: absolute;
  z-index: 3;
  top: 0;
  bottom: 0;
  left: 0;
  display: flex;
  align-items: center;
  width: 16px;
  cursor: col-resize;
  touch-action: none;
}

.resize-handle span {
  width: 4px;
  height: 46px;
  margin-left: 3px;
  border-radius: 999px;
  background: #c9a89466;
  box-shadow: inset 0 1px 0 #ffffffb8;
  opacity: 0;
  transition: opacity .18s, background-color .18s;
}

.notice-drawer:hover .resize-handle span,
.resize-handle:focus-visible span,
.notice-drawer.resizing .resize-handle span {
  opacity: 1;
}

.resize-handle:hover span,
.resize-handle:focus-visible span,
.notice-drawer.resizing .resize-handle span {
  background: var(--brand);
}

.notice-drawer.resizing {
  user-select: none;
}


.title-icon {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 12px;
  color: white;
  background: linear-gradient(135deg, #ff8a4c, #e2451b);
  box-shadow: inset 0 1px 0 #ffffff66, 0 6px 14px -6px #b9391370;
}


.notice-drawer.expanded {
  width: calc(100vw - 24px);
}

.surface {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-rows: 72px minmax(0, 1fr);
}

.topbar, .tabs, .paging, .subject, .metadata, .metadata span, .stamp, .search-box, dl, dl div {
  display: flex;
  align-items: center;
}

.topbar {
  border-bottom: 1px solid var(--border);
  padding: 0 16px 0 24px;
  gap: 9px;
}

h2 {
  font-size: 19px;
  font-weight: 650;
  margin-right: auto;
}

button {
  padding: 0;
  gap: 6px;
  transition: background .15s, color .15s, border-color .15s;
}

button:hover:not(:disabled), .text-action {
  color: var(--brand);
}

button:focus-visible {
  outline: 2px solid var(--brand);
  outline-offset: -2px;
}

button:disabled {
  cursor: default;
}

.tool {
  width: 32px;
  height: 32px;
  color: #564a41;
  border: 1px solid #ffffffb8;
  background: #ffffff98;
  border-radius: 50%;
}

.tool:hover:not(:disabled) {
  background: #fff;
}

.tool:disabled, .read-all:disabled {
  color: #ad9e93;
}

.back {
  display: none;
}

.columns {
  display: grid;
  grid-template-columns: clamp(182px, 20%, 278px) minmax(310px, 39%) minmax(0, 1fr);
  min-height: 0;
}

.categories, .mailbox {
  border-right: 1px solid var(--border);
}

.categories {
  display: flex;
  flex-direction: column;
  padding: 18px 14px;
  overflow: auto;
}

.search-box {
  flex: none;
  gap: 7px;
  padding: 0 12px;
  border: 1px solid #ffffffd9;
  background: #ffffffa8;
  box-shadow: inset 0 1px 2px #8b3e1310;
  border-radius: 14px;
  height: 38px;
  color: var(--quiet);
}

.search-box:focus-within {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px #ff8a4c24;
}

.search-box input {
  width: 0;
  flex: 1;
  outline: none;
  color: #33251d;
}

.category-list p {
  margin: 24px 10px 7px;
  font-size: 13px;
  color: var(--quiet);
}

.category-list button, .publish {
  width: 100%;
  min-height: 42px;
  padding: 0 12px;
  gap: 9px;
  border-radius: 13px;
  color: #51453c;
  justify-content: flex-start;
  font-size: 15px;
  white-space: nowrap;
}

.category-list button:hover {
  background: #ffffff94;
}

.category-list button[aria-pressed=true] {
  background: var(--highlight);
  box-shadow: inset 0 1px 1px #fff9;
  color: var(--brand);
  font-weight: 600;
}

.badge {
  margin-left: auto;
  padding: 0 7px;
  min-width: 20px;
  font-size: 12px;
  line-height: 20px;
  color: white;
  background: var(--action);
  border-radius: 12px;
}

.publish {
  justify-content: center;
  margin-top: auto;
  border: 1px solid white;
  border-radius: 999px;
  background: #ffffffad;
  color: var(--brand);
  font-size: 14px;
}

.publish:hover {
  background: #fff;
}

.mailbox {
  min-height: 0;
  display: grid;
  grid-template-rows: 54px auto minmax(0, 1fr) auto;
}

.tabs {
  padding: 0 14px;
  gap: 4px;
}

.tabs button {
  height: 31px;
  padding: 0 12px;
  font-size: 13px;
  color: #584c43;
  border-radius: 999px;
}

.tabs button:hover:not(:disabled) {
  background: #ffffffaa;
}

.tabs button[aria-pressed=true], .tabs button[aria-pressed=true]:hover {
  color: white;
  background: var(--action);
  box-shadow: 0 4px 10px #a9431926;
}

.tabs .read-all {
  margin-left: auto;
  padding: 0 5px;
  font-size: 12px;
  color: var(--brand);
}

.tabs .read-all:disabled {
  opacity: .55;
}

.messages, .reader, .categories {
  scrollbar-width: thin;
  scrollbar-color: #c9a89488 transparent;
  overscroll-behavior: contain;
}

.messages {
  overflow-y: auto;
  padding: 1px 14px 14px;
}

.batch-bar, .batch-bar label, .message-check {
  display: flex;
  align-items: center;
  gap: 6px;
}

.batch-bar {
  flex-wrap: wrap;
  padding: 0 14px 10px 28px;
  min-height: 38px;
  font-size: 13px;
  color: var(--quiet);
}

.batch-bar .text-action {
  margin-left: auto;
}

.batch-bar button:disabled {
  color: var(--quiet);
  opacity: .55;
}

.mailbox input[type=checkbox] {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--brand);
  cursor: pointer;
}

.message-row {
  position: relative;
}

.message-check {
  position: absolute;
  z-index: 1;
  top: 6px;
  left: 0;
  padding: 12px 14px;
  cursor: pointer;
}

.message {
  position: relative;
  display: block;
  width: 100%;
  text-align: left;
  background: #ffffffa6;
  padding: 16px 14px 16px 44px;
  border: 1px solid #ffffffdc;
  border-radius: 18px;
  box-shadow: inset 0 1px 1px white, 0 4px 12px #71320608;
}

.message-row + .message-row {
  margin-top: 12px;
}

.message:hover:not(:disabled) {
  border-color: #ed9e72;
  background: #ffffffd9;
}

.message.chosen {
  border-color: #ed8752;
  background: #fffbf7ed;
  box-shadow: inset 0 0 0 .5px #ed8752, 0 5px 15px #b8511420;
}

.subject {
  gap: 8px;
}

.subject i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--spark);
  flex: none;
}

.subject strong {
  font-size: 15px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.unread strong {
  font-weight: 650;
}

.chosen strong {
  color: var(--brand);
}

.tag {
  flex: none;
  margin-left: auto;
  border-radius: 12px;
  font-size: 12px;
  padding: 1px 9px;
}

.system {
  background: #f1ebe6;
  color: #69564b;
}

.review {
  background: #ffe5d3;
  color: var(--brand);
}

.excerpt {
  margin: 8px 0 14px;
  color: #60544c;
  overflow-wrap: anywhere;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.stamp {
  font-size: 12px;
  justify-content: space-between;
  color: var(--quiet);
}

.paging {
  gap: 6px;
  padding: 6px 14px 6px 20px;
  border-top: 1px solid var(--border);
  color: var(--quiet);
  font-size: 13px;
}

.paging span {
  margin-right: auto;
}

.reader {
  overflow: auto;
  min-width: 0;
  background: #ffffff52;
}

.reader header {
  padding: var(--pad);
  border-bottom: 1px solid var(--border);
}

h3 {
  margin: 0;
  font-size: 20px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.compose-title {
  margin: 24px 24px 0;
}

dl {
  flex-wrap: wrap;
  gap: 6px 20px;
  margin: 16px 0 12px;
  font-size: 13px;
}

dt {
  color: var(--quiet);
  flex: none;
}

dd {
  overflow-wrap: anywhere;
  margin-left: 8px;
}

.metadata, .metadata span {
  gap: 6px;
  color: var(--quiet);
  font-size: 13px;
}

.metadata {
  flex-wrap: wrap;
}

.metadata > :nth-child(2) {
  margin-left: auto;
}

.delete-notice {
  padding: 4px 6px;
  border-radius: 6px;
  color: #b4392e;
}

.delete-notice:hover:not(:disabled) {
  background: #fff0eb;
  color: #982d23;
}

.content {
  padding: var(--pad);
  font-size: 15px;
  color: #362c25;
  line-height: 1.95;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.task {
  margin: 0 var(--pad) var(--pad);
  padding: 9px 16px;
  border-radius: 999px;
  color: white;
  background: var(--action);
  box-shadow: 0 6px 16px #b9391326;
}

.task:hover:not(:disabled) {
  color: white;
  background: var(--brand);
}

.notice-empty {
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 12px;
  height: 100%;
  color: var(--quiet);
}

@media (max-width: 1080px) {
  .tabs button {
    padding: 0 8px;
  }
}

@media (max-width: 945px) {
  .resize-handle, .expand {
    display: none;
  }

  .columns {
    grid-template-columns: minmax(0, 46%) minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }

  .categories {
    grid-column: 1 / -1;
    flex-direction: row;
    gap: 12px;
    align-items: center;
    border: 0;
    border-bottom: 1px solid var(--border);
    padding: 10px 14px;
  }

  .category-list {
    display: flex;
    gap: 4px;
  }

  .category-list p {
    display: none;
  }

  .category-list button, .publish {
    width: auto;
    padding: 0 9px;
    font-size: 13px;
    min-height: 36px;
    gap: 6px;
  }

  .search-box {
    flex: 1;
  }

  .tabs {
    gap: 6px;
    padding: 0 10px;
  }

  .tabs button {
    font-size: 14px;
  }
}

@media (max-width: 760px) {
  .notice-drawer, .notice-drawer.expanded {
    inset: 8px 8px 8px auto;
    max-width: calc(100vw - 16px);
    width: calc(100vw - 16px);
    border-radius: 23px;
  }

  .surface {
    grid-template-rows: 58px minmax(0, 1fr);
  }

  .reading .title-icon {
    display: none;
  }

  .topbar {
    padding: 0 12px;
  }

  .columns {
    grid-template-columns: minmax(0, 1fr);
  }

  .categories {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
  }

  .category-list {
    grid-column: 1 / -1;
    justify-content: space-between;
  }

  .category-list button {
    flex: 1;
    padding: 0 4px;
  }

  .publish {
    grid-area: 1 / 2;
  }

  .reading .columns {
    grid-template-rows: minmax(0, 1fr);
  }

  .reading .categories, .reading .mailbox, .expand, .reader {
    display: none;
  }

  .reading .reader {
    display: block;
  }

  .back {
    display: inline-flex;
  }

  .message.chosen {
    border-color: #ffffffdc;
    box-shadow: none;
  }

  .chosen strong {
    color: inherit;
  }

  .compose-title {
    display: none;
  }
}

@media (max-width: 380px) {
  .category-list button svg {
    display: none;
  }
}

/* 抽屉从右侧滑入、向右侧滑回，始终播放，不随系统减弱动效设置关闭。 */
.notice-drawer-enter-active {
  transition: transform .36s cubic-bezier(.16, .84, .3, 1);
}

.notice-drawer-leave-active {
  transition: transform .28s cubic-bezier(.5, 0, .75, .4);
}

.notice-drawer-enter-from,
.notice-drawer-leave-to {
  transform: translateX(calc(100% + 24px));
}

.notice-scrim-enter-active {
  transition: opacity .26s ease;
}

.notice-scrim-leave-active {
  transition: opacity .22s ease;
}

.notice-scrim-enter-from,
.notice-scrim-leave-to {
  opacity: 0;
}

</style>
