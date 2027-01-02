<script setup lang="ts">
import {computed, onMounted, reactive, ref, watch} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {
  AlertCircle,
  Info,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
} from 'lucide-vue-next'
import ReviewSettings from './ReviewSettings.vue'
import GlassSelect from '../GlassSelect.vue'
import {
  getBasicConfig,
  getMailConfig,
  getNotificationConfig,
  getSecurityConfig,
  saveBasicConfig,
  saveMailConfig,
  saveNotificationConfig,
  saveSecurityConfig,
  sendTestMail,
  systemConfigErrorMessage,
  type BasicConfigVo,
  type MailConfigVo,
  type NotificationConfigVo,
  type SecurityConfigVo,
} from '@/api/adminSystemConfig'
import {notify} from '@/utils/notify'
import {confirmAction} from '../confirm'
import {formatDateTime} from '../course/courseMeta'
import {dataMotion, expanded, loginMotion} from '../preferences'
import {
  SETTING_GROUPS,
  SETTING_SECTIONS,
  cloneDefaultSettings,
  loadSystemSettings,
  normalizeSystemSettings,
  resolveSettingTab,
  saveSystemSettings,
  type EmailSettings,
  type SettingTabId,
  type SystemSettingsDraft,
} from '../settings/configSchema'

const route = useRoute()
const router = useRouter()

/** 当前激活的系统设置分组 ID，初始化时从 URL `?tab=` 解析。 */
const activeTab = ref<SettingTabId>(resolveSettingTab(route.query.tab))
/** 已保存快照（其中 general 与 email 来自后端数据库，其余分组来自浏览器本地模板）。 */
const saved = reactive<SystemSettingsDraft>(loadSystemSettings())
/** 页面表单草稿，与 saved 对比用于脏状态检测及放弃修改回滚。 */
const draft = reactive<SystemSettingsDraft>(normalizeSystemSettings(saved))
/** SMTP 授权码仅保留在当前内存输入中，保存时随 PUT 请求发给后端，绝不写入 localStorage 或导出 JSON。 */
const smtpPassword = ref('')
/** 测试发信收件人邮箱输入值，仅在当前页面会话中临时保存。 */
const testRecipient = ref('')
/** 平台基础信息服务端状态与并发请求序号，避免慢响应覆盖最新加载结果。 */
const basicLoading = ref(false)
const basicSaving = ref(false)
const basicLoadError = ref('')
const basicLoaded = ref(false)
const basicUpdatedTime = ref<string | null>(null)
let basicLoadSeq = 0
/** 邮箱集成配置服务端状态与并发请求序号，独立于本地前端模板。 */
const mailLoading = ref(false)
const mailSaving = ref(false)
const mailTesting = ref(false)
const mailLoadError = ref('')
const mailLoaded = ref(false)
const mailHasPassword = ref(false)
const mailUpdatedTime = ref<string | null>(null)
const mailUpdatedBy = ref<string | null>(null)
let mailLoadSeq = 0
/** 安全与会话策略服务端状态与并发请求序号。 */
const securityLoading = ref(false)
const securitySaving = ref(false)
const securityLoadError = ref('')
const securityLoaded = ref(false)
const securityUpdatedTime = ref<string | null>(null)
let securityLoadSeq = 0
/** 通知与提醒策略服务端状态与并发请求序号。 */
const notificationLoading = ref(false)
const notificationSaving = ref(false)
const notificationLoadError = ref('')
const notificationLoaded = ref(false)
const notificationUpdatedTime = ref<string | null>(null)
let notificationLoadSeq = 0

const activeMeta = computed(() => {
  return SETTING_GROUPS.find(item => item.id === activeTab.value) ?? SETTING_GROUPS[0]
})

/** 仅可保存的模板分组需要追踪脏状态；界面动效开关直接绑定 localStorage 实时生效。 */
const hasDraftGroup = computed(() => {
  return activeTab.value === 'general'
      || activeTab.value === 'security'
      || activeTab.value === 'notification'
      || activeTab.value === 'email'
      || activeTab.value === 'course'
})

/** 将后端返回的基础信息配置视图写入草稿与已保存快照。 */
function applyBasicConfig(data: BasicConfigVo) {
  const next = {
    platformName: data.platformName,
    platformSubtitle: data.platformSubtitle,
    supportEmail: data.supportEmail,
    footerText: data.footerText,
    icpNumber: data.icpNumber,
  }
  Object.assign(saved.general, next)
  Object.assign(draft.general, next)
  basicUpdatedTime.value = data.updatedTime
  basicLoaded.value = true
}

/** 从后端读取 BI_BASIC_CONFIG 平台基础信息配置，使用请求序号防止慢响应覆盖新状态。 */
async function loadBasicConfig() {
  const seq = ++basicLoadSeq
  basicLoading.value = true
  basicLoadError.value = ''
  try {
    const data = await getBasicConfig()
    if (seq !== basicLoadSeq) {
      return
    }
    applyBasicConfig(data)
  } catch (error) {
    if (seq !== basicLoadSeq) {
      return
    }
    basicLoadError.value = systemConfigErrorMessage(error, '加载基础信息失败，请确认后端服务与数据表已就绪')
  } finally {
    if (seq === basicLoadSeq) {
      basicLoading.value = false
    }
  }
}

/** 将后端返回的安全与会话策略视图写入草稿与已保存快照。 */
function applySecurityConfig(data: SecurityConfigVo) {
  const next = {
    idleTimeoutMinutes: data.idleTimeoutMinutes,
    maxLoginAttempts: data.maxLoginAttempts,
    allowRememberPassword: data.allowRememberPassword,
    requireStrongPassword: data.requireStrongPassword,
    passwordMinLength: data.passwordMinLength,
    requireUppercase: data.requireUppercase,
    requireLowercase: data.requireLowercase,
    requireDigit: data.requireDigit,
    requireSpecialChar: data.requireSpecialChar,
  }
  Object.assign(saved.security, next)
  Object.assign(draft.security, next)
  securityUpdatedTime.value = data.updatedTime
  securityLoaded.value = true
}

