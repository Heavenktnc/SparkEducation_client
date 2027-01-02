import {isAxiosError} from 'axios'
import {request} from '@/utils/request'

/** SMTP 连接加密方式，与后端 BI_MAIL_CONFIG.SECURITY 取值一致。 */
export type SmtpSecurity = 'ssl' | 'starttls' | 'none'

/** 后端返回的邮箱集成配置视图对象（不含 SMTP 授权码明文）。 */
export interface MailConfigVo {
  enabled: boolean
  smtpHost: string
  smtpPort: number
  security: SmtpSecurity
  senderName: string
  senderEmail: string
  username: string
  hasPassword: boolean
  notifyPendingReview: boolean
  notifyAnnouncement: boolean
  notifySecurityAlert: boolean
  updatedTime: string | null
  updatedBy: string | null
}

/** 保存邮箱集成配置的请求参数；authPassword 传 null 或留空表示保留数据库原有授权码。 */
export interface SaveMailConfigPayload {
  enabled: boolean
  smtpHost: string
  smtpPort: number
  security: SmtpSecurity
  senderName: string
  senderEmail: string
  username: string
  authPassword: string | null
  notifyPendingReview: boolean
  notifyAnnouncement: boolean
  notifySecurityAlert: boolean
}

/** 发送测试邮件的请求参数；除 recipient 必填外，其余字段为空时由后端回退使用已保存配置。 */
export interface TestMailPayload {
  recipient: string
  smtpHost?: string
  smtpPort?: number
  security?: SmtpSecurity
  senderName?: string
  senderEmail?: string
  username?: string
  authPassword?: string | null
}

/** 后端返回的平台基础信息配置视图对象。 */
export interface BasicConfigVo {
  platformName: string
  platformSubtitle: string
  supportEmail: string
  footerText: string
  icpNumber: string
  updatedTime: string | null
  updatedBy: string | null
}

/** 保存平台基础信息配置的请求参数。 */
export interface SaveBasicConfigPayload {
  platformName: string
  platformSubtitle: string
  supportEmail: string
  footerText: string
  icpNumber: string
}

/** 读取 BI_BASIC_CONFIG 表中的全局平台基础信息配置。 */
export function getBasicConfig(): Promise<BasicConfigVo> {
  return request<BasicConfigVo>({
    url: '/admin/system/config/basic',
    method: 'GET',
  }, true)
}

/** 保存全局平台基础信息配置到 BI_BASIC_CONFIG 表。 */
export function saveBasicConfig(payload: SaveBasicConfigPayload): Promise<BasicConfigVo> {
  return request<BasicConfigVo>({
    url: '/admin/system/config/basic',
    method: 'PUT',
    data: payload,
  }, true)
}

/** 读取 BI_MAIL_CONFIG 表中的全局邮箱集成配置。 */
export function getMailConfig(): Promise<MailConfigVo> {
  return request<MailConfigVo>({
    url: '/admin/system/config/mail',
    method: 'GET',
  }, true)
}

/** 保存全局邮箱集成配置到 BI_MAIL_CONFIG 表，返回保存后的脱敏配置视图。 */
export function saveMailConfig(payload: SaveMailConfigPayload): Promise<MailConfigVo> {
  return request<MailConfigVo>({
    url: '/admin/system/config/mail',
    method: 'PUT',
    data: payload,
  }, true)
}

/** 后端返回的安全与会话策略视图对象（含自定义强密码规则）。 */
export interface SecurityConfigVo {
  idleTimeoutMinutes: number
  maxLoginAttempts: number
  allowRememberPassword: boolean
  requireStrongPassword: boolean
  passwordMinLength: number
  requireUppercase: boolean
  requireLowercase: boolean
  requireDigit: boolean
  requireSpecialChar: boolean
  updatedTime: string | null
  updatedBy: string | null
}

/** 保存安全与会话策略配置的请求参数。 */
export interface SaveSecurityConfigPayload {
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

/** 读取 BI_SECURITY_CONFIG 表中的全局安全与会话策略配置。 */
export function getSecurityConfig(): Promise<SecurityConfigVo> {
  return request<SecurityConfigVo>({
    url: '/admin/system/config/security',
    method: 'GET',
  }, true)
}

/** 保存全局安全与会话策略及自定义密码强度规则到 BI_SECURITY_CONFIG 表。 */
export function saveSecurityConfig(payload: SaveSecurityConfigPayload): Promise<SecurityConfigVo> {
  return request<SecurityConfigVo>({
    url: '/admin/system/config/security',
    method: 'PUT',
    data: payload,
  }, true)
}

/** 后端返回的通知与提醒策略视图对象。 */
export interface NotificationConfigVo {
  pollIntervalSeconds: number
  enableSound: boolean
  pendingReviewAlert: boolean
  announcementPopup: boolean
  updatedTime: string | null
  updatedBy: string | null
}

/** 保存通知与提醒策略的请求参数。 */
export interface SaveNotificationConfigPayload {
  pollIntervalSeconds: number
  enableSound: boolean
  pendingReviewAlert: boolean
  announcementPopup: boolean
}

/** 获取当前通知与提醒策略，用于管理台页面回显；未保存过配置时由后端返回默认值。 */
export function getNotificationConfig(): Promise<NotificationConfigVo> {
  return request<NotificationConfigVo>({
    url: '/admin/system/config/notification',
    method: 'GET',
  }, true)
}

/** 保存或更新通知与提醒策略（兜底刷新间隔与三项提醒开关）。 */
export function saveNotificationConfig(payload: SaveNotificationConfigPayload): Promise<NotificationConfigVo> {
  return request<NotificationConfigVo>({
    url: '/admin/system/config/notification',
    method: 'PUT',
    data: payload,
  }, true)
}

/** 调用后端发送测试邮件，验证当前表单或已保存的 SMTP 配置是否可用。 */
export function sendTestMail(payload: TestMailPayload): Promise<null> {
  return request<null>({
    url: '/admin/system/config/mail/test',
    method: 'POST',
    data: payload,
  }, true)
}

/** 从接口异常中提取面向用户的中文错误提示。 */
export function systemConfigErrorMessage(error: unknown, fallback: string): string {
  if (isAxiosError(error)) {
    const data = error.response?.data as { message?: unknown } | undefined
    if (typeof data?.message === 'string' && data.message.trim() !== '') {
      return data.message
    }
    if (error.message && error.message.trim() !== '') {
      return error.message
    }
  }
  if (error instanceof Error && error.message.trim() !== '') {
    return error.message
  }
  return fallback
}
