<script setup lang="ts">
import {computed, nextTick, onMounted, ref, watch} from 'vue'
import {useRoute} from 'vue-router'
import {lessons} from '../workspace'
import {dataMotion} from '../preferences'
import {
  AlertCircle,
  CalendarDays,
  ChevronRight,
  PencilLine,
  Plus,
  RotateCcw,
  Search,
  UserRoundSearch,
  X
} from 'lucide-vue-next'
import {notify} from '@/utils/notify'
import GlassPagination from '../GlassPagination.vue'
import Portrait from '../Portrait.vue'
import {loadUsers, localDate, roles, saveUsers, subjects, type PlatformUser} from '../mockUsers'

const teacherMode = useRoute().path === '/teachers'
const noun = teacherMode ? '教师' : '用户'
const subject = ref('')
const selectedId = ref<number>()
const users = ref(loadUsers())
const colors = ['#efb486', '#b4cfe1', '#ece0ba', '#bbd5c4', '#ebb4ac', '#c9c0df']

function portrait(id: number) {
  const lesson = lessons.find(item => item.teacherId === id)
  return {index: lesson?.index ?? id % 6, color: lesson?.color ?? colors[id % 6]}
}

const keyword = ref('')
const role = ref('')
const status = ref('全部')
const page = ref(1)
const pageSize = ref(10)
const results = ref<HTMLElement>()
const roster = ref<HTMLElement>()
const matches = computed(() => {
  const term = keyword.value.trim().toLowerCase()
  return users.value.filter(user => (teacherMode
          ? user.role === '教师' && (!subject.value || user.subject === subject.value)
          : !role.value || role.value === user.role) &&
      [user.name, user.account, user.email, String(user.id), teacherMode ? user.subject ?? '' : ''].some(value => value.toLowerCase().includes(term)))
})
const tabs = computed(() => {
  const total = matches.value.length
  const active = matches.value.filter(user => user.enabled).length
  return {全部: total, 已启用: active, 已禁用: total - active}
})
const filtered = computed(() => matches.value.filter(user =>
    status.value === '全部' || user.enabled === (status.value === '已启用')))
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const rows = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const selected = computed(() => rows.value.find(user => user.id === selectedId.value) ?? rows.value[0])
const lesson = computed(() => lessons.find(item => item.teacherId === selected.value?.id))
const filters = [subject, role, keyword, status, pageSize]
watch(filters, () => {
  page.value = 1
})

function scrollToStart() {
  results.value?.scrollTo(0, 0)
  roster.value?.scrollTo(0, 0)
}

// Limit the stagger even when a page contains hundreds of records.
let entrances: Animation[] = []

function revealRows(searching = false, initialDelay = 0) {
  entrances.forEach(animation => animation.cancel())
  entrances = []
  if (!results.value || !dataMotion.value) return
  const items = results.value.querySelectorAll('.entry:nth-child(-n+10), tbody tr:nth-child(-n+10), .empty')
  items.forEach((item, index) => {
    entrances.push(item.animate([
      {opacity: searching ? .68 : 0, transform: searching ? 'translateY(3px)' : 'translateY(18px)'},
      {opacity: 1, transform: 'translateY(0)'},
    ], {
      duration: searching ? 160 : 480,
      delay: searching ? 0 : initialDelay + index * 55,
      easing: 'cubic-bezier(.2,.78,.24,1)',
      fill: 'backwards',
    }))
  })
}

function replay() {
  scrollToStart()
  revealRows(false, 260)
}

defineExpose({replay})
onMounted(replay)
watch([keyword, subject, role, status, pageSize, page], ([term], [previous]) => {
  scrollToStart()
  revealRows(term !== previous)
}, {flush: 'post'})
watch(pages, count => {
  page.value = Math.min(page.value, count)
})

async function selectTeacher(id: number, event: MouseEvent) {
  const entry = event.currentTarget as HTMLButtonElement
  selectedId.value = id
  await nextTick()
  entry.scrollIntoView({block: 'nearest'})
}

function reset() {
  keyword.value = role.value = subject.value = ''
  status.value = '全部'
  page.value = 1
}