/** 从后端读取安全与会话策略配置，使用请求序号防止慢响应覆盖新状态。 */
async function loadSecurityConfig() {
  const seq = ++securityLoadSeq
  securityLoading.value = true
  securityLoadError.value = ''
  try {
    const data = await getSecurityConfig()
    if (seq !== securityLoadSeq) {
      return
    }
    applySecurityConfig(data)
  } catch (error) {
    if (seq !== securityLoadSeq) {
      return
    }
    securityLoadError.value = systemConfigErrorMessage(error, '加载安全与会话配置失败，请稍后重试')
  } finally {
    if (seq === securityLoadSeq) {
      securityLoading.value = false
    }
  }
}

/** 实时生成自定义密码强度规则的可读说明文案。 */
const passwordRuleSummary = computed(() => {
  if (!draft.security.requireStrongPassword) {
    return '当前未强制要求强密码，用户可使用任意符合基础长度要求的密码。'
  }
  const parts: string[] = []
  if (draft.security.requireUppercase) {
    parts.push('大写字母')
  }
  if (draft.security.requireLowercase) {
    parts.push('小写字母')
  }
  if (draft.security.requireDigit) {
    parts.push('数字')
  }
  if (draft.security.requireSpecialChar) {
    parts.push('特殊字符')
  }
  if (parts.length === 0) {
    return `至少 ${draft.security.passwordMinLength} 位（请至少勾选一项字符类型要求）`
  }
  return `至少 ${draft.security.passwordMinLength} 位，且必须包含：${parts.join('、')}`
})

/** 将后端返回的通知与提醒策略视图写入草稿与已保存快照。 */
function applyNotificationConfig(data: NotificationConfigVo) {
  const next = {
    pollIntervalSeconds: data.pollIntervalSeconds,
    enableSound: data.enableSound,
    pendingReviewAlert: data.pendingReviewAlert,
    announcementPopup: data.announcementPopup,
  }
  Object.assign(saved.notification, next)
  Object.assign(draft.notification, next)
  notificationUpdatedTime.value = data.updatedTime
  notificationLoaded.value = true
}

/** 从后端获取通知与提醒策略，使用请求序号防止慢响应覆盖新状态。 */
async function loadNotificationConfig() {
  const seq = ++notificationLoadSeq
  notificationLoading.value = true
  notificationLoadError.value = ''
  try {
    const data = await getNotificationConfig()
    if (seq !== notificationLoadSeq) {
      return
    }
    applyNotificationConfig(data)
  } catch (error) {
    if (seq !== notificationLoadSeq) {
      return
    }
    notificationLoadError.value = systemConfigErrorMessage(error, '加载通知与提醒配置失败，请稍后重试')
  } finally {
    if (seq === notificationLoadSeq) {
      notificationLoading.value = false
    }
  }
}

/** 将后端返回的邮箱配置视图写入草稿与已保存快照。 */
function applyMailConfig(data: MailConfigVo) {
  const next: EmailSettings = {
    enabled: data.enabled,
    smtpHost: data.smtpHost,
    smtpPort: data.smtpPort,
    security: data.security,
    senderName: data.senderName,
    senderEmail: data.senderEmail,
    username: data.username,
    notifyPendingReview: data.notifyPendingReview,
    notifyAnnouncement: data.notifyAnnouncement,
    notifySecurityAlert: data.notifySecurityAlert,
  }
  Object.assign(saved.email, next)
  Object.assign(draft.email, next)
  mailHasPassword.value = data.hasPassword
  mailUpdatedTime.value = data.updatedTime
  mailUpdatedBy.value = data.updatedBy
  mailLoaded.value = true
  smtpPassword.value = ''
}

/** 从后端读取 BI_MAIL_CONFIG 邮箱集成配置，使用请求序号防止慢响应覆盖新状态。 */
async function loadMailConfig() {
  const seq = ++mailLoadSeq
  mailLoading.value = true
  mailLoadError.value = ''
  try {
    const data = await getMailConfig()
    if (seq !== mailLoadSeq) {
      return
    }
    applyMailConfig(data)
  } catch (error) {
    if (seq !== mailLoadSeq) {
      return
    }
    mailLoadError.value = systemConfigErrorMessage(error, '加载邮箱配置失败，请确认后端服务与数据表已就绪')
  } finally {
    if (seq === mailLoadSeq) {
      mailLoading.value = false
    }
  }
}

/** 比较当前分组草稿与已保存快照，判断是否有未保存修改。 */
function isGroupDirty(tab: SettingTabId): boolean {
  if (tab === 'appearance' || tab === 'review') {
    return false
  }
  if (tab === 'email') {
    return smtpPassword.value.trim() !== '' || JSON.stringify(draft.email) !== JSON.stringify(saved.email)
  }
  return JSON.stringify(draft[tab]) !== JSON.stringify(saved[tab])
}

const isCurrentDirty = computed(() => isGroupDirty(activeTab.value))

/** 左侧页签副标题文案，区分后端直连、本地即时生效与本地模板。 */
function navSourceText(source: 'local-live' | 'backend' | 'template'): string {
  if (source === 'backend') {
    return '后端配置'
  }
  if (source === 'local-live') {
    return '即时生效'
  }
  return '模板配置'
}

onMounted(() => {
  if (activeTab.value === 'general') {
    void loadBasicConfig()
  } else if (activeTab.value === 'security') {
    void loadSecurityConfig()
  } else if (activeTab.value === 'notification') {
    void loadNotificationConfig()
  } else if (activeTab.value === 'email') {
    void loadMailConfig()
  }
})

/** 邮箱加密方式下拉选项，统一交给 GlassSelect 渲染。 */
const SMTP_SECURITY_OPTIONS = [
  {label: 'SSL / TLS（推荐）', value: 'ssl'},
  {label: 'STARTTLS', value: 'starttls'},
  {label: '不加密', value: 'none'},
] as const

/** 课程列表默认每页条数下拉选项，统一交给 GlassSelect 渲染。 */
const PAGE_SIZE_OPTIONS = [
  {label: '5 条 / 页', value: 5},
  {label: '10 条 / 页', value: 10},
  {label: '20 条 / 页', value: 20},
  {label: '50 条 / 页', value: 50},
] as const

