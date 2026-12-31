<script setup lang="ts">
import {ref} from 'vue'
import {UserRoundPen, X, Plus} from 'lucide-vue-next'
import {avatarOptions, useUserStore} from '@/stores/user'
import {notify} from '@/utils/notify'
import Portrait from './Portrait.vue'

const user = useUserStore()
const dialog = ref<HTMLDialogElement>()
const name = ref('')
const phone = ref('')
const mail = ref('')
const address = ref('')
const avatarIndex = ref<number>(avatarOptions[1].index)
const error = ref('')

/** 打开时按当前会话资料回填，未保存的修改不会残留到下次。 */
function show() {
  name.value = user.username
  phone.value = user.phoneNumber
  mail.value = user.mail
  address.value = user.address
  avatarIndex.value = user.avatarIndex
  error.value = ''
  dialog.value?.showModal()
}

defineExpose({show})

function reset() {
  error.value = ''
}

/** 校验并暂存于本地会话，后端资料接口接入后在此改为提交服务端。 */
function submit() {
  const nextName = name.value.trim()
  const nextPhone = phone.value.trim()
  const nextMail = mail.value.trim()
  const nextAddress = address.value.trim()
  if (!nextName) {
    error.value = '请输入显示名。'
    return
  }
  if (nextName.length > 20) {
    error.value = '显示名不能超过 20 个字符。'
    return
  }
  if (nextPhone && !/^1[3-9]\d{9}$/.test(nextPhone)) {
    error.value = '请输入 11 位手机号码。'
    return
  }
  if (nextMail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextMail)) {
    error.value = '请输入正确的电子邮箱地址。'
    return
  }
  if (nextAddress.length > 200) {
    error.value = '联系地址不能超过 200 个字符。'
    return
  }
  user.updateProfile({
    username: nextName,
    phoneNumber: nextPhone,
    mail: nextMail,
    address: nextAddress,
    avatarIndex: avatarIndex.value,
    avatarColor: avatarOptions.find((option) => option.index === avatarIndex.value)?.color ?? user.avatarColor,
  })
  dialog.value?.close()
  notify.success('个人信息已更新')
}
</script>

<template>
  <dialog ref="dialog" class="profile-dialog" aria-labelledby="profile-title" @close="reset"
          @cancel="$event.preventDefault()">
    <!-- 装饰性液态光斑，仅负责氛围，不参与交互和朗读。 -->
    <div class="liquid" aria-hidden="true">
      <i class="blob one"/>
      <i class="blob two"/>
      <i class="blob three"/>
    </div>
    <form @submit.prevent="submit" @input="error = ''">
      <header>
        <UserRoundPen :size="20" aria-hidden="true"/>
        <h2 id="profile-title">修改个人信息</h2>
        <button type="button" aria-label="关闭" @click="dialog?.close()">
          <X :size="18"/>
        </button>
      </header>
      <p>修改后将更新顶栏显示的名称和头像，账号不支持修改。</p>

      <div class="avatar-field">
        <span class="field-label">头像</span>
        <div class="avatars" role="radiogroup" aria-label="选择头像">
          <button v-for="option in avatarOptions" :key="option.index" type="button" class="avatar"
                  role="radio" :aria-checked="avatarIndex === option.index" :aria-label="`头像 ${option.index + 1}`"
                  :class="{selected: avatarIndex === option.index}" @click="avatarIndex = option.index">
            <Portrait :index="option.index" :color="option.color"/>
          </button>
          <!-- 自定义头像入口占位：上传功能接入后在此打开文件选择并裁剪预览。 -->
          <button type="button" class="avatar add-avatar" disabled aria-label="自定义头像（即将支持）"
                  title="自定义头像（即将支持）">
            <Plus :size="22" aria-hidden="true"/>
          </button>
        </div>
      </div>

      <label>账号
        <input class="readonly" :value="user.account || '—'" type="text" readonly aria-label="登录账号"/>
      </label>

      <label>显示名
        <input v-model="name" type="text" autocomplete="nickname" required maxlength="20"
               placeholder="请输入显示名" autofocus/>
      </label>

      <label>手机号
        <input v-model="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="20"
               placeholder="请输入手机号"/>
      </label>

      <label>电子邮箱
        <input v-model="mail" type="email" autocomplete="email" maxlength="100"
               placeholder="请输入电子邮箱"/>
      </label>

      <label>联系地址
        <input v-model="address" type="text" autocomplete="street-address" maxlength="200"
               placeholder="请输入联系地址"/>
      </label>

      <div class="meta">
        <span>当前角色</span>
        <em>{{ user.roles.includes('ADMIN') ? '管理员' : user.roles.join(' / ') || '未分配' }}</em>
      </div>

      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <footer>
        <button type="button" @click="dialog?.close()">取消</button>
        <button type="submit">保存修改</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
