<script setup lang="ts">
import { nextTick, ref, type Component } from 'vue'
import { isAxiosError } from 'axios'
import { useRouter } from 'vue-router'
import { AlertCircle, ArrowLeft, ArrowRight, ScanLine, Eye, EyeOff, LoaderCircle } from 'lucide-vue-next'
import '@fontsource-variable/inter/index.css'
import WeChatIcon from '@/components/WeChatIcon.vue'
import Brand from '@/components/Brand.vue'
import { request } from '@/utils/request'
import { setToken } from '@/utils/auth'

const VIDEO_URL = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260602_150901_c45b90ec-18d7-42ff-90e2-b95d7109e330.mp4'

interface LoginProvider {
  name: string
  icon: Component
  authorize: () => void
}

const providers: LoginProvider[] = [
  { name: '微信', icon: WeChatIcon, authorize: openWeChat },
]

const hour = new Date().getHours()
const greeting = hour < 5 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
const router = useRouter()
const username = ref('')
const password = ref('')
const visible = ref(false)
const busy = ref(false)
const error = ref('')

const scanning = ref(false)
const scanTitle = ref<HTMLElement>()
let trigger: HTMLElement | null = null

async function openWeChat() {
  trigger = document.activeElement as HTMLElement
  visible.value = false
  error.value = ''
  scanning.value = true
  await nextTick()
  scanTitle.value?.focus()
}

async function backToAccount() {
  scanning.value = false
  await nextTick()
  trigger?.focus()
}

async function login() {
  if (scanning.value || busy.value || !username.value || !password.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await request<{ accessToken: string }>({
      url: '/admin/login', method: 'POST',
      data: { username: username.value, password: password.value },
    }, true)
    if (!result?.accessToken) throw new Error()
    setToken(result.accessToken)
    await router.replace('/')
    if (router.currentRoute.value.name === 'login') error.value = '无法确认管理员权限，请重新登录。'
  } catch (cause) {
    if (isAxiosError(cause) && cause.response?.status === 401) {
      error.value = cause.response.data?.message || '账号或密码错误，请重新输入。'
    } else if (isAxiosError(cause) && cause.response?.status === 403) {
      error.value = '当前访问地址无权登录，请使用管理端地址。'
    } else {
      error.value = '登录服务暂时不可用，请稍后重试。'
    }
  } finally {
    visible.value = false
    busy.value = false
    password.value = ''
  }
}
</script>

<template>
  <main class="login">
    <div class="stage">
      <video :src="VIDEO_URL" autoplay muted loop playsinline aria-hidden="true" />
      <header>
        <Brand />
        <span>管理平台</span>
      </header>

      <div class="content">
        <p class="headline">火花教育<br />点燃每一份好奇心</p>
        <form v-show="!scanning" class="panel" aria-labelledby="login-title" @submit.prevent="login" @input="error = ''" :aria-busy="busy">
          <h1 id="login-title">{{ greeting }}，欢迎回来<span aria-hidden="true">👋</span></h1>
          <label for="username">账号</label>
          <input id="username" name="username" v-model.trim="username" autocomplete="username"
            placeholder="请输入账号" :readonly="busy" required />
          <label for="password">密码</label>
          <div class="password">
            <input id="password" name="password" v-model="password" :type="visible ? 'text' : 'password'"
              autocomplete="current-password" placeholder="请输入密码" :readonly="busy" required />
            <button class="reveal" type="button" :aria-label="visible ? '隐藏密码' : '显示密码'"
              @click="visible = !visible">
              <component :is="visible ? EyeOff : Eye" :size="19" :stroke-width="1.6" />
            </button>
          </div>
          <p v-if="error" class="glass-error" role="alert"><AlertCircle aria-hidden="true" />{{ error }}</p>
          <button type="submit" :disabled="busy">
            {{ busy ? '正在登录…' : '登录管理平台' }}
            <LoaderCircle v-if="busy" class="spinner" :size="18" />
            <ArrowRight v-else :size="18" />
          </button>
          <div class="alternatives" role="group" aria-label="其他登录方式">
            <p>其他登录方式</p>
            <div class="provider-list">
              <button v-for="provider in providers" :key="provider.name" class="provider"
                type="button" :disabled="busy" :aria-label="provider.name + '扫码登录'"
                :title="provider.name + '扫码登录'" @click="provider.authorize()">
                <component :is="provider.icon" />
              </button>
            </div>
          </div>
        </form>
        <section v-if="scanning" class="panel scan" aria-labelledby="scan-title" @keydown.esc="backToAccount">
          <h1 id="scan-title" ref="scanTitle" tabindex="-1">微信扫码登录</h1>
          <div class="scan-area">
            <ScanLine :size="86" :stroke-width="1" aria-hidden="true" />
            <WeChatIcon />
          </div>
          <p>微信授权暂未开放，请先使用账号登录。</p>
          <button type="button" @click="backToAccount">
            <ArrowLeft :size="17" />返回账号登录
          </button>
        </section>
      </div>
    </div>
  </main>
</template>

<style scoped>
/* finesse · register=brand · A=film+white · B=Inter+sans · C=right center
 * D=video · E=glass · SOUL=7 SPECTACLE=8 DENSITY=3 */