/** 同步 URL 查询参数 `?tab=`，支持直接访问与刷新保留当前配置分组。 */
watch(() => route.query.tab, value => {
  const next = resolveSettingTab(value)
  if (next !== activeTab.value) {
    activeTab.value = next
    if (next === 'general' && !basicLoaded.value && !basicLoading.value) {
      void loadBasicConfig()
    } else if (next === 'security' && !securityLoaded.value && !securityLoading.value) {
      void loadSecurityConfig()
    } else if (next === 'notification' && !notificationLoaded.value && !notificationLoading.value) {
      void loadNotificationConfig()
    } else if (next === 'email' && !mailLoaded.value && !mailLoading.value) {
      void loadMailConfig()
    }
  }
})

/** 切换配置分组，如果当前分组存在未保存改动则先弹出确认提示。 */
async function selectTab(next: SettingTabId) {
  if (next === activeTab.value) {
    return
  }
  if (isCurrentDirty.value) {
    const confirmed = await confirmAction({
      title: '放弃未保存的配置？',
      message: `「${activeMeta.value.label}」有尚未保存的修改，切换分组后将丢失这些改动。`,
      confirmText: '放弃并切换',
      cancelText: '留在当前页',
      tone: 'warning',
    })
    if (!confirmed) {
      return
    }
    revertCurrentGroup()
  }
  activeTab.value = next
  if (next === 'general' && !basicLoaded.value && !basicLoading.value) {
    void loadBasicConfig()
  } else if (next === 'security' && !securityLoaded.value && !securityLoading.value) {
    void loadSecurityConfig()
  } else if (next === 'notification' && !notificationLoaded.value && !notificationLoading.value) {
    void loadNotificationConfig()
  } else if (next === 'email' && !mailLoaded.value && !mailLoading.value) {
    void loadMailConfig()
  }
  void router.replace({path: '/settings', query: {tab: next}})
}

/** 用已保存快照覆盖当前分组草稿，撤销未保存修改。 */
function revertCurrentGroup() {
  if (activeTab.value === 'general') {
    Object.assign(draft.general, saved.general)
  } else if (activeTab.value === 'security') {
    Object.assign(draft.security, saved.security)
  } else if (activeTab.value === 'notification') {
    Object.assign(draft.notification, saved.notification)
  } else if (activeTab.value === 'email') {
    Object.assign(draft.email, saved.email)
    smtpPassword.value = ''
  } else if (activeTab.value === 'course') {
    Object.assign(draft.course, saved.course)
  }
}

/** 校验并保存当前分组；邮箱集成调用后端接口写入数据库，其余模板分组保存至浏览器本地。 */
async function saveCurrentGroup() {
  if (!hasDraftGroup.value) {
    return
  }
  if (activeTab.value === 'email') {
    if (mailSaving.value) {
      return
    }
    const host = draft.email.smtpHost.trim()
    const senderEmail = draft.email.senderEmail.trim()
    draft.email.smtpHost = host
    draft.email.senderEmail = senderEmail
    draft.email.senderName = draft.email.senderName.trim()
    draft.email.username = draft.email.username.trim()
    if (draft.email.enabled) {
      if (!host) {
        notify.error('启用邮箱通知时，请填写 SMTP 服务器地址')
        return
      }
      if (!senderEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
        notify.error('请填写有效的发件人邮箱地址')
        return
      }
    }
    const normalized = normalizeSystemSettings(draft)
    const trimmedPassword = smtpPassword.value.trim()
    mailSaving.value = true
    try {
      const savedData = await saveMailConfig({
        enabled: normalized.email.enabled,
        smtpHost: normalized.email.smtpHost,
        smtpPort: normalized.email.smtpPort,
        security: normalized.email.security,
        senderName: normalized.email.senderName,
        senderEmail: normalized.email.senderEmail,
        username: normalized.email.username,
        authPassword: trimmedPassword ? trimmedPassword : null,
        notifyPendingReview: normalized.email.notifyPendingReview,
        notifyAnnouncement: normalized.email.notifyAnnouncement,
        notifySecurityAlert: normalized.email.notifySecurityAlert,
      })
      applyMailConfig(savedData)
      notify.success('邮箱集成配置已保存')
    } catch (error) {
      notify.error(systemConfigErrorMessage(error, '保存邮箱配置失败，请稍后重试'))
    } finally {
      mailSaving.value = false
    }
    return
  }
  if (activeTab.value === 'general') {
    if (basicSaving.value) {
      return
    }
    const name = draft.general.platformName.trim()
    if (!name) {
      notify.error('平台名称不能为空')
      return
    }
    const email = draft.general.supportEmail.trim()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      notify.error('客服邮箱格式不正确')
      return
    }
    basicSaving.value = true
    try {
      const savedData = await saveBasicConfig({
        platformName: name,
        platformSubtitle: draft.general.platformSubtitle.trim(),
        supportEmail: email,
        footerText: draft.general.footerText.trim(),
        icpNumber: draft.general.icpNumber.trim(),
      })
      applyBasicConfig(savedData)
      notify.success('基础信息已保存')
    } catch (error) {
      notify.error(systemConfigErrorMessage(error, '保存基础信息失败，请稍后重试'))
    } finally {
      basicSaving.value = false
    }
    return
  } else if (activeTab.value === 'security') {
    if (securitySaving.value) {
      return
    }
    const normalized = normalizeSystemSettings(draft)
    if (normalized.security.requireStrongPassword) {
      const hasAnyRule = normalized.security.requireUppercase
          || normalized.security.requireLowercase
          || normalized.security.requireDigit
          || normalized.security.requireSpecialChar
      if (!hasAnyRule) {
        notify.error('开启强密码时，至少需要勾选一项字符类型要求')
        return
      }
    }
    securitySaving.value = true
    try {
      const savedData = await saveSecurityConfig({
        idleTimeoutMinutes: normalized.security.idleTimeoutMinutes,
        maxLoginAttempts: normalized.security.maxLoginAttempts,
        allowRememberPassword: normalized.security.allowRememberPassword,
        requireStrongPassword: normalized.security.requireStrongPassword,
        passwordMinLength: normalized.security.passwordMinLength,
        requireUppercase: normalized.security.requireUppercase,
        requireLowercase: normalized.security.requireLowercase,
        requireDigit: normalized.security.requireDigit,
        requireSpecialChar: normalized.security.requireSpecialChar,
      })
      applySecurityConfig(savedData)
      notify.success('安全与会话配置已保存')
    } catch (error) {
      notify.error(systemConfigErrorMessage(error, '保存安全与会话配置失败，请稍后重试'))
    } finally {
      securitySaving.value = false
    }
    return
  } else if (activeTab.value === 'notification') {
    if (notificationSaving.value) {
      return
    }
    const normalized = normalizeSystemSettings(draft)
    notificationSaving.value = true
    try {
      const savedData = await saveNotificationConfig({
        pollIntervalSeconds: normalized.notification.pollIntervalSeconds,
        enableSound: normalized.notification.enableSound,
        pendingReviewAlert: normalized.notification.pendingReviewAlert,
        announcementPopup: normalized.notification.announcementPopup,
      })
      applyNotificationConfig(savedData)
      notify.success('通知与提醒配置已保存')
    } catch (error) {
      notify.error(systemConfigErrorMessage(error, '保存通知与提醒配置失败，请稍后重试'))
    } finally {
      notificationSaving.value = false
    }
    return
  } else if (activeTab.value === 'course') {
    const normalized = normalizeSystemSettings(draft)
    Object.assign(draft.course, normalized.course)
    Object.assign(saved.course, normalized.course)
  }

  const ok = saveSystemSettings({
    ...saved,
    email: cloneDefaultSettings().email,
  })
  if (ok) {
    notify.success(`「${activeMeta.value.label}」已保存（本地模板）`)
  } else {
    notify.error('浏览器本地存储不可用，配置未能保存')
  }
}

