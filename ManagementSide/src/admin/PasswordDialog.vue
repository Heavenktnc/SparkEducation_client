<script setup lang="ts">
import {ref} from 'vue'
import {useRouter} from 'vue-router'
import {KeyRound, X} from 'lucide-vue-next'
import {changeAdminPassword, passwordErrorMessage} from '@/api/adminAuth'
import {useUserStore} from '@/stores/user'
import {getToken} from '@/utils/auth'
import {forgetLogin} from '@/utils/rememberLogin'
import {notify} from '@/utils/notify'

const router = useRouter()
const user = useUserStore()
const dialog = ref<HTMLDialogElement>()
const current = ref('')
const next = ref('')
const confirmation = ref('')
const error = ref('')
const busy = ref(false)

/** 使用原生模态框托管焦点，关闭时清除所有密码字段。 */
function show() {
  dialog.value?.showModal()
}

defineExpose({show})

function reset() {
  current.value = ''
  next.value = ''
  confirmation.value = ''
  error.value = ''
}

/** 新哈希使原会话失效，不再用旧令牌请求退出，避免触发重复跳转。 */
async function submit() {
  if (busy.value) {
    return
  }
  if (!current.value.trim() || !next.value.trim() || next.value.length < 8) {
    error.value = '请输入当前密码和 8 至 128 个字符的新密码，密码不能全为空格。'
    return
  }
  if (next.value === current.value) {
    error.value = '新密码不能与当前密码相同。'
    return
  }
  if (next.value !== confirmation.value) {
    error.value = '两次输入的新密码不一致。'
    return
  }
  const token = getToken()
  busy.value = true
  error.value = ''
  try {
    await changeAdminPassword(current.value, next.value)
    // 迟到的响应不能清理后来登录的账号。
    if (token !== getToken()) {
      return
    }
    dialog.value?.close()
    user.signOut()
    const cleared = await forgetLogin().then(() => true, () => false)
    await router.replace('/login')
    if (cleared) {
      notify.success('密码已修改，请使用新密码重新登录。')
    } else {
      notify.error('密码已修改，但未能清除本机保存的旧密码，请手动更新。')
    }
  } catch (cause) {
    error.value = passwordErrorMessage(cause)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <dialog ref="dialog" aria-labelledby="password-title" @close="reset" @cancel="busy && $event.preventDefault()">
    <form :aria-busy="busy" @submit.prevent="submit" @input="error = ''">
      <header>
        <KeyRound :size="20" aria-hidden="true"/>
        <h2 id="password-title">修改密码</h2>
        <button type="button" aria-label="关闭" :disabled="busy" @click="dialog?.close()">
          <X :size="18"/>
        </button>
      </header>
      <p>修改后，所有设备都需要使用新密码重新登录。</p>
      <label>当前密码
        <input v-model="current" type="password" autocomplete="current-password" required maxlength="128"
               placeholder="请输入当前密码" :readonly="busy" autofocus/>
      </label>
      <label>新密码
        <input v-model="next" type="password" autocomplete="new-password" required maxlength="128"
               placeholder="请输入新密码" :readonly="busy"/>
      </label>
      <label>确认新密码
        <input v-model="confirmation" type="password" autocomplete="new-password" required maxlength="128"
               placeholder="请再次输入新密码" :readonly="busy"/>
      </label>
      <p v-if="error" role="alert">{{ error }}</p>
      <footer>
        <button type="button" :disabled="busy" @click="dialog?.close()">取消</button>
        <button type="submit" :disabled="busy">{{ busy ? '正在提交…' : '确认修改' }}</button>
      </footer>
    </form>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(422px, 92vw);
  max-height: 92dvh;
  padding: clamp(20px, 4vw, 30px);
  border-radius: 28px;
  border: 1px solid #ffffffed;
  color: var(--charcoal);
  background: linear-gradient(135deg, #fffffff2, #fff3e7df);
  backdrop-filter: blur(32px) saturate(155%);
  box-shadow: inset 0 2px 2px #fff, 0 24px 80px #38190135;
}

dialog::backdrop {
  background: #29190f40;
  backdrop-filter: blur(6px);
}

header, footer {
  display: flex;
  align-items: center;
  gap: 10px;
}

header > svg, [role="alert"] {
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
  background: #ffffffa8;
}

button:hover {
  background: white;
}

button:disabled {
  opacity: .6;
  cursor: wait;
}

p {
  margin-top: 10px;
  color: var(--muted);
  font-size: 13px;
}

label {
  display: block;
  margin-top: 18px;
  font-weight: 500;
}

label input {
  display: block;
  width: 100%;
  height: 44px;
  padding: 0 14px;
  margin-top: 7px;
  border: 1px solid white;
  border-radius: 14px;
  background: #ffffffad;
  box-shadow: inset 0 1px 4px #5634160e;
}

footer {
  justify-content: flex-end;
  margin-top: 24px;
}

footer button {
  height: 42px;
  padding: 0 20px;
  border-radius: 14px;
}

button[type="submit"] {
  background: var(--action);
  color: white;
}
</style>
