import {isAxiosError} from 'axios'
import {request} from '@/utils/request'
import type {AdminCourseDetail, CourseLevel, CoursePageResult} from './adminCourses'

/** 审核列表视图：全部待处理、待认领、我处理中、待终审、已超时、我已处理。 */
export type ReviewView = 'TODO' | 'UNCLAIMED' | 'MINE' | 'WAITING_FINAL' | 'OVERDUE' | 'DONE'

/** 审核任务状态，与后端 ReviewTaskStatus 枚举一致。 */
export type ReviewTaskStatus = 'PENDING' | 'IN_REVIEW' | 'WAITING_FINAL' | 'APPROVED' | 'REJECTED' | 'CANCELLED'

/** 审核阶段：初审、终审。 */
export type ReviewStage = 'FIRST' | 'FINAL'

/** 审核策略：单审、初审+终审、免审发布。 */
export type ReviewPolicy = 'SINGLE' | 'DOUBLE' | 'DIRECT'

/** 审核动作编码，与后端 ReviewAction 枚举一致。 */
export type ReviewAction =
    | 'SUBMIT'
    | 'CLAIM'
    | 'ASSIGN'
    | 'TRANSFER'
    | 'APPROVE'
    | 'REJECT'
    | 'WITHDRAW'
    | 'DIRECT_PUBLISH'
    | 'OFFLINE'

/** 问题项级别：必改、建议。 */
export type ReviewSeverity = 'BLOCKER' | 'SUGGESTION'

/** 问题项状态：待处理、已解决、已接受。 */
export type ReviewIssueStatus = 'OPEN' | 'RESOLVED' | 'ACCEPTED'

/** 检查项结论：通过、不通过、不适用。 */
export type ReviewChecklistAnswer = 'PASS' | 'FAIL' | 'NA'

/** 管理台管理员候选项，对应后端 AdminOptionVo。 */
export interface ReviewAdminOption {
    userId: string
    displayName: string
    account: string
}

/** 检查清单模板项，对应后端 ChecklistTemplateItemVo。 */
export interface ChecklistTemplateItem {
    code: string
    label: string
    description: string
    severity: ReviewSeverity
    required: boolean
}

/** 退回原因码选项，对应后端 ReasonCodeOptionVo。 */
export interface ReasonCodeOption {
    code: string
    label: string
}

/** 审核元数据：检查清单模板、退回原因码与模板版本号。 */
export interface ReviewMeta {
    checklistVersion: number
    checklistTemplate: ChecklistTemplateItem[]
    reasonCodes: ReasonCodeOption[]
}

/** 审核任务列表中的一条任务，对应后端 ReviewTaskListItemVo。 */
export interface ReviewTaskListItem {
    taskId: string
    courseId: string
    title: string
    coverUrl: string | null
    categoryId: string | null
    categoryName: string | null
    level: string
    teacherId: string | null
    teacherName: string | null
    roundNo: number
    policy: ReviewPolicy
    stage: ReviewStage
    status: ReviewTaskStatus
    assigneeId: string | null
    assigneeName: string | null
    submittedBy: string | null
    submittedByName: string | null
    submittedTime: string | null
    dueTime: string | null
    overdue: boolean
    overdueHours: number
    rejectCount: number
    updatedTime: string | null
}

/** 审核工作台统计：待认领、我处理中、待终审、已超时、今日已处理。 */
export interface ReviewTaskSummary {
    unclaimed: number
    mine: number
    waitingFinal: number
    overdue: number
    todayHandled: number
}

/** 审核记录中的检查项结果，对应后端 ReviewChecklistResultVo。 */
export interface ReviewChecklistResultVo {
    code: string
    label: string | null
    result: ReviewChecklistAnswer | string
    note: string | null
}

/** 审核决定中上传的检查项结果，FAIL 必须带说明。 */
export interface ReviewChecklistInput {
    code: string
    result: ReviewChecklistAnswer
    note?: string
}