/** 将当前分组草稿恢复为默认模板值（需点击保存后覆盖本地记录）。 */
async function resetCurrentGroup() {
  if (!hasDraftGroup.value) {
    return
  }
  const confirmed = await confirmAction({
    title: '恢复默认配置',
    message: `确定将「${activeMeta.value.label}」恢复为默认模板值吗？`,
    hint: '恢复后需点击「保存配置」才会写入本地存储。',
    confirmText: '恢复默认',
    tone: 'warning',
  })
  if (!confirmed) {
    return
  }
  const defaults = cloneDefaultSettings()
  if (activeTab.value === 'general') {
    Object.assign(draft.general, defaults.general)
  } else if (activeTab.value === 'security') {
    Object.assign(draft.security, defaults.security)
  } else if (activeTab.value === 'notification') {
    Object.assign(draft.notification, defaults.notification)
  } else if (activeTab.value === 'email') {
    Object.assign(draft.email, defaults.email)
    smtpPassword.value = ''
  } else if (activeTab.value === 'course') {
    Object.assign(draft.course, defaults.course)
  }
  notify.success('已恢复默认模板值，点击保存后生效')
}

/** 调用后端发送测试邮件，使用当前表单值（授权码留空时由后端复用数据库已保存授权码）。 */
async function sendTestEmail() {
  if (mailTesting.value) {
    return
  }
  const recipient = testRecipient.value.trim()
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    notify.error('请输入有效的测试收件邮箱')
    return
  }
  const normalized = normalizeSystemSettings(draft)
  const trimmedPassword = smtpPassword.value.trim()
  mailTesting.value = true
  try {
    await sendTestMail({
      recipient,
      smtpHost: normalized.email.smtpHost.trim() || undefined,
      smtpPort: normalized.email.smtpPort,
      security: normalized.email.security,
      senderName: normalized.email.senderName.trim() || undefined,
      senderEmail: normalized.email.senderEmail.trim() || undefined,
      username: normalized.email.username.trim() || undefined,
      authPassword: trimmedPassword ? trimmedPassword : null,
    })
    notify.success(`测试邮件已发送至 ${recipient}，请查收`)
  } catch (error) {
    notify.error(systemConfigErrorMessage(error, '测试邮件发送失败，请检查 SMTP 配置'))
  } finally {
    mailTesting.value = false
  }
}
</script>

