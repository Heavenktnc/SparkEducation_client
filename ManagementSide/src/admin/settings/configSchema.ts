import {
  Bell,
  BookOpen,
  Globe,
  Mail,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-vue-next'
import type {Component} from 'vue'

/** 系统设置分组标识，对应 URL 查询参数 `?tab=` 的取值。 */
export type SettingTabId =
    | 'general'
    | 'appearance'
    | 'security'
    | 'notification'
    | 'email'
    | 'review'
    | 'course'

/** 配置分组元数据，用于渲染左侧导航栏和右侧页头说明。 */
export interface SettingGroupMeta {
  id: SettingTabId
  label: string
  description: string
  icon: Component
  /** 左侧导航栏中的分类名称。 */
  category: string
  /** 配置来源：backend 已接入后端接口，local-live 为浏览器即时生效，template 仅保存在前端本地。 */
  source: 'local-live' | 'backend' | 'template'
  sourceLabel: string
}

/** 左侧设置导航的分类结构，便于按功能域分组排布。 */
export interface SettingCategorySection {
  title: string
  items: SettingGroupMeta[]
}

/** 平台基础信息配置（前端模板字段）。 */
export interface GeneralSettings {
  platformName: string
  platformSubtitle: string
  supportEmail: string
  footerText: string
  icpNumber: string
}

/** 安全与会话策略配置（含自定义强密码规则）。 */
export interface SecuritySettings {
  idleTimeoutMinutes: number
  maxLoginAttempts: number
  allowRememberPassword: boolean
  requireStrongPassword: boolean
  passwordMinLength: number
  requireUppercase: boolean
  requireLowercase: boolean
  requireDigit: boolean
  requireSpecialChar: boolean
}

/** 通知与提醒策略配置（前端模板字段）。 */
export interface NotificationSettings {
  enableSound: boolean
  pendingReviewAlert: boolean
  announcementPopup: boolean
  pollIntervalSeconds: number
}

/** SMTP 连接加密方式。 */
export type SmtpSecurity = 'ssl' | 'starttls' | 'none'

/**
 * 邮箱集成配置（前端模板字段，不包含 SMTP 授权码/密码，避免明文写入浏览器本地存储）。
 */
export interface EmailSettings {
  enabled: boolean
  smtpHost: string
  smtpPort: number
  security: SmtpSecurity
  senderName: string
  senderEmail: string
  username: string
  notifyPendingReview: boolean
  notifyAnnouncement: boolean
  notifySecurityAlert: boolean
}

/** 课程展示与编辑偏好配置（前端模板字段）。 */
export interface CourseFeatureSettings {
  defaultPageSize: number
  allowGuestCatalog: boolean
  autoSaveDraftSeconds: number
}

/** 保存在前端本地的系统设置模板集合，后续对接后端配置接口时可按字段迁移。 */
export interface SystemSettingsDraft {
  general: GeneralSettings
  security: SecuritySettings
  notification: NotificationSettings
  email: EmailSettings
  course: CourseFeatureSettings
}

const STORAGE_KEY = 'spark.admin.systemSettingsTemplate'

/** 系统设置分组列表，新增功能配置模块时在此追加并补充对应面板即可。 */
export const SETTING_GROUPS: SettingGroupMeta[] = [
  {
    id: 'general',
    label: '基础信息',
    description: '管理平台对外名称、副标题、客服联系方式与页脚版权展示文案。',
    icon: Globe,
    category: '常规设置',
    source: 'backend',
    sourceLabel: '已生效',
  },
  {
    id: 'appearance',
    label: '界面与动效',
    description: '控制管理台切换动效、登录页过渡动画及桌面端侧边导航展开状态。',
    icon: Palette,
    category: '常规设置',
    source: 'local-live',
    sourceLabel: '本地即时生效',
  },
  {
    id: 'security',
    label: '安全与会话',
    description: '配置管理端会话超时、登录保护及自定义强密码复杂度规则。',
    icon: ShieldCheck,
    category: '业务与策略',
    source: 'backend',
    sourceLabel: '已生效',
  },
  {
    id: 'notification',
    label: '通知与提醒',
    description: '配置站内通知提醒方式、待审课程提示和轮询兜底频率。',
    icon: Bell,
    category: '业务与策略',
    source: 'backend',
    sourceLabel: '已生效',
  },
  {
    id: 'email',
    label: '邮箱集成',
    description: '配置 SMTP 发信服务与邮件通知触发场景。',
    icon: Mail,
    category: '业务与策略',
    source: 'backend',
    sourceLabel: '已生效',
  },
  {
    id: 'review',
    label: '审核设置',
    description: '配置可审核管理员、回避规则、审核时限与双审条件；修改后对之后新提交的课程生效。',
    icon: SlidersHorizontal,
    category: '业务与策略',
    source: 'backend',
    sourceLabel: '已接入后端 · 实时配置',
  },
  {
    id: 'course',
    label: '课程与目录',
    description: '维护课程列表与编辑器的前端基础参数。',
    icon: BookOpen,
    category: '业务与策略',
    source: 'template',
    sourceLabel: '模板占位 · 本地保存',
  },
]

/** 按分类顺序聚合后的左侧导航分组列表。 */
export const SETTING_SECTIONS: SettingCategorySection[] = (() => {
  const sections: SettingCategorySection[] = []
  const map = new Map<string, SettingCategorySection>()
  for (const item of SETTING_GROUPS) {
    let section = map.get(item.category)
    if (!section) {
      section = {title: item.category, items: []}
      map.set(item.category, section)
      sections.push(section)
    }
    section.items.push(item)
  }
  return sections
})()

/** 默认系统设置模板值，用于首次加载、单分组重置和字段缺失回退。 */
export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsDraft = {
  general: {
    platformName: '火花教育 SparkEducation',
    platformSubtitle: '在线课程运营与教学管理后台',
    supportEmail: 'support@sparkeducation.example',
    footerText: '火花教育 · SparkEducation',
    icpNumber: '',
  },
  security: {
    idleTimeoutMinutes: 30,
    maxLoginAttempts: 5,
    allowRememberPassword: true,
    requireStrongPassword: true,
    passwordMinLength: 8,
    requireUppercase: true,
    requireLowercase: true,
    requireDigit: true,
    requireSpecialChar: true,
  },
  notification: {
    enableSound: false,
    pendingReviewAlert: true,
    announcementPopup: true,
    pollIntervalSeconds: 60,
  },
  email: {
    enabled: false,
    smtpHost: '',
    smtpPort: 465,
    security: 'ssl',
    senderName: '火花教育',
    senderEmail: '',
    username: '',
    notifyPendingReview: true,
    notifyAnnouncement: false,
    notifySecurityAlert: true,
  },
  course: {
    defaultPageSize: 10,
    allowGuestCatalog: true,
    autoSaveDraftSeconds: 30,
  },
}

/** 校验并规范化路由中的分组标识，非法取值统一回退到 `general`。 */
export function resolveSettingTab(raw: unknown): SettingTabId {
  if (typeof raw !== 'string') {
    return 'general'
  }
  const matched = SETTING_GROUPS.find(item => item.id === raw)
  if (matched) {
    return matched.id
  }
  return 'general'
}

/** 深拷贝一份默认配置，防止响应式表单修改污染常量对象。 */
export function cloneDefaultSettings(): SystemSettingsDraft {
  return {
    general: {...DEFAULT_SYSTEM_SETTINGS.general},
    security: {...DEFAULT_SYSTEM_SETTINGS.security},
    notification: {...DEFAULT_SYSTEM_SETTINGS.notification},
    email: {...DEFAULT_SYSTEM_SETTINGS.email},
    course: {...DEFAULT_SYSTEM_SETTINGS.course},
  }
}

/** 安全解析数字字段，超出允许范围或非有限数值时回退到默认值。 */
function pickNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback
  }
  return Math.min(max, Math.max(min, Math.round(value)))
}

