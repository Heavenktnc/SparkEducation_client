import type {
    ReviewIssueStatus,
    ReviewPolicy,
    ReviewStage,
    ReviewSeverity,
    ReviewTaskStatus,
    ReviewView
} from '@/api/adminReviews'
import type {StatusTone} from './courseMeta'

/** 审核相关标签色调，在课程状态色调基础上补充「进行中」蓝色。 */
export type ReviewTone = StatusTone | 'info'

/** 审核任务状态文案与色调。 */
export const reviewTaskStatusMeta: Record<ReviewTaskStatus, { label: string; tone: ReviewTone }> = {
    PENDING: {label: '待认领', tone: 'warning'},
    IN_REVIEW: {label: '审核中', tone: 'info'},
    WAITING_FINAL: {label: '待终审', tone: 'warning'},
    APPROVED: {label: '已通过', tone: 'success'},
    REJECTED: {label: '已退回', tone: 'danger'},
    CANCELLED: {label: '已撤回', tone: 'neutral'},
}

/** 按任务状态编码取文案与色调，未知值原样展示。 */
export function taskStatusMeta(status: string): { label: string; tone: ReviewTone } {
    return reviewTaskStatusMeta[status as ReviewTaskStatus] ?? {label: status || '未知状态', tone: 'neutral'}
}

/** 审核策略中文文案：单审、初审+终审、免审发布。 */
export const reviewPolicyLabels: Record<ReviewPolicy, string> = {
    SINGLE: '单审',
    DOUBLE: '初审+终审',
    DIRECT: '免审发布',
}

/** 按策略编码取中文文案，未知值原样返回。 */
export function policyLabel(policy: string): string {
    return reviewPolicyLabels[policy as ReviewPolicy] ?? policy
}

/** 审核阶段中文文案。 */
export const reviewStageLabels: Record<ReviewStage, string> = {
    FIRST: '初审',
    FINAL: '终审',
}

/** 按阶段编码取中文文案，未知值原样返回。 */
export function stageLabel(stage: string): string {
    return reviewStageLabels[stage as ReviewStage] ?? stage
}

/** 问题项级别中文文案。 */
export const reviewSeverityLabels: Record<ReviewSeverity, string> = {
    BLOCKER: '必改',
    SUGGESTION: '建议',
}

/** 按问题项级别编码取中文文案，未知值原样返回。 */
export function severityLabel(severity: string): string {
    return reviewSeverityLabels[severity as ReviewSeverity] ?? severity
}

/** 问题项状态文案与色调。 */
export const reviewIssueStatusMeta: Record<ReviewIssueStatus, { label: string; tone: ReviewTone }> = {
    OPEN: {label: '待处理', tone: 'warning'},
    RESOLVED: {label: '已解决', tone: 'success'},
    ACCEPTED: {label: '已接受', tone: 'neutral'},
}

/** 按问题项状态编码取文案与色调，未知值原样展示。 */
export function issueStatusMeta(status: string): { label: string; tone: ReviewTone } {
    return reviewIssueStatusMeta[status as ReviewIssueStatus] ?? {label: status || '未知状态', tone: 'neutral'}
}

/** 检查项结论中文文案。 */
export const reviewChecklistResultLabels: Record<string, string> = {
    PASS: '通过',
    FAIL: '不通过',
    NA: '不适用',
}

/** 按检查项结论编码取中文文案，未知值原样返回。 */
export function checklistResultLabel(result: string): string {
    return reviewChecklistResultLabels[result] ?? result
}

/** 按检查项结论取标签色调：通过绿色、不通过红色、不适用中性。 */
export function checklistResultTone(result: string): ReviewTone {
    if (result === 'PASS') {
        return 'success'
    }
    if (result === 'FAIL') {
        return 'danger'
    }
    return 'neutral'
}

/** 退回原因码默认中文文案，后端未下发原因码选项时用于展示历史记录。 */
export const reviewReasonCodeLabels: Record<string, string> = {
    CONTENT_INCOMPLETE: '内容不完整',
    CONTENT_QUALITY_LOW: '内容质量不高',
    INFO_INACCURATE: '信息不准确或夸大宣传',
    CONTENT_ACCESS_BROKEN: '内容无法访问',
    STRUCTURE_UNREASONABLE: '章节结构不合理',
    COPYRIGHT_RISK: '版权或合规风险',
    COVER_MISSING: '封面待补充',
    OTHER: '其他',
}

/** 按退回原因码取中文文案，未知值原样返回。 */
export function reasonCodeLabel(code: string): string {
    return reviewReasonCodeLabels[code] ?? code
}

/** 待审批工作台的视图选项，顺序即页面上胶囊切换的展示顺序。 */
export const reviewViewOptions: { value: ReviewView; label: string }[] = [
    {value: 'TODO', label: '全部待处理'},
    {value: 'UNCLAIMED', label: '待认领'},
    {value: 'MINE', label: '我处理中'},
    {value: 'WAITING_FINAL', label: '待终审'},
    {value: 'OVERDUE', label: '已超时'},
    {value: 'DONE', label: '我处理过的'},
]

/** 审核面板中退回说明的常用话术，点击后替换或追加到说明输入框。 */
export const rejectQuickPhrases: string[] = [
    '请补充完整课时内容后重新提交。',
    '部分课时内容无法访问，请检查内容地址。',
    '章节结构需要调整，请合并过短的章节并补充学习目标。',
    '课程简介与实际内容不一致，请如实描述课程内容。',
]