<template>
  <section class="settings-page">
    <div class="overview">
      <div>
        <h1>系统设置</h1>
        <p>按功能模块管理平台配置；审核设置与邮箱集成直连后端数据库，界面动效即时生效，其余分组为前端本地模板。</p>
      </div>
    </div>

    <div class="settings-layout">
      <aside class="pane settings-nav" aria-label="设置分组">
        <div v-for="section in SETTING_SECTIONS" :key="section.title" class="nav-group">
          <div class="nav-group-title">{{ section.title }}</div>
          <button
              v-for="group in section.items"
              :key="group.id"
              type="button"
              class="nav-item"
              :class="{ active: activeTab === group.id }"
              :aria-current="activeTab === group.id ? 'page' : undefined"
              @click="selectTab(group.id)"
          >
            <span class="nav-icon">
              <component :is="group.icon" :size="17"/>
            </span>
            <span class="nav-text">
              <strong>{{ group.label }}</strong>
              <small>{{ navSourceText(group.source) }}</small>
            </span>
            <i v-if="isGroupDirty(group.id)" class="dirty-dot" title="有未保存修改" aria-label="有未保存修改"/>
          </button>
        </div>
      </aside>

      <div class="pane settings-panel">
        <header class="panel-head">
          <div>
            <h2>{{ activeMeta.label }}</h2>
            <p>{{ activeMeta.description }}</p>
          </div>
          <span v-if="activeMeta.source === 'template'" class="source-badge template">{{ activeMeta.sourceLabel }}</span>
        </header>

        <div v-if="activeMeta.source === 'template'" class="template-notice" role="note">
          <Info :size="16"/>
          <span>当前为前端配置基础模板，保存后仅写入当前浏览器本地存储，尚未与后端参数表同步。</span>
        </div>
        <div v-else-if="activeTab === 'general' && basicLoadError" class="mail-error-bar" role="alert">
          <AlertCircle :size="16"/>
          <span>{{ basicLoadError }}</span>
          <button type="button" class="btn-secondary" :disabled="basicLoading" @click="loadBasicConfig">
            <RefreshCw :size="14"/>
            重试
          </button>
        </div>
        <div v-else-if="activeTab === 'security' && securityLoadError" class="mail-error-bar" role="alert">
          <AlertCircle :size="16"/>
          <span>{{ securityLoadError }}</span>
          <button type="button" class="btn-secondary" :disabled="securityLoading" @click="loadSecurityConfig">
            <RefreshCw :size="14"/>
            重试
          </button>
        </div>
        <div v-else-if="activeTab === 'security' && securityLoaded" class="mail-status-bar">
          <span v-if="securityUpdatedTime">最近更新：{{ formatDateTime(securityUpdatedTime) }}</span>
          <button type="button" class="btn-ghost" :disabled="securityLoading" @click="loadSecurityConfig">
            <RefreshCw :size="14"/>
            刷新
          </button>
        </div>
        <div v-else-if="activeTab === 'notification' && notificationLoadError" class="mail-error-bar" role="alert">
          <AlertCircle :size="16"/>
          <span>{{ notificationLoadError }}</span>
          <button type="button" class="btn-secondary" :disabled="notificationLoading" @click="loadNotificationConfig">
            <RefreshCw :size="14"/>
            重试
          </button>
        </div>
        <div v-else-if="activeTab === 'notification' && notificationLoaded" class="mail-status-bar">
          <span v-if="notificationUpdatedTime">最近更新：{{ formatDateTime(notificationUpdatedTime) }}</span>
          <button type="button" class="btn-ghost" :disabled="notificationLoading" @click="loadNotificationConfig">
            <RefreshCw :size="14"/>
            刷新
          </button>
        </div>
        <div v-else-if="activeTab === 'general' && basicLoaded" class="mail-status-bar">
          <span v-if="basicUpdatedTime">最近更新：{{ formatDateTime(basicUpdatedTime) }}</span>
          <button type="button" class="btn-ghost" :disabled="basicLoading" @click="loadBasicConfig">
            <RefreshCw :size="14"/>
            刷新
          </button>
        </div>
        <div v-else-if="activeTab === 'email' && mailLoadError" class="mail-error-bar" role="alert">
          <AlertCircle :size="16"/>
          <span>{{ mailLoadError }}</span>
          <button type="button" class="btn-secondary" :disabled="mailLoading" @click="loadMailConfig">
            <RefreshCw :size="14"/>
            重试
          </button>
        </div>
        <div v-else-if="activeTab === 'email' && mailLoaded" class="mail-status-bar">
          <span>授权码：<strong>{{ mailHasPassword ? '已配置' : '未配置' }}</strong></span>
          <span v-if="mailUpdatedTime">最近更新：{{ formatDateTime(mailUpdatedTime) }}</span>
          <button type="button" class="btn-ghost" :disabled="mailLoading" @click="loadMailConfig">
            <RefreshCw :size="14"/>
            刷新
          </button>
        </div>

        <!-- 基础信息 -->
        <form v-if="activeTab === 'general'" class="settings-form" @submit.prevent="saveCurrentGroup">
          <div class="form-grid">
            <div class="field">
              <label for="setting-platform-name">平台名称</label>
              <input id="setting-platform-name" v-model="draft.general.platformName" maxlength="40"
                     placeholder="例如：火花教育 SparkEducation"/>
            </div>
            <div class="field">
              <label for="setting-support-email">客服邮箱</label>
              <input id="setting-support-email" v-model="draft.general.supportEmail" type="email" maxlength="80"
                     placeholder="support@example.com"/>
            </div>
            <div class="field full">
              <label for="setting-platform-subtitle">平台副标题</label>
              <input id="setting-platform-subtitle" v-model="draft.general.platformSubtitle" maxlength="80"
                     placeholder="简短描述平台定位"/>
            </div>
            <div class="field">
              <label for="setting-footer-text">页脚版权文案</label>
              <input id="setting-footer-text" v-model="draft.general.footerText" maxlength="80"
                     placeholder="火花教育 · SparkEducation"/>
            </div>
            <div class="field">
              <label for="setting-icp-number">ICP 备案号</label>
              <input id="setting-icp-number" v-model="draft.general.icpNumber" maxlength="40"
                     placeholder="选填，如：京ICP备xxxxxxxx号"/>
            </div>
          </div>
        </form>

        <!-- 界面与动效（复用并实时生效） -->
        <div v-else-if="activeTab === 'appearance'" class="appearance-panel">
          <div class="template-notice" role="note">
            <Info :size="16"/>
            <span>以下设置仅保存在当前浏览器缓存中，切换后即时生效；更换浏览器或清理缓存后会恢复默认值。</span>
          </div>
          <div class="setting-rows">
          <div class="setting-row">
            <div>
              <h3>数据展示动画</h3>
              <p>切换页面时播放卡片、数字和图表动画。此设置独立于系统动画偏好。</p>
            </div>
            <button type="button" role="switch" class="switch" :aria-checked="dataMotion"
                    aria-label="数据展示动画" @click="dataMotion = !dataMotion">
              <span/>
            </button>
          </div>
          <div class="setting-row">
            <div>
              <h3>登录页动画</h3>
              <p>打开、刷新登录页或退出登录时，背景逐渐清晰，登录框从底部向上滑入。默认开启，独立于系统动效设置。</p>
            </div>
            <button type="button" role="switch" class="switch" :aria-checked="loginMotion"
                    aria-label="登录页动画" @click="loginMotion = !loginMotion">
              <span/>
            </button>
          </div>
          <div class="setting-row">
            <div>
              <h3>展开左侧导航</h3>
              <p>在桌面端显示菜单文字标签，设置自动保存在当前浏览器。</p>
            </div>
            <button type="button" role="switch" class="switch" :aria-checked="expanded"
                    aria-label="展开左侧导航" @click="expanded = !expanded">
              <span/>
            </button>
          </div>
          </div>
        </div>

        <!-- 安全与会话 -->
        <form v-else-if="activeTab === 'security'" class="settings-form" @submit.prevent="saveCurrentGroup">
          <div class="form-grid">
            <div class="field">
              <label for="setting-idle-timeout">闲置超时提示时长（分钟）</label>
              <input id="setting-idle-timeout" v-model.number="draft.security.idleTimeoutMinutes"
                     type="number" min="5" max="240"/>
              <small>范围 5～240 分钟，预留与后端会话配置对接。</small>
            </div>
            <div class="field">
              <label for="setting-max-attempts">登录失败锁定阈值（次）</label>
              <input id="setting-max-attempts" v-model.number="draft.security.maxLoginAttempts"
                     type="number" min="3" max="20"/>
              <small>范围 3～20 次，实际限流以网关与认证服务配置为准。</small>
            </div>
          </div>
          <div class="setting-rows compact">
            <div class="setting-row">
              <div>
                <h3>允许登录页记住密码</h3>
                <p>关闭后登录页不再提供“记住密码”勾选框，仅允许手动输入凭证。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.security.allowRememberPassword"
                      aria-label="允许登录页记住密码"
                      @click="draft.security.allowRememberPassword = !draft.security.allowRememberPassword">
                <span/>
              </button>
            </div>
            <div class="setting-row">
              <div>
                <h3>强制使用强密码</h3>
                <p>修改密码或创建管理员时校验自定义的长度与字符组合复杂度。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.security.requireStrongPassword"
                      aria-label="强制使用强密码"
                      @click="draft.security.requireStrongPassword = !draft.security.requireStrongPassword">
                <span/>
              </button>
            </div>
          </div>

          <div v-if="draft.security.requireStrongPassword" class="strength-card">
            <div class="strength-head">
              <h3>自定义密码强度规则</h3>
              <p>{{ passwordRuleSummary }}</p>
            </div>
            <div class="form-grid">
              <div class="field">
                <label for="setting-password-min-len">最小长度（位）</label>
                <input id="setting-password-min-len" v-model.number="draft.security.passwordMinLength"
                       type="number" min="6" max="32"/>
                <small>允许范围 6～32 位。</small>
              </div>
            </div>
            <div class="rule-checks">
              <label class="rule-check">
                <input v-model="draft.security.requireUppercase" type="checkbox"/>
                <span>必须包含大写字母（A-Z）</span>
              </label>
              <label class="rule-check">
                <input v-model="draft.security.requireLowercase" type="checkbox"/>
                <span>必须包含小写字母（a-z）</span>
              </label>
              <label class="rule-check">
                <input v-model="draft.security.requireDigit" type="checkbox"/>
                <span>必须包含数字（0-9）</span>
              </label>
              <label class="rule-check">
                <input v-model="draft.security.requireSpecialChar" type="checkbox"/>
                <span>必须包含特殊字符（如 @#$% 等）</span>
              </label>
            </div>
          </div>
        </form>

        <!-- 通知与提醒 -->
        <form v-else-if="activeTab === 'notification'" class="settings-form" @submit.prevent="saveCurrentGroup">
          <div class="form-grid">
            <div class="field">
              <label for="setting-poll-interval">通知兜底刷新间隔（秒）</label>
              <input id="setting-poll-interval" v-model.number="draft.notification.pollIntervalSeconds"
                     type="number" min="15" max="600"/>
              <small>WebSocket 异常断开时的定时拉取周期，范围 15～600 秒。</small>
            </div>
          </div>
          <div class="setting-rows compact">
            <div class="setting-row">
              <div>
                <h3>站内通知提示音</h3>
                <p>收到新消息或待审批通知时播放简短提示音。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.notification.enableSound"
                      aria-label="站内通知提示音"
                      @click="draft.notification.enableSound = !draft.notification.enableSound">
                <span/>
              </button>
            </div>
            <div class="setting-row">
              <div>
                <h3>新课程待审提醒</h3>
                <p>有新提交课程进入待审批队列时，在顶部通知中心高亮提示。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.notification.pendingReviewAlert"
                      aria-label="新课程待审提醒"
                      @click="draft.notification.pendingReviewAlert = !draft.notification.pendingReviewAlert">
                <span/>
              </button>
            </div>
            <div class="setting-row">
              <div>
                <h3>系统公告弹窗提示</h3>
                <p>管理员收到群发系统公告时弹出轻量提醒卡片。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.notification.announcementPopup"
                      aria-label="系统公告弹窗提示"
                      @click="draft.notification.announcementPopup = !draft.notification.announcementPopup">
                <span/>
              </button>
            </div>
          </div>
        </form>

        <!-- 邮箱集成 -->
        <form v-else-if="activeTab === 'email'" class="settings-form" @submit.prevent="saveCurrentGroup">
          <div class="setting-rows">
            <div class="setting-row">
              <div>
                <h3>启用邮箱通知</h3>
                <p>开启后，后续可将审核、公告与安全等通知同步推送到用户或管理员邮箱。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.email.enabled"
                      aria-label="启用邮箱通知"
                      @click="draft.email.enabled = !draft.email.enabled">
                <span/>
              </button>
            </div>
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="setting-smtp-host">SMTP 服务器地址</label>
              <input id="setting-smtp-host" v-model="draft.email.smtpHost" maxlength="120"
                     placeholder="例如：smtp.qq.com 或 smtp.exmail.qq.com"/>
            </div>
            <div class="field">
              <label for="setting-smtp-port">SMTP 端口</label>
              <input id="setting-smtp-port" v-model.number="draft.email.smtpPort"
                     type="number" min="1" max="65535" placeholder="465"/>
              <small>SSL 常用 465，STARTTLS 常用 587。</small>
            </div>
            <div class="field">
              <label>加密方式</label>
              <GlassSelect v-model="draft.email.security" :options="SMTP_SECURITY_OPTIONS" label="加密方式" class="field-select"/>
            </div>
            <div class="field">
              <label for="setting-sender-name">发件人名称</label>
              <input id="setting-sender-name" v-model="draft.email.senderName" maxlength="40"
                     placeholder="例如：火花教育通知"/>
            </div>
            <div class="field">
              <label for="setting-sender-email">发件人邮箱</label>
              <input id="setting-sender-email" v-model="draft.email.senderEmail" type="email" maxlength="100"
                     placeholder="notice@example.com"/>
            </div>
            <div class="field">
              <label for="setting-smtp-username">SMTP 登录账号</label>
              <input id="setting-smtp-username" v-model="draft.email.username" maxlength="100"
                     autocomplete="off" placeholder="通常与发件人邮箱一致"/>
            </div>
            <div class="field full">
              <label for="setting-smtp-password">SMTP 授权码 / 密码</label>
              <input id="setting-smtp-password" v-model="smtpPassword" type="password"
                     autocomplete="new-password"
                     :placeholder="mailHasPassword ? '已配置授权码；留空保持不变，输入新值将覆盖' : '请输入 SMTP 授权码或密码'"/>
              <small>保存后不回显明文，留空则保持原有授权码不变。</small>
            </div>
          </div>

          <div class="setting-rows compact">
            <div class="setting-row">
              <div>
                <h3>新课程待审邮件提醒</h3>
                <p>有新课程进入待审批队列时，向具备审核权限的管理员发送邮件通知。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.email.notifyPendingReview"
                      aria-label="新课程待审邮件提醒"
                      @click="draft.email.notifyPendingReview = !draft.email.notifyPendingReview">
                <span/>
              </button>
            </div>
            <div class="setting-row">
              <div>
                <h3>系统公告同步邮件</h3>
                <p>发布系统公告时，同时向目标用户群发送邮件摘要。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.email.notifyAnnouncement"
                      aria-label="系统公告同步邮件"
                      @click="draft.email.notifyAnnouncement = !draft.email.notifyAnnouncement">
                <span/>
              </button>
            </div>
            <div class="setting-row">
              <div>
                <h3>安全异常邮件告警</h3>
                <p>出现异地异常登录或多次密码错误锁定时，发送邮件告警。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.email.notifySecurityAlert"
                      aria-label="安全异常邮件告警"
                      @click="draft.email.notifySecurityAlert = !draft.email.notifySecurityAlert">
                <span/>
              </button>
            </div>
          </div>

          <div class="test-mail-bar">
            <div class="field">
              <label for="setting-test-recipient">测试发信</label>
              <div class="test-mail-row">
                <input id="setting-test-recipient" v-model="testRecipient" type="email"
                       maxlength="100" placeholder="输入测试收件邮箱，例如：admin@example.com"/>
                <button type="button" class="btn-secondary" :disabled="mailTesting" @click="sendTestEmail">
                  <Send :size="15"/>
                  {{ mailTesting ? '发送中…' : '发送测试邮件' }}
                </button>
              </div>
              <small>将使用当前页面参数发送；若授权码留空，则自动复用数据库中已保存的授权码。</small>
            </div>
          </div>
        </form>

        <!-- 审核设置（直接嵌入现有真实后端配置页） -->
        <ReviewSettings v-else-if="activeTab === 'review'" embedded/>

        <!-- 课程与目录 -->
        <form v-else-if="activeTab === 'course'" class="settings-form" @submit.prevent="saveCurrentGroup">
          <div class="form-grid">
            <div class="field">
              <label>列表默认每页条数</label>
              <GlassSelect v-model="draft.course.defaultPageSize" :options="PAGE_SIZE_OPTIONS" label="列表默认每页条数" class="field-select"/>
            </div>
            <div class="field">
              <label for="setting-autosave">草稿自动保存间隔（秒）</label>
              <input id="setting-autosave" v-model.number="draft.course.autoSaveDraftSeconds"
                     type="number" min="10" max="300"/>
              <small>范围 10～300 秒，后续接入课程编辑器草稿自动保存。</small>
            </div>
          </div>
          <div class="setting-rows compact">
            <div class="setting-row">
              <div>
                <h3>允许游客浏览课程目录</h3>
                <p>预留与用户端门户联动的公开目录访问开关。</p>
              </div>
              <button type="button" role="switch" class="switch"
                      :aria-checked="draft.course.allowGuestCatalog"
                      aria-label="允许游客浏览课程目录"
                      @click="draft.course.allowGuestCatalog = !draft.course.allowGuestCatalog">
                <span/>
              </button>
            </div>
          </div>
        </form>

        <footer v-if="hasDraftGroup" class="panel-foot">
          <span class="dirty-hint" :class="{ active: isCurrentDirty }">
            {{ isCurrentDirty ? '当前分组有未保存的修改' : '当前分组无未保存修改' }}
          </span>
          <div class="foot-actions">
            <button type="button" class="btn-ghost" @click="resetCurrentGroup">
              <RotateCcw :size="15"/>
              恢复默认
            </button>
            <button type="button" class="btn-secondary" :disabled="!isCurrentDirty || mailSaving || basicSaving || securitySaving || notificationSaving" @click="revertCurrentGroup">
              放弃修改
            </button>
            <button type="button" class="btn-primary" :disabled="!isCurrentDirty || mailSaving || basicSaving || securitySaving || notificationSaving" @click="saveCurrentGroup">
              <Save :size="15"/>
              {{ (activeTab === 'email' && mailSaving) || (activeTab === 'general' && basicSaving) || (activeTab === 'security' && securitySaving) || (activeTab === 'notification' && notificationSaving) ? '保存中…' : '保存配置' }}
            </button>
          </div>
        </footer>
      </div>
    </div>
  </section>