const dialog = ref<HTMLDialogElement>()
const mode = ref<'新增' | '编辑' | '状态'>('新增')
const draft = ref<PlatformUser>()
const error = ref('')
const action = computed(() => draft.value?.enabled ? '禁用' : '启用')

async function open(kind: typeof mode.value, user?: PlatformUser) {
  mode.value = kind
  error.value = ''
  draft.value = user ? {...user} : {
    id: (users.value[0]?.id ?? 1000) + 1, name: '', account: '', email: '',
    subject: subject.value || '未分配',
    role: teacherMode || role.value === '教师' ? '教师' : '学生', enabled: true, created: localDate(),
  }
  await nextTick()
  dialog.value?.showModal()
}

function submit() {
  if (!draft.value) return
  const user = {...draft.value}
  if (mode.value === '状态') {
    user.enabled = !user.enabled
  } else {
    if (!user.name || !user.account || !user.email) {
      error.value = '请填写姓名、账号和邮箱。'
      return
    }
    for (const field of ['account', 'email'] as const) {
      if (users.value.some(other => other.id !== user.id && other[field].toLowerCase() === user[field].toLowerCase())) {
        error.value = field === 'account' ? '该账号已存在，请更换账号。' : '该邮箱已被使用，请更换邮箱。'
        return
      }
    }
  }
  if (user.role === '学生') delete user.subject
  const updated = mode.value === '新增' ? [user, ...users.value] : users.value.map(item => item.id === user.id ? user : item)
  try {
    saveUsers(updated)
  } catch {
    error.value = '保存失败，请检查浏览器的本地存储设置。'
    return
  }
  users.value = updated
  selectedId.value = user.id
  if (mode.value === '新增') {
    reset()
    scrollToStart()
  }
  dialog.value?.close()
  const verb = mode.value === '状态' ? action.value : mode.value === '新增' ? '新增' : '更新'
  notify.success('已' + verb + noun + '「' + user.name + '」')
}
</script>

