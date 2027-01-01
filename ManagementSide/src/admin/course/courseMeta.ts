import type {CourseLevel, CourseStatus, LessonContentType} from '@/api/adminCourses'

/** 状态标签色调：草稿和已下架用中性灰，待审核用强调橙，已发布用绿色，已退回用红色。 */
export type StatusTone = 'neutral' | 'warning' | 'success' | 'danger'

/** 课程状态文案与色调，页面上的状态标签和筛选选项统一从这里取值。 */
export const courseStatusMeta: Record<CourseStatus, { label: string; tone: StatusTone }> = {
    DRAFT: {label: '草稿', tone: 'neutral'},
    PENDING: {label: '待审核', tone: 'warning'},
    PUBLISHED: {label: '已发布', tone: 'success'},
    REJECTED: {label: '已退回', tone: 'danger'},
    OFFLINE: {label: '已下架', tone: 'neutral'},
}

/** 按状态编码取文案与色调，后端返回未知值时按中性样式原样展示。 */
export function statusMeta(status: string): { label: string; tone: StatusTone } {
    return courseStatusMeta[status as CourseStatus] ?? {label: status || '未知状态', tone: 'neutral'}
}

/** 难度下拉选项，同时用于表单和筛选工具栏。 */
export const courseLevelOptions: { label: string; value: CourseLevel }[] = [
    {label: '入门', value: 'BEGINNER'},
    {label: '进阶', value: 'INTERMEDIATE'},
    {label: '高级', value: 'ADVANCED'},
]

/** 难度编码到中文文案的映射。 */
export const courseLevelLabels: Record<CourseLevel, string> = {
    BEGINNER: '入门',
    INTERMEDIATE: '进阶',
    ADVANCED: '高级',
}

/** 按难度编码取中文文案，未知值原样返回。 */
export function levelLabel(level: string): string {
    return courseLevelLabels[level as CourseLevel] ?? level
}

/** 状态下拉选项，空字符串表示不限状态。 */
export const courseStatusOptions: { label: string; value: CourseStatus | '' }[] = [
    {label: '全部状态', value: ''},
    {label: '草稿', value: 'DRAFT'},
    {label: '待审核', value: 'PENDING'},
    {label: '已发布', value: 'PUBLISHED'},
    {label: '已退回', value: 'REJECTED'},
    {label: '已下架', value: 'OFFLINE'},
]

/** 课时内容类型文案。 */
export const lessonTypeLabels: Record<LessonContentType, string> = {
    VIDEO: '视频',
    TEXT: '图文',
}

/** 把后端的 ISO 时间显示为「年-月-日 时:分」，空值显示破折号。 */
export function formatDateTime(value: string | null | undefined): string {
    if (!value) {
        return '—'
    }
    const normalized = value.replace('T', ' ')
    return normalized.length >= 16 ? normalized.slice(0, 16) : normalized
}

/** 把课时时长格式化为中文文案：0 表示未设置，满一小时显示「时:分:秒」，不足一小时显示「分 秒」。 */
export function formatDuration(seconds: number): string {
    if (!seconds || seconds <= 0) {
        return '未设置'
    }
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const remaining = seconds % 60
    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
    }
    if (minutes > 0 && remaining > 0) {
        return `${minutes} 分 ${remaining} 秒`
    }
    if (minutes > 0) {
        return `${minutes} 分钟`
    }
    return `${remaining} 秒`
}