</template>

<style scoped>
.settings-page {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
}

.settings-layout {
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  gap: var(--gap);
  align-items: start;
}

.settings-nav {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 14px 12px;
  overflow: hidden;
}

.nav-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-group + .nav-group {
  padding-top: 12px;
  border-top: 1px solid #f0e2d8;
}

.nav-group-title {
  padding: 0 10px 4px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: .04em;
  color: var(--muted);
}

.nav-item {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 11px;
  width: 100%;
  padding: 10px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  text-align: left;
  color: var(--charcoal);
  cursor: pointer;
  transition: background .16s ease, color .16s ease, transform .16s ease;
}

.nav-item:hover {
  background: var(--tile);
}

.nav-item.active {
  background: linear-gradient(120deg, #fff1e6, #ffe6d5);
  color: var(--brand);
}

.nav-icon {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 2px 8px #63351c0f;
  flex: none;
}

.nav-item.active .nav-icon {
  background: var(--brand);
  color: #fff;
}

.nav-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.nav-text strong {
  font-size: 14px;
  font-weight: 600;
  white-space: nowrap;
}

.nav-text small {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}

.dirty-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--amber);
  margin-left: auto;
  flex: none;
}

.settings-panel {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: clamp(18px, 1.8vw, 28px);
}

.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid #f0e2d8;
}