<template>
  <section class="users" :class="{ animated: dataMotion }">
    <div class="overview">
      <div><h1>{{ noun }}管理</h1>
        <p>模拟数据 · 更改仅保存在当前浏览器</p></div>
      <RouterLink v-if="teacherMode" class="schedule" to="/schedule">
        <CalendarDays :size="16"/>
        今日课表
      </RouterLink>
      <button class="review-link" @click="open('新增')">
        <Plus :size="17"/>
        新增{{ noun }}
      </button>
    </div>
    <div class="pane directory">
      <div class="controls">
        <div class="segments" role="group" aria-label="按状态筛选">
          <button v-for="(count, label) in tabs" :key="label" :aria-pressed="status === label"
                  @click="status = label">{{ label }} <span :key="count" class="data-number">{{ count }}</span></button>
        </div>
        <label class="lookup">
          <Search :size="16"/>
          <input v-model="keyword" type="search"
                 :placeholder="teacherMode ? '姓名、账号、邮箱、ID 或方向' : '姓名、账号、邮箱或 ID'"
                 :aria-label="'搜索' + noun"/>
        </label>
        <select v-if="teacherMode" v-model="subject" aria-label="筛选授课方向">
          <option value="">全部方向</option>
          <option v-for="item in subjects" :key="item">{{ item }}</option>
        </select>
        <select v-else v-model="role" aria-label="筛选角色">
          <option value="">全部角色</option>
          <option v-for="item in roles" :key="item">{{ item }}</option>
        </select>
        <button class="reset" @click="reset">
          <RotateCcw :size="14"/>
          重置
        </button>
      </div>
      <div ref="results" class="results" :class="{ split: teacherMode && selected }">
        <template v-if="teacherMode && selected">
          <div ref="roster" class="roster">
            <button v-for="(teacher, index) in rows" :key="teacher.id" class="entry"
                    :style="{ order: index }" :aria-pressed="teacher.id === selected.id"
                    @click="selectTeacher(teacher.id, $event)">
              <Portrait v-bind="portrait(teacher.id)"/>
              <span class="identity"><b>{{ teacher.name }}</b><small>{{ teacher.subject }}</small></span>
              <span class="state" :class="{ off: !teacher.enabled }">{{ teacher.enabled ? '已启用' : '已禁用' }}</span>
              <ChevronRight :size="16"/>
            </button>
          </div>
          <article :key="selected.id" class="profile" :style="{ order: rows.indexOf(selected) }" aria-label="教师资料">
            <header>
              <Portrait v-bind="portrait(selected.id)"/>
              <div class="identity"><h2>{{ selected.name }}</h2><small>ID {{ selected.id }}</small></div>
              <span class="state"
                    :class="{ off: !selected.enabled }">{{ selected.enabled ? '已启用' : '已禁用' }}</span>
            </header>
            <dl>
              <div>
                <dt>授课方向</dt>
                <dd>{{ selected.subject }}</dd>
              </div>
              <div>
                <dt>账号</dt>
                <dd>{{ selected.account }}</dd>
              </div>
              <div>
                <dt>邮箱</dt>
                <dd>{{ selected.email }}</dd>
              </div>
              <div>
                <dt>创建日期</dt>
                <dd>{{ selected.created }}</dd>
              </div>
              <div>
                <dt>今日课程</dt>
                <dd>{{ lesson ? lesson.time + ' · ' + lesson.course : '暂未排课' }}</dd>
              </div>
            </dl>
            <div class="row-actions">
              <button class="edit" @click="open('编辑', selected)">
                <PencilLine :size="14"/>
                编辑
              </button>
              <button :class="selected.enabled ? 'disable' : 'enable'" @click="open('状态', selected)">
                {{ selected.enabled ? '禁用' : '启用' }}
              </button>
            </div>
          </article>
        </template>
        <table v-else-if="rows.length">
          <thead>
          <tr>
            <th>用户</th>
            <th>账号</th>
            <th>角色</th>
            <th>邮箱</th>
            <th>状态</th>
            <th>创建日期</th>
            <th>操作</th>
          </tr>
          </thead>
          <tbody>
          <tr v-for="user in rows" :key="user.id">
            <td>
              <div class="person">
                <Portrait v-bind="portrait(user.id)"/>
                <div><b>{{ user.name }}</b><small>ID {{ user.id }}</small></div>
              </div>
            </td>
            <td data-title="账号">{{ user.account }}</td>
            <td data-title="角色">{{ user.role }}</td>
            <td data-title="邮箱">{{ user.email }}</td>
            <td><span class="state" :class="{ off: !user.enabled }">{{ user.enabled ? '已启用' : '已禁用' }}</span></td>
            <td data-title="创建日期">{{ user.created }}</td>
            <td>
              <div class="row-actions">
                <button @click="open('编辑', user)">
                  <PencilLine :size="14"/>
                  编辑
                </button>
                <button :class="user.enabled ? 'disable' : 'enable'" @click="open('状态', user)">
                  {{ user.enabled ? '禁用' : '启用' }}
                </button>
              </div>
            </td>
          </tr>
          </tbody>
        </table>
        <div v-else class="empty">
          <UserRoundSearch :size="32"/>
          <p>没有匹配的{{ noun }}</p>
          <button @click="reset">清空筛选条件</button>
        </div>
      </div>
      <GlassPagination v-model:page="page" v-model:page-size="pageSize"
                       :pages="pages" :total="filtered.length" :noun="noun"/>
    </div>

    <dialog ref="dialog" aria-labelledby="user-dialog-title">
      <form v-if="draft" @submit.prevent="submit" @input="error = ''">
        <div class="dialog-head">
          <h2 id="user-dialog-title">{{ mode === '状态' ? action : mode }}{{ noun }}</h2>
          <button type="button" aria-label="关闭" @click="dialog?.close()">
            <X :size="18"/>
          </button>
        </div>
        <p v-if="mode === '状态'">确定{{ action }}「{{ draft.name }}」（{{ draft.account }}）吗？此操作仅影响模拟数据。</p>
        <template v-else>
          <label>姓名<input v-model.trim="draft.name" autofocus required maxlength="30"
                            placeholder="请输入姓名"/></label>
          <label>账号<input v-model.trim="draft.account" required maxlength="32" pattern="\S+" title="账号不能含有空格"
                            placeholder="请输入账号"/></label>
          <label>邮箱<input v-model.trim="draft.email" required type="email" maxlength="120"
                            placeholder="name@example.com"/></label>
          <label v-if="!teacherMode">角色<select v-model="draft.role">
            <option v-for="item in roles" :key="item">{{ item }}</option>
          </select></label>
          <label v-if="draft.role === '教师'">授课方向<select v-model="draft.subject">
            <option v-for="item in subjects" :key="item">{{ item }}</option>
          </select></label>
          <label v-if="mode === '新增'">初始状态<select v-model="draft.enabled">
            <option :value="true">启用</option>
            <option :value="false">禁用</option>
          </select></label>
        </template>
        <p v-if="error" class="glass-error" role="alert">
          <AlertCircle aria-hidden="true"/>
          {{ error }}
        </p>
        <div class="buttons">
          <button type="button" @click="dialog?.close()">取消</button>
          <button type="submit" class="review-link" :class="{ danger: mode === '状态' && draft.enabled }">
            {{ mode === '状态' ? '确认' + action : '保存' }}
          </button>
        </div>
      </form>
    </dialog>
  </section>
