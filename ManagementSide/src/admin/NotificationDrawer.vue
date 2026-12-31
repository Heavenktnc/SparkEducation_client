<script setup lang="ts">
import {computed, nextTick, onUnmounted, ref, watch} from 'vue'
import {useRouter} from 'vue-router'
import {ArrowRight, Bell, CheckCheck, ClipboardCheck, Inbox, Megaphone, ShieldCheck, X} from 'lucide-vue-next'
import {useNotificationStore} from '@/stores/notifications'
import type {Notice, NoticeType} from '@/stores/notifications'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const router = useRouter()
const store = useNotificationStore()
const filter = ref<'all' | 'unread' | 'review' | 'system'>('all')
const closeButton = ref<HTMLButtonElement>()
const drawer = ref<HTMLElement>()
// 关闭后把焦点还给触发抽屉的铃铛按钮。
let lastFocus: HTMLElement | null = null

// 抽屉宽度：支持拖动左边缘或键盘方向键调整，并记住上次选择。
const WIDTH_KEY = 'admin-notice-width'
const DEFAULT_WIDTH = 500
const MIN_WIDTH = 340
const width = ref(readWidth())
const resizing = ref(false)
let dragStartX = 0
let dragStartWidth = 0

/** 仅限制最小宽度，向上不设上限，可以一直向左拉伸。 */
function clampWidth(value: number) {
  return Math.max(Math.round(value), MIN_WIDTH)
}

/** 读取上次保存的宽度，损坏或越界的值回退到默认宽度。 */
function readWidth() {
  try {
    const saved = Number(localStorage.getItem(WIDTH_KEY))
    if (Number.isFinite(saved) && saved > 0) {
      return clampWidth(saved)
    }
  } catch {
    // 本地存储不可用时直接使用默认宽度。
  }
  return DEFAULT_WIDTH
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
  ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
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
    width.value = clampWidth(width.value + step)
  } else if (event.key === 'ArrowRight') {
    width.value = clampWidth(width.value - step)
  } else {
    return
  }
  event.preventDefault()
  persistWidth()
}

const icons = {review: ClipboardCheck, system: Megaphone, security: ShieldCheck}

const filters = computed(() => [
  {key: 'all' as const, label: '全部', count: store.notices.length},
  {key: 'unread' as const, label: '未读', count: store.unread},
  {key: 'review' as const, label: '待审核', count: store.notices.filter((item) => item.type === 'review').length},
  {
    key: 'system' as const,
    label: '系统',
    count: store.notices.filter((item) => item.type === 'system' || item.type === 'security').length,
  },
])

/** 按当前筛选条件展示通知，未读数量始终按全部通知统计。 */
const visible = computed<Notice[]>(() => {
  if (filter.value === 'unread') {
    return store.notices.filter((item) => item.unread)
  }
  if (filter.value === 'review') {
    return store.notices.filter((item) => item.type === 'review')
  }
  if (filter.value === 'system') {
    return store.notices.filter((item) => item.type === 'system' || item.type === 'security')
  }
  return store.notices
})

const emptyText = computed(() => {
  const texts: Record<typeof filter.value, [string, string]> = {
    all: ['暂无通知', '有新消息时会出现在这里。'],
    unread: ['没有未读通知', '所有消息都已查看完毕。'],
    review: ['暂无待审核通知', '课程提交审核后会在这里提醒你。'],
    system: ['暂无系统通知', '系统公告与安全提醒会出现在这里。'],
  }
  return texts[filter.value]
})

const subtitle = computed(() => {
  return store.unread > 0 ? '有新的审核与系统消息，点击条目即可查看详情。' : '所有通知都已处理完成。'
})

/** 点击通知先标为已读，带跳转目标的随后关闭抽屉并进入对应页面。 */
function openNotice(item: Notice) {
  store.markRead(item.id)
  if (item.to) {
    emit('close')
    void router.push(item.to)
  }
}

function markAllRead() {
  store.markAllRead()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    emit('close')
  }
}