.panel-head h2 {
  margin: 0;
  font-size: 19px;
}

.panel-head p {
  margin: 5px 0 0;
  font-size: 13px;
  color: var(--muted);
}

.source-badge {
  flex: none;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}

.source-badge.local-live {
  background: #e6f6f2;
  color: #0e7060;
}

.source-badge.backend {
  background: #e8f1ff;
  color: #2156b5;
}

.source-badge.template {
  background: #fff2e8;
  color: #9e5225;
}

.mail-error-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 12px;
  background: #fff1ef;
  border: 1px solid #f2c9c3;
  color: #a12d1e;
  font-size: 12.5px;
}

.mail-error-bar span {
  flex: 1;
}

.mail-status-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  padding: 8px 12px;
  border-radius: 12px;
  background: #f5f8ff;
  border: 1px solid #dce7ff;
  color: #3a5178;
  font-size: 12.5px;
}

.mail-status-bar button {
  margin-left: auto;
}

.appearance-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.template-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 12px;
  background: #fff7f0;
  border: 1px solid #f6dcc7;
  color: #8b4c26;
  font-size: 12.5px;
}

.template-notice svg {
  flex: none;
}

.settings-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field.full {
  grid-column: 1 / -1;
}

.field label {
  font-size: 13px;
  font-weight: 500;
  color: var(--charcoal);
}

