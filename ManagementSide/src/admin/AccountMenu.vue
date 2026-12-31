<script setup lang="ts">
import {nextTick, onMounted, onUnmounted, ref} from 'vue'
import {ChevronDown, KeyRound, UserRoundPen} from 'lucide-vue-next'
import Portrait from './Portrait.vue'

defineProps<{ username: string; avatarIndex: number; avatarColor: string }>()
const emit = defineEmits<{ changePassword: []; editProfile: [] }>()
const root = ref<HTMLElement>()
const trigger = ref<HTMLButtonElement>()
const firstItem = ref<HTMLButtonElement>()
const open = ref(false)

/** 触屏只响应点击，避免触摸产生的进入事件导致菜单刚打开就关闭。 */
function enter(event: PointerEvent) {
  if (event.pointerType === 'mouse') {
    open.value = true
  }
}

function leave(event: PointerEvent) {
  if (event.pointerType === 'mouse' && document.activeElement !== firstItem.value) {
    open.value = false
  }
}

/** 鼠标移入已展开菜单，随后点击名称时保持打开。触屏和键盘点击可再次收起。 */
function activate(event: MouseEvent) {
  if (event instanceof PointerEvent && event.pointerType === 'mouse') {
    open.value = true
    return
  }
  open.value = !open.value
}

/** 键盘展开后将焦点交给首个选项，避免用户额外按 Tab。 */
async function focusItem() {
  open.value = true
  await nextTick()
  firstItem.value?.focus()
}

function close() {
  open.value = false
  trigger.value?.focus({preventScroll: true})
}

function dismissOutside(event: Event) {
  if (event.target instanceof Node && !root.value?.contains(event.target)) {
    open.value = false
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', dismissOutside)
  document.addEventListener('focusin', dismissOutside)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', dismissOutside)
  document.removeEventListener('focusin', dismissOutside)
})
</script>

<template>
  <div ref="root" class="account" @pointerenter="enter" @pointerleave="leave" @keydown.esc.stop="close">
    <button ref="trigger" class="identity" type="button" :aria-label="username + ' 的账号菜单'"
            aria-controls="account-actions" :aria-expanded="open" @keydown.down.prevent="focusItem"
            @click="activate">
      <Portrait :index="avatarIndex" :color="avatarColor"/>
      <span>{{ username }}</span>
      <ChevronDown :size="14" aria-hidden="true"/>
    </button>
    <Transition name="account-drop">
      <div v-show="open" id="account-actions" class="dropdown">
        <div class="glass">
          <button ref="firstItem" type="button" @click="close(); emit('editProfile')">
            <UserRoundPen :size="17" aria-hidden="true"/>
            修改个人信息
          </button>
          <button type="button" @click="close(); emit('changePassword')">
            <KeyRound :size="17" aria-hidden="true"/>
            修改密码
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.account {
  position: relative;
}

.identity {
  height: 38px;
  gap: 8px;
  padding: 3px 10px 3px 3px;
  border: 1px solid #fff;
  border-radius: 24px;
  font-weight: 500;
  background: linear-gradient(115deg, #ffe4cf80, #fff9);
  box-shadow: inset 0 1px 2px #fff, 0 2px 8px #6734100b;
}

.identity span {
  max-width: min(14vw, 150px);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.identity[aria-expanded="true"] {
  background: #fff2e6c9;
  box-shadow: inset 0 1px 2px white, 0 3px 14px #9d4e1421;
}

.identity[aria-expanded="true"] > svg:last-child {
  transform: rotate(180deg);
}

/* 用透明内边距连接触发区和面板，鼠标跨过视觉间隙时保持菜单打开。 */
.dropdown {
  position: absolute;
  top: 100%;
  right: 0;
  padding-top: 12px;
  width: 164px;
  transform-origin: 80% top;
}

.glass {
  padding: 6px;
  border-radius: 20px;
  border: 1px solid #ffffffeb;
  background: linear-gradient(135deg, #fffffff5, #fff7efeb);
  box-shadow: inset 0 2px 2px white, inset 0 -2px 3px #f7d2b633, 0 12px 30px #4d281228;
}

@supports (backdrop-filter: blur(1px)) {
  .glass {
    background: linear-gradient(135deg, #ffffffdf, #fff6ecab);
    backdrop-filter: blur(22px) saturate(160%);
  }
}

.glass button {
  width: 100%;
  min-height: 42px;
  justify-content: flex-start;
  gap: 11px;
  padding: 0 14px;
  border-radius: 14px;
}

.glass svg {
  color: var(--brand);
}

.glass button:is(:hover, :focus-visible) {
  background: #ffdfc799;
  color: var(--brand);
}

@media (prefers-reduced-motion: no-preference) {
  .account-drop-enter-active, .account-drop-leave-active {
    transition: opacity .16s, transform .16s;
  }

  .account-drop-enter-from, .account-drop-leave-to {
    opacity: 0;
    transform: translateY(-5px) scale(.97);
  }
}

@media (max-width: 700px) {
  .identity {
    gap: 4px;
    padding-right: 6px;
    font-size: 12px;
  }

  .identity span {
    max-width: 56px;
  }
}

@media (max-width: 410px) {
  .identity span {
    display: none;
  }
}
</style>
