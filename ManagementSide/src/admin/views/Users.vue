<script setup lang="ts">
import {computed, nextTick, onMounted, ref, watch} from 'vue'
import {useRoute} from 'vue-router'
import {dataMotion} from '../preferences'
import {
  AlertCircle,
  CalendarDays,
  ChevronRight,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  UserRoundSearch,
  X
} from 'lucide-vue-next'
import {notify} from '@/utils/notify'
import GlassPagination from '../GlassPagination.vue'
import GlassSelect from '../GlassSelect.vue'
import Portrait from '../Portrait.vue'
import {
  createAdminUser,
  listAdminUsers,
  updateAdminUser,
  updateAdminUserStatus,
  userErrorMessage,
  type AdminUser,
  type UserRole
} from '@/api/adminUsers'

/** 页面内部使用的用户结构：角色用中文展示，id 对应后端 USER_ID。 */
interface DirectoryUser {
  id: string
  name: string
  account: string
  email: string
  phone: string
  address: string
  role: '学生' | '教师'
  enabled: boolean
  created: string
}

/** 弹窗里的编辑草稿，比列表数据多一个只在新增时填写的初始密码。 */
interface DraftUser extends DirectoryUser {
  password: string
}

const teacherMode = useRoute().path === '/teachers'
const noun = teacherMode ? '教师' : '用户'
const selectedId = ref<string>()
const users = ref<DirectoryUser[]>([])
const loading = ref(false)
const refreshing = ref(false)
const submitting = ref(false)
const colors = ['#efb486', '#b4cfe1', '#ece0ba', '#bbd5c4', '#ebb4ac', '#c9c0df']
const roleLabels: Record<UserRole, DirectoryUser['role']> = {STUDENT: '学生', TEACHER: '教师'}
/** 用户角色列表，筛选、下拉选项和统计都按这两个角色展示。 */
const roles = ['学生', '教师'] as const

/** 标题下方的说明文案，按当前页面是用户管理还是教师管理分别说明可做的操作。 */
const subtitle = teacherMode
    ? '查看和管理教师账号与个人资料，可以搜索、新增、编辑，也可以启用或禁用账号'
    : '查看和管理所有学生、教师的账号，可以搜索、新增、编辑，也可以启用或禁用账号'
const roleCodes: Record<DirectoryUser['role'], UserRole> = {'学生': 'STUDENT', '教师': 'TEACHER'}

/** 筛选工具栏的角色下拉选项，空字符串代表不限制角色。 */
const roleFilters: { label: string; value: string }[] = [
  {label: '全部角色', value: ''},
  ...roles.map(item => ({label: item, value: item as string})),
]
/** 弹窗里的角色下拉选项，值是页面内部使用的中文角色名。 */
const roleChoices: { label: string; value: DirectoryUser['role'] }[] = roles.map(item => ({
  label: item,
  value: item,
}))
/** 弹窗里的初始状态下拉选项，值直接对应实体里的 enabled 字段。 */
const statusChoices: { label: string; value: boolean }[] = [
  {label: '启用', value: true},
  {label: '禁用', value: false},
]

function toUser(row: AdminUser): DirectoryUser {
  return {
    id: row.userId,
    name: row.displayName,
    account: row.account,
    email: row.mail ?? '',
    phone: row.phoneNumber ?? '',
    address: row.address ?? '',
    role: row.role === 'TEACHER' ? '教师' : '学生',
    enabled: row.enabled,
    created: row.created ?? '',
  }
}

async function load() {
  loading.value = true
  try {
    users.value = (await listAdminUsers()).map(toUser)
  } finally {
    loading.value = false
  }
}

/** 根据用户 ID 计算头像序号和颜色，同一用户每次打开都保持一致。 */
function portrait(id: string) {
  let hash = 0
  for (const char of id) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % 9973
  return {index: hash, color: colors[hash % colors.length]}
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
          ? user.role === '教师'
          : !role.value || role.value === user.role) &&
      [user.name, user.account, user.email, user.id].some(value => value.toLowerCase().includes(term)))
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
const filters = [role, keyword, status, pageSize]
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
onMounted(async () => {
  await load()
  replay()
})
watch([keyword, role, status, pageSize, page], ([term], [previous]) => {
  scrollToStart()
  revealRows(term !== previous)
}, {flush: 'post'})
watch(pages, count => {
  page.value = Math.min(page.value, count)
})

