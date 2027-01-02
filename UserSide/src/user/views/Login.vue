<script setup lang="ts">
import {ref} from 'vue'
import {useRouter} from 'vue-router'
import {login, changePassword, logout} from '@/api/userAuth'
import {useUserStore} from '@/stores/user'

const user = useUserStore()
const router = useRouter()
const account = ref('')
const password = ref('')
const nextPassword = ref('')
const busy = ref(false)
const changing = ref(false)
const message = ref('')

async function submit() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  try {
    if (changing.value && user.authenticated) {
      await changePassword(password.value, nextPassword.value)
      user.signOut()
      changing.value = false
      password.value = nextPassword.value = ''
      message.value = '密码已修改，请使用新密码登录。'
      return
    }
    const result = await login(account.value.trim(), password.value)
    user.signIn(result.accessToken, account.value.trim(), [], [])
    changing.value = result.mustChangePassword
    if (!changing.value) {
      password.value = ''
      await router.replace('/notifications')
    }
  } catch {
    if (!user.authenticated) changing.value = false
    message.value = changing.value ? '修改失败，请检查密码后重试。' : '登录失败，请检查账号、密码或网络。'
  } finally {
    busy.value = false
  }
}

async function cancel() {
  busy.value = true
  try {
    await logout()
  } catch {
    message.value = '已清除本地登录状态，未确认服务端退出结果。'
  } finally {
    user.signOut()
    changing.value = false
    password.value = nextPassword.value = ''
    busy.value = false
  }
}
</script>

<template>
  <form class="signin" @submit.prevent="submit">
    <h1>{{ changing ? '首次登录，请修改密码' : '登录查看通知' }}</h1>
    <label>登录账号<input v-model="account" required maxlength="255" autocomplete="username"
                          :disabled="busy || changing"></label>
    <label>{{ changing ? '当前密码' : '密码' }}
      <input v-model="password" required type="password" maxlength="128" autocomplete="current-password"
             :disabled="busy">
    </label>
    <label v-if="changing">新密码
      <input v-model="nextPassword" required type="password" minlength="8" maxlength="128" autocomplete="new-password"
             placeholder="至少 8 个字符" :disabled="busy">
    </label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit" class="primary" :disabled="busy">{{ busy ? '请稍候…' : changing ? '保存新密码' : '登录' }}
    </button>
    <button v-if="changing" type="button" :disabled="busy" @click="cancel">取消并退出</button>
  </form>
</template>

<style scoped>
.signin {
  max-width: 420px;
  margin: 6vh auto;
  padding: 32px;
  background: white;
  border: 1px solid var(--line);
  border-radius: 18px;
}

h1 {
  font-size: 24px;
}

label {
  display: grid;
  gap: 6px;
  margin-top: 18px;
  font-size: 14px;
}

input {
  width: 100%;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
}

p {
  color: var(--brand);
  margin-top: 14px;
}

.primary {
  width: 100%;
  margin-bottom: 12px;
}
</style>
