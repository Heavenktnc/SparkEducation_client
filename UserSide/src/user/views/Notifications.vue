<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref, watch} from 'vue'
import {useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import {Bell, CheckCheck, LogOut, Trash2} from 'lucide-vue-next'
import {deleteNotice, getInbox, markRead, updateNotices, type Inbox} from '@/api/notifications'
import {logout, session} from '@/api/userAuth'
import {useUserStore} from '@/stores/user'

const user = useUserStore()
const router = useRouter()
const inbox = ref<Inbox>()
const busy = ref(false)
const error = ref('')
const confirming = ref<string>()
const checked = ref<string[]>([])
const confirmBatch = ref(false)
const allChecked = computed(() => checked.value.length > 0 && checked.value.length === inbox.value?.records.length)
const hasUnread = computed(() => inbox.value?.records.some(item => !item.readTime && checked.value.includes(item.id)))

function togglePage() {
  checked.value = allChecked.value ? [] : inbox.value?.records.map(item => item.id) ?? []
}

watch(checked, () => {
  confirmBatch.value = false
  confirming.value = undefined
})

function batch(action: 'read' | 'delete') {
  const ids = [...checked.value]
  if (busy.value || !ids.length || (action === 'delete' && !confirmBatch.value)) {
    return
  }
  confirmBatch.value = false
  void load(undefined, async () => {
    await updateNotices(ids, action)
    checked.value = []
  })
}

let active = true
let pending = false

async function load(page = inbox.value?.page ?? 1, action?: () => Promise<unknown>, background = false) {
  if (busy.value) {
    if (background) {
      pending = true
    }
    return
  }
  busy.value = true
  error.value = ''
  try {
    if (!inbox.value && (await session()).mustChangePassword) {
      if (active) {
        ElMessage.warning('首次登录须修改密码，请重新登录并完成修改')
        await exit()
      }
      return
    }
    if (!active) {
      return
    }
    await action?.()
    let result = await getInbox(page, background)
    if (active && page > 1 && !result.records.length) {
      result = await getInbox(Math.max(1, Math.ceil(result.total / result.size)), background)
    }
    if (!result.records.some(item => item.id === confirming.value)) {
      confirming.value = undefined
    }
    if (active && user.authenticated) {
      // 翻页清空选择。实时刷新保留仍然可见的勾选项，避免误选新到通知。
      const ids = new Set(result.records.map(item => item.id))
      const kept = checked.value.filter(id => ids.has(id))
      if (inbox.value?.page !== result.page || kept.length !== checked.value.length) {
        checked.value = inbox.value?.page === result.page ? kept : []
      }
      inbox.value = result
      user.unread = result.unread
    }
  } catch {
    if (!active) {
      return
    }
    if (!user.authenticated) {
      await router.replace('/login')
    } else {
      error.value = '通知更新失败，请重试。'
    }
  } finally {
    busy.value = false
    if (active && pending && user.authenticated) {
      pending = false
      void load(undefined, undefined, true)
    }
  }
}

watch(() => user.inboxRevision, () => void load(undefined, undefined, true))

async function exit() {
  busy.value = true
  try {
    await logout()
  } catch {
    ElMessage.warning('本地已退出，未确认服务器撤销结果')
  } finally {
    inbox.value = undefined
    user.signOut()
    await router.replace('/login')
  }
}

function read(id?: string) {
  void load(undefined, () => markRead(id))
}

function remove(id: string) {
  if (confirming.value === id) {
    confirming.value = undefined
    void load(undefined, () => deleteNotice(id))
  }
}

function refresh() {
  void load()
}

onMounted(() => {
  refresh()
  window.addEventListener('focus', refresh)
})
onUnmounted(() => {
  active = false
  window.removeEventListener('focus', refresh)
})
</script>

<template>
  <section class="inbox">
    <header>
      <h1>我的通知</h1>
      <span v-if="inbox">{{ inbox.unread }} 条未读</span>
      <button v-if="!checked.length" type="button" :disabled="busy || !inbox?.unread" @click="read()">
        <CheckCheck :size="16"/>
        全部已读
      </button>
      <button type="button" :disabled="busy" @click="exit">
        <LogOut :size="16"/>
        退出登录
      </button>
    </header>
    <p v-if="error" role="alert">{{ error }}
      <button type="button" @click="refresh">重新加载</button>
    </p>
    <p v-else-if="busy" role="status">正在更新通知…</p>
    <div v-else-if="!inbox?.records.length" class="empty">
      <Bell :size="28"/>
      <h2>暂无通知</h2>
      <p>课程审核结果和平台公告会显示在这里。</p>
    </div>
    <template v-else>
      <div class="actions batch-bar" role="group" aria-label="批量操作" @keydown.esc="confirmBatch = false">
        <label>
          <input type="checkbox" :checked="allChecked" :indeterminate="!!checked.length && !allChecked"
                 @change="togglePage"/>
          全选本页
        </label>
        <template v-if="confirmBatch">
          <span>删除选中的 {{ checked.length }} 条通知？删除后无法恢复。</span>
          <button type="button" @click="confirmBatch = false">取消</button>
          <button type="button" class="delete-notice" @click="batch('delete')">确认删除</button>
        </template>
        <template v-else-if="checked.length">
          <span>已选 {{ checked.length }}</span>
          <button type="button" :disabled="!hasUnread" @click="batch('read')">标为已读</button>
          <button type="button" class="delete-notice" @click="confirmBatch = true">批量删除</button>
        </template>
      </div>
      <article v-for="item in inbox.records" :key="item.id" :class="{unread: !item.readTime}">
        <input v-model="checked" type="checkbox" :value="item.id" :aria-label="'选择通知 ' + item.title"/>
        <time>{{ item.createdTime.replace('T', ' ').slice(0, 16) }}</time>
        <h2>{{ item.title }}</h2>
        <p>{{ item.body }}</p>
        <div v-if="confirming === item.id" class="actions" @keydown.esc="confirming = undefined">
          <span>删除后无法恢复，确定删除吗？</span>
          <button type="button" @click="confirming = undefined">取消</button>
          <button type="button" class="delete-notice" @click="remove(item.id)">确认删除</button>
        </div>
        <div v-else-if="!checked.length" class="actions">
          <button v-if="!item.readTime" type="button" @click="read(item.id)">标为已读</button>
          <button type="button" class="delete-notice" @click="confirming = item.id">
            <Trash2 :size="15"/>
            删除
          </button>
        </div>
      </article>
      <footer v-if="inbox.total > inbox.size">
        <button type="button" :disabled="inbox.page <= 1" @click="load(inbox.page - 1)">上一页</button>
        第 {{ inbox.page }} 页
        <button type="button" :disabled="inbox.page * inbox.size >= inbox.total" @click="load(inbox.page + 1)">下一页
        </button>
      </footer>
    </template>
  </section>
</template>

<style scoped>
.inbox {
  max-width: 820px;
  margin: auto;
}

header, footer, .actions {
  display: flex;
  gap: 16px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 22px;
}

.actions {
  margin-bottom: 0;
  font-size: 14px;
}

.delete-notice {
  color: #b4392e;
}

header span, time {
  color: var(--muted);
  font-size: 13px;
}

header button:first-of-type {
  margin-left: auto;
}

button {
  gap: 6px;
  color: var(--brand);
  font-size: 14px;
}

button:disabled {
  color: var(--muted);
  opacity: .65;
  cursor: default;
}

.batch-bar {
  padding: 0 22px;
  margin-bottom: 14px;
  gap: 8px 14px;
}

.batch-bar label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

input[type=checkbox] {
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--brand);
  cursor: pointer;
}

article input {
  position: absolute;
  left: 21px;
  top: 26px;
}

article {
  position: relative;
  padding: 22px 22px 22px 52px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: white;
  margin-bottom: 12px;
  overflow-wrap: anywhere;
}

h2 {
  font-size: 17px;
}

.unread h2::before {
  display: inline-block;
  content: '';
  width: 8px;
  height: 8px;
  margin-right: 8px;
  background: var(--brand);
  border-radius: 50%;
}

p {
  margin: 8px 0;
  white-space: pre-wrap;
}

footer {
  justify-content: center;
}
</style>