</template>

<style scoped>
.users {
  container-type: inline-size;
}

.users, .directory {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.overview, .controls {
  flex: none;
}

.results, .roster, .profile {
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: #69504180 transparent;
}

.results {
  scroll-padding-top: 42px;
}

.results.split {
  display: grid;
  grid-template-columns: minmax(260px, 2fr) minmax(0, 3fr);
  gap: 18px;
}

.results :focus-visible {
  outline-offset: -3px;
}

thead {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #fff1e6;
  border-radius: 12px;
}

.controls, .segments, .lookup, .person, .row-actions, .dialog-head, .buttons {
  display: flex;
  align-items: center;
  gap: 10px;
}

.controls {
  flex-wrap: wrap;
  margin-bottom: 18px;
}

.segments, .lookup, .controls select, .reset {
  background: var(--tile);
  border: 1px solid var(--line);
  border-radius: 28px;
}

.controls, table {
  font-size: 13px;
}

.segments {
  padding: 3px;
  gap: 2px;
}

.segments button {
  gap: 6px;
  padding: 7px 14px;
  border-radius: inherit;
}

.segments span {
  font-size: 12px;
  opacity: .82;
}

.segments button[aria-pressed=true] {
  background: var(--accent);
  color: white;
}

.lookup {
  margin-left: auto;
  padding: 0 14px;
  min-width: 0;
}

.users input, .users select {
  font: inherit;
  color: inherit;
  width: 100%;
  min-width: 0;
}

.lookup input {
  width: 200px;
  padding: 0;
  height: 40px;
  outline: none;
}

.lookup:focus-within {
  outline: 2px solid var(--accent);
}

select {
  cursor: pointer;
}

.controls select {
  width: auto;
  height: 42px;
  padding-inline: 12px;
}

.reset {
  gap: 6px;
  height: 42px;
  padding-inline: 14px;
}

table {
  width: 100%;
  border-spacing: 0;
  text-align: left;
}

th, td {
  padding: 10px clamp(6px, 1cqw, 20px);
}

th {
  background: var(--tile);
  font-weight: 500;
  white-space: nowrap;
  color: #4f4841;
}

th:first-child {
  border-radius: 12px 0 0 12px;
}

th:last-child {
  border-radius: 0 12px 12px 0;
  text-align: right;
  padding-right: 24px;
}

tbody tr + tr td {
  border-top: 1px solid #fff7;
}

tbody tr:hover {
  background: var(--cream);
}

td {
  overflow-wrap: anywhere;
}

td:first-child {
  width: 17%;
}

td:nth-child(2) {
  width: 16%;
}

td:nth-child(4) {
  width: 24%;
}

td:nth-child(3), td:nth-child(6) {
  white-space: nowrap;
}

.person .portrait {
  width: 36px;
}

.person b {
  font-size: 14px;
}

.person small {
  display: block;
}

.state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  color: #075f50;
  background: #defff0b5;
  border-radius: 20px;
  white-space: nowrap;
  font-size: 12px;
}