/** 审核决定为退回时上传的自定义问题项。 */
export interface ReviewIssueInput {
    checkCode: string
    severity: ReviewSeverity
    comment: string
}

/** 待处理问题项，对应后端 ReviewIssueVo。 */
export interface ReviewIssue {
    issueId: string
    courseId: string
    taskId: string
    roundNo: number
    checkCode: string
    checkCodeLabel: string | null
    severity: ReviewSeverity
    comment: string
    status: ReviewIssueStatus
    resolvedRoundNo: number | null
    resolvedBy: string | null
    resolvedByName: string | null
    resolvedTime: string | null
    resolvedNote: string | null
    createdTime: string | null
}

/** 审核动作记录，对应后端 ReviewRecordVo。 */
export interface ReviewRecord {
    recordId: string
    action: ReviewAction
    actionLabel: string
    stage: ReviewStage
    actorId: string | null
    actorName: string | null
    reasonCodes: string[]
    opinion: string | null
    checklist: ReviewChecklistResultVo[]
    createdTime: string | null
}

/** 每一轮审核的历史，对应后端 ReviewHistoryVo。 */
export interface ReviewHistory {
    taskId: string
    roundNo: number
    policy: ReviewPolicy
    stage: ReviewStage
    status: ReviewTaskStatus
    finalDecision: string | null
    assigneeId: string | null
    assigneeName: string | null
    submittedTime: string | null
    finishedTime: string | null
    records: ReviewRecord[]
    issues: ReviewIssue[]
}

/** 预检统计，对应后端 ReviewPrecheckVo.Stats。 */
export interface ReviewPrecheckStats {
    chapterCount: number
    lessonCount: number
    emptyChapterCount: number
    lessonWithoutUrl: number
    coverMissing: boolean
    summaryLength: number
    totalDurationSeconds: number
    freePreviewCount: number
}

/** 提交内容预检结果，对应后端 ReviewPrecheckVo。 */
export interface ReviewPrecheck {
    failures: string[]
    warnings: string[]
    stats: ReviewPrecheckStats
}

/** 课时外链实时检测结果，对应后端 ReviewLinkCheckVo。 */
export interface ReviewLinkCheck {
    lessonId: string
    title: string
    url: string
    reachable: boolean | null
    status: number | null
    message: string | null
}

/** 本轮差异中的单条变更，type 取值 BASIC / CHAPTER_ADDED 等。 */
export interface ReviewDiffItem {
    type: string
    label: string
    before: string
    after: string
}

/** 本轮相对上一轮的差异，对应后端 ReviewDiffVo。 */
export interface ReviewDiff {
    baselineRound: number
    round: number
    firstSubmission: boolean
    summary: string
    items: ReviewDiffItem[]
}

/** 审核工作区详情，对应后端 ReviewTaskDetailVo。 */
export interface ReviewTaskDetail {
    taskId: string
    courseId: string
    roundNo: number
    policy: ReviewPolicy
    policyVersion: number | null
    stage: ReviewStage
    status: ReviewTaskStatus
    assigneeId: string | null
    assigneeName: string | null
    submittedBy: string | null
    submittedByName: string | null
    previousStatus: string | null
    submittedTime: string | null
    claimedTime: string | null
    dueTime: string | null
    finishedTime: string | null
    finalDecision: string | null
    overdue: boolean
    overdueHours: number
    rejectCount: number
    canClaim: boolean
    canReview: boolean
    canAssign: boolean
    canWithdraw: boolean
    course: AdminCourseDetail
    precheck: ReviewPrecheck
    linkCheck: ReviewLinkCheck[]
    openIssues: ReviewIssue[]
    previousChecklist: ReviewChecklistResultVo[]
    diff: ReviewDiff
    history: ReviewHistory[]
    checklistTemplate: ChecklistTemplateItem[]
    reasonCodes: ReasonCodeOption[]
}

/** 提交审核后返回的任务信息，对应后端 ReviewSubmitResultVo。 */
export interface ReviewSubmitResult {
    taskId: string
    roundNo: number
    policy: ReviewPolicy
    status: ReviewTaskStatus
    dueTime: string | null
}