async function selectTeacher(id: string, event: MouseEvent) {
  const entry = event.currentTarget as HTMLButtonElement
  selectedId.value = id
  await nextTick()
  entry.scrollIntoView({block: 'nearest'})
}

function reset() {
  keyword.value = role.value = ''
  status.value = '全部'
  page.value = 1
}

/** 进度条至少展示的毫秒数，避免后端响应过快时只闪一下看不出正在刷新。 */
const refreshFloor = 420

/** 重新拉取当前用户管理列表；刷新期间显示进度条，数据到位后重播打开页面时的逐行入场动画。 */
async function refresh() {
  if (loading.value || refreshing.value) return
  refreshing.value = true
  const started = performance.now()
  try {
    await load()
    const rest = refreshFloor - (performance.now() - started)
    if (rest > 0) await new Promise(resolve => setTimeout(resolve, rest))
  } catch (cause) {
    refreshing.value = false
    notify.error(userErrorMessage(cause))
    return
  }
  refreshing.value = false
  await nextTick()
  scrollToStart()
  revealRows(false, 120)
  notify.success('已刷新' + noun + '数据')
}

const dialog = ref<HTMLDialogElement>()
const mode = ref<'新增' | '编辑' | '状态'>('新增')
const draft = ref<DraftUser>()
const error = ref('')
const action = computed(() => draft.value?.enabled ? '禁用' : '启用')

async function open(kind: typeof mode.value, user?: DirectoryUser) {
  mode.value = kind
  error.value = ''
  // 编辑时手机号输入框不展示当前号码，统一清空，只有重新输入新号码才会提交修改。
  draft.value = user ? {...user, phone: '', password: ''} : {
    id: '', name: '', account: '', email: '', phone: '', address: '',
    role: teacherMode || role.value === '教师' ? '教师' : '学生',
    enabled: true, created: '', password: '',
  }
  await nextTick()
  dialog.value?.showModal()
}

async function submit() {
  const current = draft.value
  if (!current || submitting.value) return
  error.value = ''
  if (mode.value === '状态') {
    submitting.value = true
    try {
      await updateAdminUserStatus(current.id, !current.enabled)
      await load()
    } catch (cause) {
      error.value = userErrorMessage(cause)
      return
    } finally {
      submitting.value = false
    }
    dialog.value?.close()
    notify.success('已' + (current.enabled ? '禁用' : '启用') + noun + '「' + current.name + '」')
    return
  }
  if (!current.name || !current.email || (mode.value === '编辑' && !current.account)) {
    error.value = mode.value === '新增' ? '请填写姓名和邮箱。' : '请填写姓名、账号和邮箱。'
    return
  }
  if (mode.value === '新增' && current.password && (current.password.length < 8 || current.password.length > 128)) {
    error.value = '初始密码需为 8 至 128 个字符。'
    return
  }
  if (current.phone && !/^1[3-9]\d{9}$/.test(current.phone)) {
    error.value = '请输入正确的 11 位手机号。'
    return
  }
  if (mode.value === '编辑') {
    for (const field of ['account', 'email'] as const) {
      if (users.value.some(other => other.id !== current.id && other[field].toLowerCase() === current[field].toLowerCase())) {
        error.value = field === 'account' ? '该账号已存在，请更换账号。' : '该邮箱已被使用，请更换邮箱。'
        return
      }
    }
  } else if (users.value.some(other => other.email.toLowerCase() === current.email.toLowerCase())) {
    error.value = '该邮箱已被使用，请更换邮箱。'
    return
  }
  submitting.value = true
  let createdAccount = ''
  try {
    if (mode.value === '新增') {
      const created = await createAdminUser({
        displayName: current.name,
        mail: current.email,
        role: roleCodes[current.role],
        enabled: current.enabled,
        ...(current.phone ? {phoneNumber: current.phone} : {}),
        ...(current.password ? {password: current.password} : {}),
      })
      createdAccount = created.account
      reset()
      scrollToStart()
    } else {
      // 编辑时手机号输入框总是清空，只有重新填了新号码才提交 phoneNumber，否则后端保持原号码不变。
      await updateAdminUser(current.id, {
        displayName: current.name,
        account: current.account,
        mail: current.email,
        role: roleCodes[current.role],
        address: current.address,
        ...(current.phone ? {phoneNumber: current.phone} : {}),
      })
    }
    await load()
    if (mode.value === '编辑') selectedId.value = current.id
  } catch (cause) {
    error.value = userErrorMessage(cause)
    return
  } finally {
    submitting.value = false
  }
  dialog.value?.close()
  if (mode.value === '新增') {
    const passwordTip = current.password ? '' : '，初始密码与账号一致'
    notify.success('已新增' + noun + '「' + current.name + '」，登录账号 ' + createdAccount + passwordTip)
  } else {
    notify.success('已更新' + noun + '「' + current.name + '」')
  }
}
</script>