watch(() => props.open, async (open) => {
  if (open) {
    lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeydown)
    await nextTick()
    closeButton.value?.focus({preventScroll: true})
    return
  }
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKeydown)
  lastFocus?.focus({preventScroll: true})
  lastFocus = null
})

onUnmounted(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="notice-scrim">
      <div v-if="open" class="notice-scrim" @click="emit('close')"></div>
    </Transition>
    <Transition name="notice-drawer">
      <!-- 右侧液态玻璃抽屉，与修改个人信息弹窗保持同一套视觉语言；左边缘可拖动调整宽度。 -->
      <aside v-if="open" ref="drawer" class="notice-drawer" :class="{ resizing }" role="dialog" aria-modal="true"
             aria-labelledby="notice-title" :style="{ '--notice-width': width + 'px' }">
        <i class="blob one" aria-hidden="true"></i>
        <i class="blob two" aria-hidden="true"></i>
        <i class="blob three" aria-hidden="true"></i>
        <div class="resize-handle" role="separator" aria-orientation="vertical" aria-label="拖动调整通知抽屉宽度"
             tabindex="0" :aria-valuenow="Math.round(width)" :aria-valuemin="MIN_WIDTH"
             @pointerdown="startResize" @pointermove="moveResize" @pointerup="endResize"
             @pointercancel="endResize" @keydown="keyResize">
          <span aria-hidden="true"></span>
        </div>

        <div class="drawer-head">
          <div class="title-row">
            <span class="title-icon" aria-hidden="true"><Bell :size="18"/></span>
            <h2 id="notice-title">系统通知</h2>
            <span class="count">{{ store.unread > 0 ? store.unread + ' 条未读' : '已全部读完' }}</span>
            <div class="actions">
              <button class="read-all" type="button" title="将全部通知标为已读" :disabled="store.unread === 0"
                      @click="markAllRead">
                <CheckCheck :size="14"/>
                全部已读
              </button>
              <button ref="closeButton" class="icon-btn" type="button" aria-label="关闭通知" @click="emit('close')">
                <X :size="17"/>
              </button>
            </div>
          </div>
          <p class="sub">{{ subtitle }}</p>
        </div>

        <div class="filters" role="group" aria-label="筛选通知">
          <button v-for="item in filters" :key="item.key" type="button" :aria-pressed="filter === item.key"
                  @click="filter = item.key">
            {{ item.label }}<span v-if="item.count > 0" class="n">{{ item.count }}</span>
          </button>
        </div>

        <div class="list-wrap">
          <ul v-if="visible.length" class="list">
            <li v-for="item in visible" :key="item.id">
              <button class="item" :class="{unread: item.unread}" type="button" @click="openNotice(item)">
                <span v-if="item.unread" class="dot" aria-label="未读"></span>
                <span class="tile" :class="item.type" aria-hidden="true">
                  <component :is="icons[item.type as NoticeType]" :size="18"/>
                </span>
                <span class="body">
                  <span class="item-title">{{ item.title }}</span>
                  <span class="item-text">{{ item.body }}</span>
                  <span class="meta">
                    <span>{{ item.time }}</span>
                    <span v-if="item.action" class="go">{{ item.action }}<ArrowRight :size="12"/></span>
                  </span>
                </span>
              </button>
            </li>
          </ul>
          <div v-else class="empty">
            <span class="ring" aria-hidden="true"><Inbox :size="30" :stroke-width="1.6"/></span>
            <h3>{{ emptyText[0] }}</h3>
            <p>{{ emptyText[1] }}</p>
          </div>
        </div>

        <div class="drawer-foot">
          <span>{{ store.notices.length ? `共 ${store.notices.length} 条通知 · 仅显示最近 7 天` : '暂无通知记录' }}</span>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* 遮罩：仅轻微压暗背景，不做虚化，保持底层页面清晰。 */
.notice-scrim {
  position: fixed;
  inset: 0;
  z-index: 20;
  background: #29190f24;
}

/* 右侧悬浮液态玻璃面板：多层半透明高光叠加、背景模糊与缓慢漂移的彩色光斑。 */
.notice-drawer {
  position: fixed;
  z-index: 21;
  top: 12px;
  right: 12px;
  bottom: 12px;
  width: var(--notice-width, 500px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  isolation: isolate;
  border-radius: 30px;
  border: 1px solid #ffffffd9;
  font: 14px/1.5 'Inter Variable', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-variant-numeric: tabular-nums;
  color: #211d1a;
  background: linear-gradient(150deg, #ffffffde 0%, #fff4eacc 52%, #ffe9dbbd 100%);
  -webkit-backdrop-filter: blur(38px) saturate(180%);
  backdrop-filter: blur(38px) saturate(180%);
  box-shadow: inset 0 2px 1px #ffffffee,
  inset 0 -20px 36px -28px #ffffffcc,
  inset 0 0 0 1px #ffffff59,
  0 30px 90px #38190142,
  0 8px 24px #3819011f;
}

/* 顶部镜面高光，让玻璃表面有厚度。 */
.notice-drawer::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 42%;
  z-index: 0;
  background: radial-gradient(120% 90% at 18% 0%, #ffffff9c 0%, transparent 62%);
  pointer-events: none;
}

.blob {
  position: absolute;
  z-index: 0;
  display: block;
  border-radius: 50%;
  filter: blur(30px);
  opacity: .55;
  pointer-events: none;
}

.blob.one {
  width: 200px;
  height: 200px;
  top: -80px;
  right: -60px;
  background: radial-gradient(circle at 35% 35%, #ffd3a8, #ff8a5c00 70%);
  animation: drift-one 16s ease-in-out infinite alternate;
}

.blob.two {
  width: 180px;
  height: 180px;
  left: -70px;
  bottom: 60px;
  background: radial-gradient(circle at 40% 40%, #ffc7b8, #ffb4d100 72%);
  animation: drift-two 19s ease-in-out infinite alternate;
}

.blob.three {
  width: 150px;
  height: 150px;
  right: 20%;
  bottom: -80px;
  background: radial-gradient(circle at 50% 40%, #ffe6a6, #c9e4ff00 74%);
  animation: drift-three 22s ease-in-out infinite alternate;
}

.drawer-head,
.filters,
.list-wrap,
.drawer-foot {
  position: relative;
  z-index: 1;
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

button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font: inherit;
  color: inherit;
  border: 0;
  background: transparent;
  cursor: pointer;
}

button:focus-visible {
  outline: 3px solid var(--spark);
  outline-offset: 2px;
}

.drawer-head {
  padding: 22px 20px 0 24px;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 10px;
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

.drawer-head h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 650;
  letter-spacing: -.01em;
}

.count {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--brand);
  background: #ffffff9c;
  border: 1px solid #ffffffc9;
  box-shadow: inset 0 1px 1px #fff;
  white-space: nowrap;
}

.sub {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 12.5px;
}

.actions {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}

.icon-btn {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: #4a403a;
  background: #ffffff96;
  border: 1px solid #ffffffb8;
  transition: background-color .18s, transform .18s;
}

.icon-btn:hover {
  background: #ffffffe0;
  transform: translateY(-1px);
}

.read-all {
  gap: 5px;
  height: 30px;
  padding: 0 11px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--brand);
  background: #ffffff85;
  border: 1px solid #ffffffb8;
  box-shadow: inset 0 1px 1px #fff;
  transition: background-color .18s, opacity .18s;
}

.read-all:hover:not(:disabled) {
  background: #ffffffe0;
}

.read-all:disabled {
  opacity: .45;
  cursor: default;
}

.filters {
  display: flex;
  gap: 8px;
  padding: 14px 24px 4px;
}

.filters button {
  height: 30px;
  padding: 0 13px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 500;
  color: #5d524b;
  background: #ffffff6b;
  border: 1px solid #ffffffa6;
  transition: background-color .18s, color .18s, box-shadow .18s;
}

.filters button:hover {
  background: #ffffffc4;
}

.filters button[aria-pressed="true"] {
  color: white;
  border-color: transparent;
  background: var(--action);
  box-shadow: inset 0 1px 0 #ffffff59, 0 6px 14px -8px #9d4e1470;
}

.filters .n {
  margin-left: 5px;
  font-size: 11.5px;
  opacity: .75;
}

.list-wrap {
  flex: 1;
  min-height: 0;
  padding: 10px 14px 14px 18px;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: #d9b9a6 transparent;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
  position: relative;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
  padding: 13px 14px 13px 13px;
  border-radius: 18px;
  text-align: left;
  border: 1px solid transparent;
  background: transparent;
  transition: background-color .18s, border-color .18s, box-shadow .18s, transform .18s;
}

.item:hover {
  background: #ffffff9c;
  border-color: #ffffffcf;
  box-shadow: 0 6px 16px -10px #56341633;
  transform: translateY(-1px);
}

.item.unread {
  background: #fff3e8b3;
  border-color: #ffffffb8;
  box-shadow: inset 0 1px 1px #fff;
}

.item.unread:hover {
  background: #fff1e3d9;
}

.dot {
  position: absolute;
  left: 5px;
  top: 22px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--flame);
  box-shadow: 0 0 0 3px #ef443824;
}

.tile {
  flex: none;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 13px;
  background: #ffffffc4;
  border: 1px solid #ffffffd9;
  box-shadow: inset 0 1px 1px #fff, 0 3px 8px -4px #5634162e;
}

.tile.review {
  color: #b93913;
  background: linear-gradient(140deg, #ffe3cd, #ffd0b3);
}

.tile.system {
  color: #2f6f8f;
  background: linear-gradient(140deg, #dcefff, #cbe6fb);
}

.tile.security {
  color: #8a5a12;
  background: linear-gradient(140deg, #fff0c9, #ffe2a6);
}

.body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.item-title {
  display: block;
  font-size: 13.5px;
  font-weight: 600;
  color: #2a2420;
}

.item-text {
  display: block;
  margin-top: 3px;
  font-size: 12.5px;
  line-height: 1.55;
  color: #6b5f57;
  overflow-wrap: anywhere;
}

.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 7px;
  font-size: 11.5px;
  color: #8a7b71;
}

.go {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--brand);
  background: #ffffff9c;
}

.item:hover .go {
  background: #fff;
}

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 46px 24px 30px;
  text-align: center;
  color: var(--muted);
}

.empty .ring {
  display: grid;
  place-items: center;
  width: 84px;
  height: 84px;
  margin-bottom: 16px;
  border-radius: 50%;
  color: #b9a79a;
  background: #ffffff7a;
  border: 1px solid #ffffffc4;
  box-shadow: inset 0 2px 3px #fff, 0 10px 24px -14px #56341640;
}

.empty h3 {
  margin: 0 0 5px;
  font-size: 14.5px;
  font-weight: 600;
  color: #3a322d;
}

.empty p {
  margin: 0;
  font-size: 12.5px;
}

.drawer-foot {
  display: flex;
  align-items: center;
  padding: 11px 22px 14px 24px;
  border-top: 1px solid #ffffff9c;
  font-size: 11.5px;
  color: #8a7b71;
}

@keyframes drift-one {
  from {
    transform: translate(0, 0) scale(1);
  }
  to {
    transform: translate(-22px, 20px) scale(1.08);
  }
}

@keyframes drift-two {
  from {
    transform: translate(0, 0) scale(1);
  }
  to {
    transform: translate(24px, -16px) scale(1.1);
  }
}

@keyframes drift-three {
  from {
    transform: translate(0, 0) scale(1);
  }
  to {
    transform: translate(-16px, -20px) scale(1.06);
  }
}

@media (max-width: 640px) {
  .notice-drawer {
    top: 8px;
    right: 8px;
    bottom: 8px;
    width: calc(100vw - 16px);
    border-radius: 26px;
  }

  .resize-handle {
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

@media (prefers-reduced-motion: reduce) {
  .blob {
    animation: none;
  }
}
</style>