/** 认领、指派、通过、退回、撤回、免审发布后的结果，对应后端 ReviewActionResultVo。 */
export interface ReviewActionResult {
    taskId: string
    status: ReviewTaskStatus
    stage: ReviewStage
    courseStatus: string
    issueCount: number | null
    dueTime: string | null
}

/** 审核列表查询条件；view 默认 TODO，stage 为空表示不限阶段。 */
export interface ReviewTaskQuery {
    page?: number
    size?: number
    view?: ReviewView
    keyword?: string
    categoryId?: string
    level?: CourseLevel | ''
    teacherId?: string
    stage?: ReviewStage | ''
}

/**
 * 审核决定提交数据：通过（APPROVE）时使用检查清单、已解决必改问题项编号与审核意见，
 * 退回（REJECT）时使用原因码、退回说明、检查清单与问题项；与当前决定无关的字段不要传。
 */
export interface ReviewDecisionPayload {
    decision: 'APPROVE' | 'REJECT'
    checklist: ReviewChecklistInput[]
    resolvedIssueIds?: string[]
    reasonCodes?: string[]
    opinion?: string
    issues?: ReviewIssueInput[]
}

/** 审核设置的内置默认值，用于「恢复默认值」回填表单。 */
export interface ReviewSettingsDefaults {
    slaHours: number
    dueHoursFirst: number | null
    dueHoursFinal: number | null
    doubleLevels: string[]
    doubleCategoryIds: string[]
    rejectCountThreshold: number
    reviewerUserIds: string[]
    allowSelfReview: boolean
    allowSubmitterReview: boolean
    allowDirectPublish: boolean
}

/** 当前审核设置，对应后端 ReviewSettingsVo。 */
export interface ReviewSettings extends ReviewSettingsDefaults {
    version: number
    reviewerUsers: ReviewAdminOption[]
    updatedTime: string | null
    updatedByName: string | null
    defaults: ReviewSettingsDefaults
    adminCandidates: ReviewAdminOption[]
}

/** 保存审核设置的提交数据，高风险字段变更时必须填写 changeNote。 */
export interface SaveReviewSettingsPayload {
    slaHours: number
    dueHoursFirst: number | null
    dueHoursFinal: number | null
    doubleLevels: string[]
    doubleCategoryIds: string[]
    rejectCountThreshold: number
    reviewerUserIds: string[]
    allowSelfReview: boolean
    allowSubmitterReview: boolean
    allowDirectPublish: boolean
    version: number
    changeNote?: string
}

/** 保存审核设置的结果，包含新版本号与被修改的高风险字段。 */
export interface SaveReviewSettingsResult {
    version: number
    updatedTime: string | null
    changedHighRiskFields: string[]
}

/** 审核设置变更项：字段中文名与旧值到新值的展示文本。 */
export interface ReviewSettingChange {
    field: string
    label: string
    before: string
    after: string
    highRisk: boolean
}

/** 一条审核设置变更记录。 */
export interface ReviewSettingLog {
    logId: string
    settingVersion: number
    operatorId: string | null
    operatorName: string | null
    createdTime: string | null
    changeNote: string | null
    changes: ReviewSettingChange[]
}

/** 分页查询审核任务列表，空字符串筛选条件不发送。 */
export function listReviewTasks(query: ReviewTaskQuery = {}) {
    const params: Record<string, string | number> = {}
    if (query.page !== undefined) params.page = query.page
    if (query.size !== undefined) params.size = query.size
    if (query.view) params.view = query.view
    if (query.keyword) params.keyword = query.keyword
    if (query.categoryId) params.categoryId = query.categoryId
    if (query.level) params.level = query.level
    if (query.teacherId) params.teacherId = query.teacherId
    if (query.stage) params.stage = query.stage
    return request<CoursePageResult<ReviewTaskListItem>>({url: '/admin/course-reviews', method: 'GET', params}, true)
}