.state::before {
  content: '';
  height: 6px;
  width: 6px;
  border-radius: 50%;
  background: currentColor;
}

.state.off {
  background: #fff0e2bc;
  color: #953d20;
}

.row-actions {
  justify-content: flex-end;
  gap: 6px;
}

.row-actions button {
  gap: 5px;
  padding: 7px 10px;
  border-radius: 18px;
  white-space: nowrap;
}

.row-actions button:hover, .reset:hover {
  background: #fff9;
}

.disable {
  color: #963119;
}

.enable, .empty button {
  color: var(--brand);
}

.empty button {
  text-decoration: underline;
  padding: 10px;
}

.dialog-head button {
  width: 34px;
  height: 34px;
  border-radius: 50%;
}

dialog {
  width: min(440px, 94vw);
  padding: 26px;
  color: inherit;
  border-radius: 24px;
  border: 1px solid #ffffffcf;
  background: #fff9f1ed;
  backdrop-filter: blur(30px);
  box-shadow: 0 24px 80px #2c190e33;
}

dialog::backdrop {
  background: #21170f52;
  backdrop-filter: blur(5px);
}

.dialog-head {
  justify-content: space-between;
  margin-bottom: 14px;
}

.dialog-head button {
  background: #fff9;
}

dialog p {
  overflow-wrap: anywhere;
}

dialog label {
  display: block;
  font-size: 13px;
  margin-block: 12px;
}

dialog input, dialog select {
  display: block;
  margin-top: 5px;
  border: 1px solid #483a2926;
  background: #fffc;
  padding-inline: 12px;
  height: 42px;
  border-radius: 12px;
}

.buttons {
  justify-content: flex-end;
  margin-top: 22px;
}

.buttons button {
  padding: 10px 21px;
}

.danger {
  background: #a43721;
}

.schedule {
  margin-left: auto;
  font-size: 13px;
  gap: 6px;
}