/** 安全解析字符串字段，仅接受 string 类型。 */
function pickString(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback
  }
  return value
}

/** 安全解析布尔字段，仅接受 boolean 类型。 */
function pickBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value !== 'boolean') {
    return fallback
  }
  return value
}

/** 把外部 JSON（本地缓存或导入文件）合并并校验为合法的 `SystemSettingsDraft`。 */
export function normalizeSystemSettings(raw: unknown): SystemSettingsDraft {
  const base = cloneDefaultSettings()
  if (typeof raw !== 'object' || raw === null) {
    return base
  }
  const record = raw as Record<string, unknown>

  if (typeof record.general === 'object' && record.general !== null) {
    const general = record.general as Record<string, unknown>
    base.general = {
      platformName: pickString(general.platformName, base.general.platformName),
      platformSubtitle: pickString(general.platformSubtitle, base.general.platformSubtitle),
      supportEmail: pickString(general.supportEmail, base.general.supportEmail),
      footerText: pickString(general.footerText, base.general.footerText),
      icpNumber: pickString(general.icpNumber, base.general.icpNumber),
    }
  }

  if (typeof record.security === 'object' && record.security !== null) {
    const security = record.security as Record<string, unknown>
    base.security = {
      idleTimeoutMinutes: pickNumber(security.idleTimeoutMinutes, base.security.idleTimeoutMinutes, 5, 240),
      maxLoginAttempts: pickNumber(security.maxLoginAttempts, base.security.maxLoginAttempts, 3, 20),
      allowRememberPassword: pickBoolean(security.allowRememberPassword, base.security.allowRememberPassword),
      requireStrongPassword: pickBoolean(security.requireStrongPassword, base.security.requireStrongPassword),
      passwordMinLength: pickNumber(security.passwordMinLength, base.security.passwordMinLength, 6, 32),
      requireUppercase: pickBoolean(security.requireUppercase, base.security.requireUppercase),
      requireLowercase: pickBoolean(security.requireLowercase, base.security.requireLowercase),
      requireDigit: pickBoolean(security.requireDigit, base.security.requireDigit),
      requireSpecialChar: pickBoolean(security.requireSpecialChar, base.security.requireSpecialChar),
    }
  }

  if (typeof record.notification === 'object' && record.notification !== null) {
    const notification = record.notification as Record<string, unknown>
    base.notification = {
      enableSound: pickBoolean(notification.enableSound, base.notification.enableSound),
      pendingReviewAlert: pickBoolean(notification.pendingReviewAlert, base.notification.pendingReviewAlert),
      announcementPopup: pickBoolean(notification.announcementPopup, base.notification.announcementPopup),
      pollIntervalSeconds: pickNumber(notification.pollIntervalSeconds, base.notification.pollIntervalSeconds, 15, 600),
    }
  }

  if (typeof record.email === 'object' && record.email !== null) {
    const email = record.email as Record<string, unknown>
    const security: SmtpSecurity =
        email.security === 'ssl' || email.security === 'starttls' || email.security === 'none'
            ? email.security
            : base.email.security
    base.email = {
      enabled: pickBoolean(email.enabled, base.email.enabled),
      smtpHost: pickString(email.smtpHost, base.email.smtpHost),
      smtpPort: pickNumber(email.smtpPort, base.email.smtpPort, 1, 65535),
      security,
      senderName: pickString(email.senderName, base.email.senderName),
      senderEmail: pickString(email.senderEmail, base.email.senderEmail),
      username: pickString(email.username, base.email.username),
      notifyPendingReview: pickBoolean(email.notifyPendingReview, base.email.notifyPendingReview),
      notifyAnnouncement: pickBoolean(email.notifyAnnouncement, base.email.notifyAnnouncement),
      notifySecurityAlert: pickBoolean(email.notifySecurityAlert, base.email.notifySecurityAlert),
    }
  }

  if (typeof record.course === 'object' && record.course !== null) {
    const course = record.course as Record<string, unknown>
    base.course = {
      defaultPageSize: pickNumber(course.defaultPageSize, base.course.defaultPageSize, 5, 100),
      allowGuestCatalog: pickBoolean(course.allowGuestCatalog, base.course.allowGuestCatalog),
      autoSaveDraftSeconds: pickNumber(course.autoSaveDraftSeconds, base.course.autoSaveDraftSeconds, 10, 300),
    }
  }

  return base
}

/** 从浏览器 `localStorage` 读取已保存的系统设置模板；读取失败或格式异常时返回默认值。 */
export function loadSystemSettings(): SystemSettingsDraft {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return cloneDefaultSettings()
    }
    return normalizeSystemSettings(JSON.parse(raw))
  } catch {
    return cloneDefaultSettings()
  }
}

/** 将系统设置模板写入 `localStorage`，返回是否写入成功。 */
export function saveSystemSettings(settings: SystemSettingsDraft): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}

/** 清除 `localStorage` 中的系统设置模板缓存。 */
export function clearSystemSettings(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 忽略存储不可用时的清理异常。
  }
}