<template>
  <section class="users" :class="{ animated: dataMotion }">
    <div class="overview">
      <div><h1>{{ noun }}管理</h1>
        <p>{{ subtitle }}</p></div>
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
                 :placeholder="'姓名、账号、邮箱或 ID'"
                 :aria-label="'搜索' + noun"/>
        </label>
        <GlassSelect v-if="!teacherMode" v-model="role" class="role-filter" pill label="筛选角色"
                     :options="roleFilters"/>
        <button class="refresh" :disabled="loading || refreshing" @click="refresh">
          <RefreshCw :size="14" :class="{ spin: loading || refreshing }"/>
          刷新
        </button>
      </div>
      <div class="reload" :class="{ active: refreshing }" aria-hidden="true">
        <i/>
      </div>
      <div ref="results" class="results" :class="{ split: teacherMode && selected, refreshing }">
        <template v-if="teacherMode && selected">
          <div ref="roster" class="roster">
            <button v-for="(teacher, index) in rows" :key="teacher.id" class="entry"
                    :style="{ order: index }" :aria-pressed="teacher.id === selected.id"
                    @click="selectTeacher(teacher.id, $event)">
              <Portrait v-bind="portrait(teacher.id)"/>
              <span class="identity"><b>{{ teacher.name }}</b><small>{{ teacher.account }}</small></span>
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
            <th>手机号</th>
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
            <td data-title="手机号">{{ user.phone || '—' }}</td>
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
        <div v-else-if="loading" class="empty">
          <p>正在加载{{ noun }}…</p>
        </div>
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
        <p v-if="mode === '状态'">确定{{ action }}「{{ draft.name }}」（{{ draft.account
          }}）吗？{{ draft.enabled ? '禁用后该账号将无法登录系统。' : '启用后该账号可以重新登录系统。' }}</p>
        <template v-else>
          <p v-if="mode === '新增'" class="form-tip">
            登录账号由系统自动生成；初始密码留空时与账号一致，用户首次登录后需要修改密码。
          </p>
          <label>姓名<input v-model.trim="draft.name" autofocus required maxlength="30"
                            placeholder="请输入姓名"/></label>
          <label v-if="mode === '编辑'">账号<input v-model.trim="draft.account" required maxlength="32" pattern="\S+"
                                                   title="账号不能含有空格"
                                                   placeholder="请输入账号"/></label>
          <label>邮箱<input v-model.trim="draft.email" required type="email" maxlength="120"
                            placeholder="name@example.com"/></label>
          <label>手机号<input v-model.trim="draft.phone" type="tel" maxlength="11"
                              inputmode="numeric" autocomplete="off"
                              :placeholder="mode === '新增' ? '选填，请输入 11 位手机号' : '留空则不修改，请输入新的 11 位手机号'"/></label>
          <label v-if="mode === '编辑'">地址<input v-model.trim="draft.address" maxlength="255"
                                                   placeholder="请输入联系地址"/></label>
          <label v-if="mode === '新增'">初始密码<input v-model="draft.password" type="password"
                                                       maxlength="128" autocomplete="new-password"
                                                       placeholder="留空则与账号一致，填写需 8 至 128 个字符"/></label>
          <div class="field">
            <span class="field-label">角色</span>
            <GlassSelect v-model="draft.role" label="角色" :options="roleChoices"/>
          </div>
          <div v-if="mode === '新增'" class="field">
            <span class="field-label">初始状态</span>
            <GlassSelect v-model="draft.enabled" label="初始状态" :options="statusChoices"/>
          </div>
        </template>
        <p v-if="error" class="glass-error" role="alert">
          <AlertCircle aria-hidden="true"/>
          {{ error }}
        </p>
        <div class="buttons">
          <button type="button" @click="dialog?.close()">取消</button>
          <button type="submit" class="review-link" :disabled="submitting"
                  :class="{ danger: mode === '状态' && draft.enabled }">
            {{ submitting ? '处理中…' : mode === '状态' ? '确认' + action : '保存' }}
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
  transition: opacity .18s ease;
}