/** 查询审核工作台统计卡片数字。 */
export function getReviewSummary() {
    return request<ReviewTaskSummary>({url: '/admin/course-reviews/summary', method: 'GET'}, true)
}

/** 查询审核元数据：检查清单模板与退回原因码。 */
export function getReviewMeta() {
    return request<ReviewMeta>({url: '/admin/course-reviews/meta', method: 'GET'}, true)
}

/** 查询审核工作区详情，包含课程内容、预检、外链检测、问题项与审核历史。 */
export function getReviewTask(taskId: string) {
    return request<ReviewTaskDetail>({url: `/admin/course-reviews/${encodeURIComponent(taskId)}`, method: 'GET'}, true)
}

/** 认领待认领或待终审任务。 */
export function claimReviewTask(taskId: string) {
    return request<ReviewActionResult>({
        url: `/admin/course-reviews/${encodeURIComponent(taskId)}/claim`,
        method: 'POST',
    }, true)
}

/** 指派或转交任务给另一名有审核资格的管理员，目标审核人通过查询参数 assigneeId 传给后端。 */
export function assignReviewTask(taskId: string, assigneeId: string) {
    return request<ReviewActionResult>({
        url: `/admin/course-reviews/${encodeURIComponent(taskId)}/assign`,
        method: 'POST',
        params: {assigneeId},
    }, true)
}

/**
 * 提交审核决定：decision 为 APPROVE 时通过（双审初审进入待终审，其余情况发布课程），
 * 为 REJECT 时退回并生成待处理问题项。
 */
export function submitReviewDecision(taskId: string, payload: ReviewDecisionPayload) {
    return request<ReviewActionResult>({
        url: `/admin/course-reviews/${encodeURIComponent(taskId)}/decision`,
        method: 'POST',
        data: payload,
    }, true)
}

/** 撤回提交，仅未被认领的待认领任务可撤回。 */
export function withdrawReviewTask(taskId: string) {
    return request<ReviewActionResult>({
        url: `/admin/course-reviews/${encodeURIComponent(taskId)}/withdraw`,
        method: 'POST',
    }, true)
}

/** 读取当前审核设置与管理员候选列表。 */
export function getReviewSettings() {
    return request<ReviewSettings>({url: '/admin/course-reviews/settings', method: 'GET'}, true)
}

/** 保存审核设置；版本号不一致返回 409，高风险项修改缺少变更说明返回 400。 */
export function saveReviewSettings(payload: SaveReviewSettingsPayload) {
    return request<SaveReviewSettingsResult>({
        url: '/admin/course-reviews/settings',
        method: 'PUT',
        data: payload,
    }, true)
}

/** 分页查询审核设置变更记录，按修改时间倒序。 */
export function listReviewSettingLogs(query: { page?: number; size?: number } = {}) {
    const params: Record<string, number> = {}
    if (query.page !== undefined) params.page = query.page
    if (query.size !== undefined) params.size = query.size
    return request<CoursePageResult<ReviewSettingLog>>({
        url: '/admin/course-reviews/settings/logs',
        method: 'GET',
        params,
    }, true)
}

/** 取出审核接口失败时的业务提示，取不到时使用调用方给的兜底文案。 */
export function reviewErrorMessage(cause: unknown, fallback = '操作失败，请稍后重试。'): string {
    if (isAxiosError(cause)) {
        const message = (cause.response?.data as { message?: unknown } | undefined)?.message
        if (typeof message === 'string' && message) {
            return message
        }
        if (!cause.response) {
            return '无法连接后端服务，请检查后端网关和服务是否已启动。'
        }
    }
    if (cause instanceof Error && cause.message) {
        return cause.message
    }
    return fallback
}

/** 读取审核接口失败时的 HTTP 状态码，便于页面区分 409 冲突、403 无权限与 404 不存在。 */
export function reviewErrorStatus(cause: unknown): number | undefined {
    return isAxiosError(cause) ? cause.response?.status : undefined
}