/* 液态玻璃：多层半透明高光叠加、背景模糊与缓慢漂移的彩色光斑。 */
.profile-dialog {
  position: relative;
  isolation: isolate;
  width: min(540px, 94vw);
  max-height: 92dvh;
  padding: 0;
  overflow: hidden;
  border-radius: 32px;
  border: 1px solid #ffffffd9;
  color: var(--charcoal);
  background: linear-gradient(135deg, #ffffffb8 0%, #fff4ea8c 46%, #ffe7d680 100%);
  -webkit-backdrop-filter: blur(42px) saturate(190%);
  backdrop-filter: blur(42px) saturate(190%);
  box-shadow: inset 0 2px 1px #ffffffee,
  inset 0 -20px 36px -28px #ffffffcc,
  inset 0 0 0 1px #ffffff59,
  0 30px 90px #38190138,
  0 8px 24px #3819011a;
}

/* 顶部边缘的镜面反射，让玻璃表面有厚度。 */
.profile-dialog::before {
  content: '';
  position: absolute;
  inset: 0 0 auto;
  height: 46%;
  background: radial-gradient(120% 90% at 18% 0%, #ffffff8f 0%, transparent 62%);
  pointer-events: none;
}

.profile-dialog::backdrop {
  background: #29190f42;
  -webkit-backdrop-filter: blur(8px);
  backdrop-filter: blur(8px);
}

.liquid {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}

.blob {
  position: absolute;
  display: block;
  border-radius: 50%;
  filter: blur(30px);
  opacity: .62;
  will-change: transform;
}

.blob.one {
  width: 210px;
  height: 210px;
  top: -84px;
  left: -64px;
  background: radial-gradient(circle at 35% 35%, #ffd3a8, #ff8a5c00 70%);
  animation: drift-one 16s ease-in-out infinite alternate;
}

.blob.two {
  width: 190px;
  height: 190px;
  right: -76px;
  bottom: 30px;
  background: radial-gradient(circle at 40% 40%, #ffc7b8, #ffb4d100 72%);
  animation: drift-two 19s ease-in-out infinite alternate;
}

.blob.three {
  width: 160px;
  height: 160px;
  left: 32%;
  bottom: -84px;
  background: radial-gradient(circle at 50% 40%, #ffe6a6, #c9e4ff00 74%);
  animation: drift-three 22s ease-in-out infinite alternate;
}

form {
  position: relative;
  z-index: 1;
  max-height: 92dvh;
  overflow: auto;
  padding: clamp(22px, 4vw, 32px);
}

header, footer {
  display: flex;
  align-items: center;
  gap: 10px;
}

header > svg, .error {
  color: var(--brand);
}

header h2 {
  font-size: 21px;
}

header button {
  margin-left: auto;
  width: 34px;
  height: 34px;
  border-radius: 50%;
}

button {
  background: #ffffff96;
  border: 1px solid #ffffffb8;
}

button:hover {
  background: #ffffffd9;
}

button:focus-visible {
  outline: 2px solid var(--accent, var(--brand));
  outline-offset: 2px;
}

p {
  margin-top: 10px;
  color: var(--muted);
  font-size: 13px;
}

label {
  display: block;
  margin-top: 16px;
  padding: 0;
  font-weight: 500;
}

label input {
  display: block;
  width: 100%;
  height: 44px;
  padding: 0 14px;
  margin-top: 7px;
  border: 1px solid #ffffffd1;
  border-radius: 16px;
  background: #ffffff73;
  box-shadow: inset 0 1px 4px #56341612, inset 0 -1px 0 #ffffffa6;
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

label input:focus {
  outline: none;
  border-color: var(--brand);
  background: #ffffffa6;
  box-shadow: 0 0 0 3px #ff6b3526, inset 0 1px 4px #56341612;
}

/* 账号只读展示，用更淡的底色与可编辑字段区分。 */
label input.readonly {
  color: #6f645b;
  background: #ffffff3d;
  border-color: #ffffff8c;
  box-shadow: inset 0 1px 3px #5634160f;
  cursor: default;
}

label input.readonly:focus {
  border-color: #ffffff8c;
  background: #ffffff3d;
  box-shadow: inset 0 1px 3px #5634160f;
}

.avatar-field {
  margin-top: 16px;
}

.field-label {
  font-weight: 500;
}

/* 6 个预设头像与加号入口保持在同一排，弹窗已加宽，窄屏仍允许换行避免溢出。 */
.avatars {
  display: flex;
  flex-wrap: nowrap;
  gap: 10px;
  margin-top: 9px;
  overflow-x: auto;
  padding: 2px 0;
  scrollbar-width: none;
}

.avatars::-webkit-scrollbar {
  display: none;
}

.avatar {
  width: 54px;
  height: 54px;
  padding: 0;
  overflow: hidden;
  border-radius: 50%;
  border: 2px solid #ffffffb8;
  background: #ffffff73;
  box-shadow: inset 0 1px 2px #56341612, 0 2px 8px #56341614;
  transition: transform .16s, box-shadow .16s, border-color .16s;
}

.avatar :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
}

.avatar:hover {
  transform: translateY(-2px);
  background: #ffffffd9;
}

/* 选中头像用品牌色描边和光晕标记。 */
.avatar.selected {
  border-color: var(--brand);
  background: #ffffffd9;
  box-shadow: 0 0 0 3px #ff6b3526, 0 6px 14px -6px #9d4e1470;
  transform: translateY(-2px);
}

/* 自定义头像入口：虚线描边 + 品牌色加号，上传能力接入前保持只读占位外观。 */
.avatar.add-avatar {
  display: grid;
  place-items: center;
  color: var(--brand);
  background: #ffffff59;
  border: 1.5px dashed #d9a68d;
  box-shadow: inset 0 1px 3px #5634160d;
  cursor: not-allowed;
}

.avatar.add-avatar:hover {
  transform: none;
  background: #ffffff7a;
}

.meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
  font-size: 13px;
  color: var(--muted);
}

.meta em {
  font-style: normal;
  font-weight: 500;
  color: var(--brand);
  padding: 3px 10px;
  border-radius: 999px;
  background: #ffffff8c;
  border: 1px solid #ffffffb8;
  box-shadow: inset 0 1px 1px #fff;
}

.error {
  margin-top: 12px;
}

footer {
  justify-content: flex-end;
  margin-top: 22px;
}

footer button {
  height: 42px;
  padding: 0 20px;
  border-radius: 14px;
}

footer button[type="submit"] {
  background: var(--action);
  border-color: transparent;
  color: white;
  box-shadow: inset 0 1px 0 #ffffff59, 0 8px 18px -8px #9d4e1470;
}

footer button[type="submit"]:hover {
  background: var(--brand);
}

@keyframes drift-one {
  from {
    transform: translate(0, 0) scale(1);
  }
  to {
    transform: translate(26px, 22px) scale(1.08);
  }
}

@keyframes drift-two {
  from {
    transform: translate(0, 0) scale(1);
  }
  to {
    transform: translate(-24px, -18px) scale(1.1);
  }
}

@keyframes drift-three {
  from {
    transform: translate(0, 0) scale(1);
  }
  to {
    transform: translate(18px, -20px) scale(1.06);
  }
}

@media (prefers-reduced-motion: reduce) {
  .blob {
    animation: none;
  }

  .avatar {
    transition: none;
  }
}
</style>