.field :deep(.field-select) {
  width: 100%;
}

.field input {
  width: 100%;
  padding: 10px 12px;
  border-radius: 11px;
  border: 1px solid #e7d7cb;
  background: #fffdfc;
  color: var(--charcoal);
  font-size: 13.5px;
  outline: none;
  transition: border-color .15s ease, box-shadow .15s ease;
}

.field input:focus {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px #d95a2b1a;
}

.field small {
  font-size: 12px;
  color: var(--muted);
}

.setting-rows {
  display: flex;
  flex-direction: column;
}

.setting-rows.compact {
  border-top: 1px solid #f0e2d8;
  padding-top: 6px;
}

.setting-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18px;
  padding: 16px 0;
  border-bottom: 1px solid #f2e6dd;
}

.setting-row:last-child {
  border-bottom: 0;
}

.setting-row h3 {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
}

.setting-row p {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--muted);
}

.danger-row h3 {
  color: #b73726;
}

.strength-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px;
  border-radius: 14px;
  background: var(--tile);
  border: 1px solid #efe1d6;
}

.strength-head h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.strength-head p {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}

.rule-checks {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 16px;
}

.rule-check {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--charcoal);
  cursor: pointer;
}

.rule-check input[type='checkbox'] {
  width: 16px;
  height: 16px;
  accent-color: var(--accent);
  cursor: pointer;
}

@media (max-width: 640px) {
  .rule-checks {
    grid-template-columns: minmax(0, 1fr);
  }
}

.test-mail-bar {
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--tile);
}

.test-mail-row {
  display: flex;
  gap: 10px;
  align-items: center;
}

.test-mail-row input {
  flex: 1;
  min-width: 0;
}

@media (max-width: 640px) {
  .test-mail-row {
    flex-direction: column;
    align-items: stretch;
  }
}

.callout-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 14px 16px;
  border-radius: 14px;
  background: linear-gradient(120deg, #fff5ec, #ffece0);
  border: 1px solid #f5dac6;
}

.callout-card h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.callout-card p {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}

.action-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 13px;
  border-radius: 11px;
  background: var(--brand);
  color: #fff;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  flex: none;
}

.action-link:hover {
  filter: brightness(1.06);
}

.switch {
  position: relative;
  display: block;
  box-sizing: border-box;
  width: 44px;
  height: 24px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: #dfd1c6;
  flex: none;
  cursor: pointer;
  transition: background .18s ease;
}

.switch span {
  position: absolute;
  top: 3px;
  left: 3px;
  display: block;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 4px #0002;
  transition: transform .18s ease;
}

.switch[aria-checked='true'] {
  background: var(--accent);
}

.switch[aria-checked='true'] span {
  transform: translateX(20px);
}

.panel-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 14px;
  border-top: 1px solid #f0e2d8;
}

.dirty-hint {
  font-size: 12.5px;
  color: var(--muted);
}

.dirty-hint.active {
  color: #a95119;
  font-weight: 500;
}

.foot-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-primary,
.btn-secondary,
.btn-ghost,
.btn-danger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 11px;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  transition: opacity .15s ease, filter .15s ease, background .15s ease;
}

.btn-primary {
  background: var(--action);
  color: #fff;
}

.btn-secondary {
  background: #fff;
  border: 1px solid #e6d6ca;
  color: var(--charcoal);
}

.btn-ghost {
  background: transparent;
  color: var(--muted);
}

.btn-ghost:hover {
  background: var(--tile);
  color: var(--charcoal);
}

.btn-danger {
  background: #fff1ef;
  border: 1px solid #f2c9c3;
  color: #b73726;
}

.btn-primary:disabled,
.btn-secondary:disabled {
  opacity: .5;
  cursor: not-allowed;
}

@media (max-width: 900px) {
  .settings-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .settings-nav {
    flex-direction: row;
    gap: 6px;
    overflow-x: auto;
    padding: 8px;
  }

  .nav-group {
    flex-direction: row;
    align-items: center;
    gap: 6px;
    flex: none;
  }

  .nav-group + .nav-group {
    padding-top: 0;
    padding-left: 8px;
    border-top: 0;
    border-left: 1px solid #f0e2d8;
  }

  .nav-group-title {
    display: none;
  }

  .nav-item {
    width: auto;
    flex: none;
    padding: 8px 12px;
  }

  .nav-text small {
    display: none;
  }
}

@media (max-width: 640px) {
  .form-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .panel-head,
  .callout-card,
  .setting-row {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