.login {
  --edge: 12px;
  --inset: 16px;
  --radius: 16px;
  padding: var(--edge);
  background: var(--cream);
  color: var(--charcoal);
  font-family: 'Inter Variable', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.stage {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  border-radius: var(--radius);
  min-height: calc(100vh - 2 * var(--edge));
  min-height: calc(100dvh - 2 * var(--edge));
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: clamp(24px, 5vh, 80px);
  padding: var(--inset);
  background: radial-gradient(ellipse at 30% 70%, #c4815e, transparent 55%), linear-gradient(155deg, #bd7653, #39221b);
}
video, .stage::before { position: absolute; inset: 0; height: 100%; width: 100%; }
video { object-fit: cover; z-index: -2; }
.stage::before { content: ''; z-index: -1; background: linear-gradient(transparent 42%, #61260826 68%, #3415048c); }
header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 16px;
  align-self: flex-start;
  background: rgb(255 255 255 / 67%);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
  border-radius: 16px;
  box-shadow: 0 1px 4px #12142412;
}
.brand { font-size: 18px; letter-spacing: 0; }
.brand :deep(svg) { width: 29px; height: 32px; }
header span { font-size: 14px; font-weight: 500; border-left: 1px solid #19191940; padding-inline: 16px 4px; }
button[type=submit] { background: var(--action); color: white; }
.content { display: flex; flex-direction: column; gap: 24px; }
.headline {
  color: white;
  font-size: 30px;
  font-weight: 500;
  line-height: 1.32;
  letter-spacing: .02em;
  text-shadow: 0 3px 16px #12131e55;
}
.panel {
  width: 100%;
  border-radius: var(--radius);
  background: #fffffff2;
  padding: 16px;
  border: 1px solid #ffffffa6;
  box-shadow: inset 0 1px 1px #ffffff91, 0 24px 54px -12px #0a0d1845;
}
@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .panel {
    background: linear-gradient(125deg, #ffffffc4, #ffffff8f);
    -webkit-backdrop-filter: blur(26px) saturate(130%);
    backdrop-filter: blur(26px) saturate(130%);
  }
}
h1 { font-size: 20px; font-weight: 600; letter-spacing: -.025em; line-height: 1.4; margin-bottom: 24px; }
h1 span { margin-left: .35em; font-size: .95em; }
label { display: block; font-size: 14px; font-weight: 500; margin: 16px 0 8px; }
input {
  width: 100%;
  height: 48px;
  padding-inline: 14px;
  font-size: 16px;
  background: #ffffffa8;
  border: 1px solid #ffffffbd;
  border-radius: 12px;
  outline: none;
}
input:focus { border-color: var(--spark); box-shadow: 0 0 0 3px #ff6b3526; }
input::placeholder { color: #656975; font-size: 14px; }
.password { position: relative; }
.password input { padding-right: 48px; }
.reveal { position: absolute; inset: 0 0 0 auto; width: 48px; color: #656871; border-radius: 12px; }
.reveal:hover { color: #111; }
button[type=submit] { gap: 10px; width: 100%; height: 48px; border-radius: 14px; margin-top: 24px; font-size: 15px; font-weight: 600; }
button[type=submit]:hover { background: var(--brand); }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
button[type=submit]:disabled { cursor: wait; opacity: .6; }
.alternatives { display: grid; gap: 14px; margin-top: 20px; }
.alternatives p { display: flex; align-items: center; gap: 14px; font-size: 13px; color: #42454c; }
.alternatives p::before, .alternatives p::after { content: ''; flex: 1; height: 1px; background: #16192030; }
.provider-list { display: flex; justify-content: center; gap: 16px; }
.provider {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 1px solid #ffffffce;
  background: #ffffffd9;
  box-shadow: 0 3px 10px #16231c12;
}
.provider:enabled:hover { background: white; box-shadow: 0 0 0 4px #ff6b3526; }
.provider:disabled { cursor: wait; }
.scan { display: grid; justify-items: center; align-content: center; min-height: 440px; text-align: center; }
.scan h1 { outline: none; }
.scan-area { display: grid; place-items: center; width: 180px; height: 180px; border-radius: 18px; background: #ffffffbd; color: #92654f; }
.scan-area svg { grid-area: 1 / 1; }
.scan-area svg:last-child { width: 44px; height: 44px; background: #fff; border-radius: 50%; padding: 4px; }
.scan p { font-size: 14px; margin: 20px 0 12px; }
.scan button { min-height: 44px; gap: 7px; font-size: 14px; font-weight: 600; }
@media (prefers-reduced-motion: no-preference) {
  button, input { transition: color .2s, background-color .2s, border-color .2s, box-shadow .2s; }
  .spinner { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
}
@media (max-width: 1023px) {
  .stage::before { background: linear-gradient(transparent 15%, #431a0b85 55%, #431a0b50); }
  .panel { max-width: 480px; align-self: center; }
}
@media (max-width: 360px) {
  header { gap: 8px; padding-left: 8px; }
  header span { font-size: 12px; padding-inline: 8px 0; }
  .brand { font-size: 16px; }
  .headline { font-size: 26px; }
}
@media (min-width: 640px) {
  .login { --edge: 16px; --inset: 24px; --radius: 24px; }

  .panel { padding: 24px; }
  .headline { font-size: 36px; }
  h1 { font-size: 24px; }
}
@media (min-width: 768px) {
  .login { --edge: 24px; --inset: 32px; }
}
@media (min-width: 1024px) {
  .stage { justify-content: center; }
  header { position: absolute; top: var(--inset); left: var(--inset); }
  .content { flex-direction: row; justify-content: flex-end; padding-right: 8vw; }
  .headline { position: absolute; bottom: var(--inset); left: var(--inset); }
  .panel { width: min(460px, 48%); padding: 32px; }
  input { font-size: 14px; }
}
@media (min-width: 1280px) {
  .headline { font-size: 48px; }
}
</style>