/* 刷新期间让表格整体淡出，数据回来后配合逐行入场动画重新显示。 */
.results.refreshing {
  opacity: .45;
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

.segments, .lookup, .refresh {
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

.users input {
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

.refresh {
  gap: 6px;
  height: 42px;
  padding-inline: 14px;
}

.refresh:disabled {
  cursor: default;
  opacity: .72;
}

.refresh .spin {
  animation: spin .8s linear infinite;
}

/* 刷新进度条：悬在表格上沿，刷新期间滑块循环扫过，结束后淡出。 */
.reload {
  flex: none;
  height: 3px;
  margin: -12px 0 9px;
  overflow: hidden;
  border-radius: 2px;
  background: #483a2914;
  opacity: 0;
  transition: opacity .18s ease;
}

.reload.active {
  opacity: 1;
}

.reload i {
  display: block;
  width: 36%;
  height: 100%;
  border-radius: 2px;
  background: var(--spark);
  animation: reload-slide 1.05s cubic-bezier(.45, 0, .55, 1) infinite;
}

@keyframes reload-slide {
  from {
    transform: translateX(-110%);
  }
  to {
    transform: translateX(310%);
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

table {
  width: 100%;
  border-spacing: 0;
  text-align: left;
}

th, td {
  padding: 10px clamp(8px, 1.1cqw, 22px);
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

/* 各列宽度按「内容宽度 + 相近留白」分配，加起来正好 100%，让列与列之间的空白看起来均匀。 */
td:nth-child(1) {
  width: 14%;
}

td:nth-child(2) {
  width: 12%;
}

td:nth-child(3) {
  width: 10%;
}

td:nth-child(4) {
  width: 17%;
}

td:nth-child(5) {
  width: 13%;
}

td:nth-child(6) {
  width: 12%;
}

td:nth-child(7) {
  width: 11%;
}

td:nth-child(8) {
  width: 11%;
  padding-right: 24px;
}

td:nth-child(3), td:nth-child(5), td:nth-child(6), td:nth-child(7) {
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

/* 操作列按钮做成椭圆胶囊样式，和页面的液态玻璃风格保持一致。 */
.row-actions button {
  gap: 5px;
  padding: 6px 14px;
  border: 1px solid #e2c8b3b3;
  border-radius: 999px;
  background: #ffffffb8;
  white-space: nowrap;
}

.row-actions button:hover, .refresh:hover {
  background: #fff;
  border-color: #d6b399;
  box-shadow: 0 4px 12px #6b3a1a1a;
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

/* 弹窗打开时只压暗后面的页面，不做模糊处理。 */
dialog::backdrop {
  background: #21170f52;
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

dialog label, dialog .field {
  display: block;
  font-size: 13px;
  margin-block: 12px;
}

/* 新增用户弹窗顶部的规则提示，说明账号由系统生成以及初始密码的默认规则。 */
dialog .form-tip {
  margin: -2px 0 12px;
  padding: 9px 12px;
  border-radius: 12px;
  background: #fff1e4b8;
  color: #6b5446;
  font-size: 12px;
  line-height: 1.55;
}

dialog .field .glass-select {
  margin-top: 5px;
}

dialog input {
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
    padding-inline: 10px;
  }

  th:last-child, td:nth-child(8) {
    padding-right: 12px;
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

  .directory td:nth-child(6) {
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

  .controls .role-filter {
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

  .lookup input, .controls .role-filter :deep(.trigger), .refresh {
    height: 32px;
  }

  .reload {
    margin: -3px 0 0;
  }

  .segments button {
    padding-block: 4px;
  }

  .directory {
    padding-block: 6px;
  }
}
</style>