.roster {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.entry, .profile {
  background: var(--tile);
  border: 1px solid var(--line);
  border-radius: 18px;
  font-size: 14px;
}

.entry, .profile header {
  display: flex;
  align-items: center;
  gap: 12px;
}

.entry {
  flex: none;
  width: 100%;
  padding: 10px 14px;
  text-align: left;
  align-self: start;
}

.entry:hover {
  background: #ffffff85;
}

.entry[aria-pressed=true] {
  background: linear-gradient(110deg, #fff7eced, #ffffff9c);
  border-color: #ffa266;
  box-shadow: inset 3px 0 #ff873c, 0 4px 12px #773a1010;
}

.entry .portrait {
  width: 40px;
}

.identity {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}

.entry b {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.identity small {
  display: block;
  margin-top: 3px;
}

.profile {
  padding: clamp(16px, 2cqw, 28px);
  background: linear-gradient(135deg, #ffffffad, #fff8ed55);
  box-shadow: inset 0 1px 1px #fff9, 0 8px 30px #43240609;
}

.profile .portrait {
  width: 56px;
}

.profile dl {
  margin: 14px 0;
}

.profile dl div {
  display: flex;
  padding: 11px 0;
  border-bottom: 1px solid #6745251a;
}

.profile dt {
  flex: 0 0 28%;
  color: #675c53;
}

.profile dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.profile .row-actions {
  gap: 10px;
}

.profile .row-actions button {
  padding: 9px 20px;
  background: #ffffff85;
  border: 1px solid var(--line);
}

.profile .row-actions .edit {
  background: #fff;
  color: #000;
  font-size: 13px;
}

.profile .row-actions .edit:hover {
  background: var(--accent);
  color: #fff;
}

@container (max-width: 680px) {
  .results.split {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .roster {
    display: contents;
  }

  .profile {
    flex: none;
    overflow: visible;
  }

  .entry {
    width: 100%;
    padding: 10px;
    gap: 8px;
  }

  .entry[aria-pressed=true] > svg:last-child {
    transform: rotate(90deg);
  }

  .profile header {
    display: none;
  }

  .profile .row-actions button {
    flex: 1;
    justify-content: center;
    min-height: 42px;
  }

  .profile dl {
    margin-top: 0;
  }

  .profile dt {
    flex-basis: 74px;
  }

  .profile dl div {
    padding: 8px 0;
  }

  .profile {
    padding: 12px;
    font-size: 13px;
  }
}

@container (max-width: 460px) {
  .overview:has(.schedule) > div {
    width: 100%;
  }

  .users .overview:has(.schedule) p {
    max-width: none;
  }

  .schedule {
    margin: 0 auto 0 0;
  }
}

:where(.animated) .profile :where(header, dl div, .row-actions) {
  animation: reveal-detail .32s cubic-bezier(.2, .78, .24, 1) backwards;
}

.profile dl div:nth-child(1) {
  animation-delay: 30ms;
}

.profile dl div:nth-child(2) {
  animation-delay: 60ms;
}

.profile dl div:nth-child(3) {
  animation-delay: 90ms;
}

.profile dl div:nth-child(4) {
  animation-delay: 120ms;
}

.profile dl div:nth-child(5) {
  animation-delay: 150ms;
}

.profile .row-actions {
  animation-delay: 180ms;
}

@keyframes reveal-detail {
  from {
    opacity: .2;
    transform: translateY(6px);
    filter: blur(2px);
  }
}

.animated .state {
  transition: background-color .25s, color .25s;
}

@media (max-height: 830px) {
  .entry {
    padding-block: 7px;
  }

  .profile dl div {
    padding-block: 9px;
  }

  th, td {
    padding-block: 7px;
  }

  .controls {
    margin-bottom: 12px;
  }

  .directory {
    padding-block: 14px;
  }
}

@container (max-width: 920px) {
  .segments {
    margin-right: auto;
  }

  .lookup {
    margin-left: 0;
  }

  th, td {
    padding-inline: 6px;
  }

  .row-actions button {
    padding-inline: 5px;
  }
}

@container (max-width: 800px) {
  .segments {
    width: 100%;
  }

  .segments button {
    flex: 1;
    padding-inline: 4px;
  }

  .lookup {
    flex: 1;
  }

  .lookup input {
    width: 100%;
  }

  table, tbody {
    display: block;
  }

  thead {
    display: none;
  }

  tbody {
    display: grid;
    gap: 10px;
  }

  tbody tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    background: var(--tile);
    border-radius: 14px;
    padding: 12px;
    gap: 8px;
  }

  .directory td {
    width: auto;
    grid-column: 1/-1;
    padding: 0;
    border: none;
  }

  .directory td:first-child {
    grid-column: 1;
  }

  .directory td:nth-child(5) {
    grid-column: 2;
    grid-row: 1;
    align-self: center;
  }

  td[data-title] {
    display: flex;
    gap: 10px;
  }

  td[data-title]::before {
    content: attr(data-title);
    flex: 0 0 60px;
    color: var(--muted);
  }

  td .row-actions {
    border-top: 1px solid #5845351e;
    padding-top: 6px;
    gap: 18px;
  }
}

@container (max-width: 460px) {
  .directory {
    padding: 10px;
  }

  .controls {
    gap: 8px;
  }

  .lookup {
    flex-basis: 100%;
  }

  .controls select {
    flex: 1;
  }

  .segments button {
    font-size: 12px;
    gap: 3px;
    white-space: nowrap;
  }

  .users .overview p {
    max-width: 150px;
    font-size: 12px;
  }

  .overview .review-link {
    flex-shrink: 0;
  }

  .overview .review-link svg {
    display: none;
  }

  dialog {
    padding: 18px;
  }
}

@media (max-height: 650px) {
  .users .overview {
    margin-bottom: 6px;
    gap: 5px;
  }

  .users .overview p {
    margin-top: 0;
  }

  .controls {
    gap: 5px;
    margin-bottom: 6px;
  }

  .lookup input, .controls select, .reset {
    height: 32px;
  }

  .segments button {
    padding-block: 4px;
  }

  .directory {
    padding-block: 6px;
  }
}
</style>
