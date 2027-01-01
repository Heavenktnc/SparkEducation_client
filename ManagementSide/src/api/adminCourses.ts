import {isAxiosError} from 'axios'
import {request} from '@/utils/request'
import type {ReviewActionResult, ReviewHistory, ReviewSubmitResult} from './adminReviews'

/** 课程状态编码，与后端 sa_course.STATUS 列一致。 */
export type CourseStatus = 'DRAFT' | 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'OFFLINE'

/** 课程难度编码，与后端 sa_course.LEVEL 列一致。 */
export type CourseLevel = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED'

/** 课时内容类型编码，与后端 sa_course_lesson.CONTENT_TYPE 列一致。 */
export type LessonContentType = 'VIDEO' | 'TEXT'

/** 后端分页响应结构，与 PageResult 保持一致。 */
export interface CoursePageResult<T> {
    records: T[]
    total: number
    page: number
    size: number
}

/** 课程分类，对应后端 CourseCategoryVo。 */
export interface CourseCategory {
    categoryId: string
    name: string
    sortOrder: number
    enabled: boolean
    courseCount: number
}

/** 管理台课程列表中的一条课程，对应后端 AdminCourseListItemVo。 */
export interface AdminCourseListItem {
    courseId: string
    title: string
    summary: string | null
    coverUrl: string | null
    categoryId: string
    categoryName: string | null
    teacherId: string
    teacherName: string | null
    level: CourseLevel
    status: CourseStatus
    chapterCount: number
    lessonCount: number
    totalDurationSeconds: number
    createdTime: string | null
    submittedTime: string | null
    updatedTime: string | null
}

/** 课程课时，对应后端 CourseLessonVo。 */
export interface CourseLesson {
    lessonId: string
    title: string
    contentType: LessonContentType
    contentUrl: string | null
    durationSeconds: number
    freePreview: boolean
    sortOrder: number
}

/** 课程章节及其课时，对应后端 CourseChapterVo。 */
export interface CourseChapter {
    chapterId: string
    title: string
    sortOrder: number
    lessons: CourseLesson[]
}

/** 课程详情，对应后端 AdminCourseDetailVo，在列表字段基础上增加简介、审核原因、时间节点和章节课时。 */
export interface AdminCourseDetail extends AdminCourseListItem {
    summary: string | null
    reviewReason: string | null
    createdTime: string | null
    publishedTime: string | null
    offlineTime: string | null
    chapters: CourseChapter[]
}

/** 课程列表查询条件，空字符串字段不会发给后端；status 支持逗号分隔多个状态。 */
export interface CourseListQuery {
    page?: number
    size?: number
    keyword?: string
    categoryId?: string
    level?: CourseLevel | ''
    status?: string
    teacherId?: string
}

/** 新建或编辑课程基本信息的提交数据。 */
export interface CoursePayload {
    title: string
    summary: string
    coverUrl: string
    categoryId: string
    teacherId: string
    level: CourseLevel
}

/** 新增或编辑分类的提交数据，编辑时不传 enabled。 */
export interface CategoryPayload {
    name: string
    sortOrder?: number
    enabled?: boolean
}

/** 新增或编辑章节的提交数据。 */
export interface SaveChapterPayload {
    title: string
    sortOrder?: number
}

/** 新增或编辑课时的提交数据。 */
export interface SaveLessonPayload {
    title: string
    contentType: LessonContentType
    contentUrl: string
    durationSeconds: number
    freePreview: boolean
    sortOrder?: number
}

/** 新增课程后返回的服务端编号。 */
export interface CreatedCourse {
    courseId: string
}

/** 新增分类后返回的服务端编号。 */
export interface CreatedCategory {
    categoryId: string
}

/** 新增章节后返回的服务端编号。 */
export interface CreatedChapter {
    chapterId: string
}

/** 新增课时后返回的服务端编号。 */
export interface CreatedLesson {
    lessonId: string
}

/** 分页查询课程列表，筛选条件为空时不发送对应参数；失败由调用方展示错误状态。 */
export function listAdminCourses(query: CourseListQuery = {}) {
    const params: Record<string, string | number> = {}
    if (query.page !== undefined) params.page = query.page
    if (query.size !== undefined) params.size = query.size
    if (query.keyword) params.keyword = query.keyword
    if (query.categoryId) params.categoryId = query.categoryId
    if (query.level) params.level = query.level
    if (query.status) params.status = query.status
    if (query.teacherId) params.teacherId = query.teacherId
    return request<CoursePageResult<AdminCourseListItem>>({url: '/admin/courses', method: 'GET', params}, true)
}

/** 按课程编号查询详情，包含按顺序排列的章节和课时。 */
export function getAdminCourse(courseId: string) {
    return request<AdminCourseDetail>({url: `/admin/courses/${encodeURIComponent(courseId)}`, method: 'GET'}, true)
}

/** 新建课程，返回服务端生成的课程编号，调用方随后跳转编辑页继续编排章节课时。 */
export function createAdminCourse(data: CoursePayload) {
    return request<CreatedCourse>({url: '/admin/courses', method: 'POST', data}, true)
}

/** 编辑课程基本信息，不改变课程状态。 */
export function updateAdminCourse(courseId: string, data: CoursePayload) {
    return request<null>({url: `/admin/courses/${encodeURIComponent(courseId)}`, method: 'PUT', data}, true)
}

/** 逻辑删除草稿或已退回课程及其章节课时。 */
export function deleteAdminCourse(courseId: string) {
    return request<null>({url: `/admin/courses/${encodeURIComponent(courseId)}`, method: 'DELETE'}, true)
}

/** 管理员直接将草稿、已退回或已下架课程置为已发布（旧接口，内部按免审发布开关校验）。 */
export function publishAdminCourse(courseId: string) {
    return request<null>({url: `/admin/courses/${encodeURIComponent(courseId)}/publish`, method: 'POST'}, true)
}

/** 将可编辑课程提交审核，返回本轮审核任务编号、轮次与命中策略。 */
export function submitCourseReview(courseId: string) {
    return request<ReviewSubmitResult>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/submit-review`,
        method: 'POST',
    }, true)
}

/** 免审发布：跳过敏审流程直接发布课程，必须填写 1 至 200 个字符的发布理由，受审核设置中的免审发布开关控制。 */
export function publishCourseDirect(courseId: string, reason: string) {
    return request<ReviewActionResult>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/publish-direct`,
        method: 'POST',
        data: {reason},
    }, true)
}

/** 查询课程的完整审核历史：按轮次升序返回每轮任务的动作记录与问题项。 */
export function getCourseReviewHistory(courseId: string) {
    return request<ReviewHistory[]>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/review-history`,
        method: 'GET',
    }, true)
}

/** 将已发布课程下架，必须填写 1 至 200 个字符的下架原因，原因会记入最近一次审核记录。 */
export function offlineAdminCourse(courseId: string, reason: string) {
    return request<null>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/offline`,
        method: 'POST',
        data: {reason},
    }, true)
}

/** 查询全部分类（含停用）及其未删除课程数量。 */
export function listCourseCategories() {
    return request<CourseCategory[]>({url: '/admin/course-categories', method: 'GET'}, true)
}

/** 新增课程分类。 */
export function createCourseCategory(data: CategoryPayload) {
    return request<CreatedCategory>({url: '/admin/course-categories', method: 'POST', data}, true)
}

/** 编辑分类名称和排序值。 */
export function updateCourseCategory(categoryId: string, data: CategoryPayload) {
    return request<null>({
        url: `/admin/course-categories/${encodeURIComponent(categoryId)}`,
        method: 'PUT',
        data,
    }, true)
}

/** 启用或停用课程分类，目标状态通过查询参数 enabled 传给后端。 */
export function updateCourseCategoryStatus(categoryId: string, enabled: boolean) {
    return request<null>({
        url: `/admin/course-categories/${encodeURIComponent(categoryId)}/status`,
        method: 'PATCH',
        params: {enabled},
    }, true)
}

/** 新增课程章节，返回服务端生成的章节编号。 */
export function createCourseChapter(courseId: string, data: SaveChapterPayload) {
    return request<CreatedChapter>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/chapters`,
        method: 'POST',
        data,
    }, true)
}

/** 编辑章节名称或排序值。 */
export function updateCourseChapter(courseId: string, chapterId: string, data: SaveChapterPayload) {
    return request<null>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}`,
        method: 'PUT',
        data,
    }, true)
}

/** 删除章节及其下全部课时。 */
export function deleteCourseChapter(courseId: string, chapterId: string) {
    return request<null>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}`,
        method: 'DELETE',
    }, true)
}

/** 按目标顺序重排课程全部章节。 */
export function reorderCourseChapters(courseId: string, ids: string[]) {
    return request<null>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/chapters/order`,
        method: 'PUT',
        data: {ids},
    }, true)
}

/** 在指定章节下新增课时，返回服务端生成的课时编号。 */
export function createCourseLesson(courseId: string, chapterId: string, data: SaveLessonPayload) {
    return request<CreatedLesson>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons`,
        method: 'POST',
        data,
    }, true)
}

/** 编辑章节内的课时字段，不支持跨章节移动。 */
export function updateCourseLesson(courseId: string, chapterId: string, lessonId: string, data: SaveLessonPayload) {
    return request<null>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/${encodeURIComponent(lessonId)}`,
        method: 'PUT',
        data,
    }, true)
}

/** 删除单个课时。 */
export function deleteCourseLesson(courseId: string, chapterId: string, lessonId: string) {
    return request<null>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/${encodeURIComponent(lessonId)}`,
        method: 'DELETE',
    }, true)
}

/** 按目标顺序重排章节内全部课时。 */
export function reorderCourseLessons(courseId: string, chapterId: string, ids: string[]) {
    return request<null>({
        url: `/admin/courses/${encodeURIComponent(courseId)}/chapters/${encodeURIComponent(chapterId)}/lessons/order`,
        method: 'PUT',
        data: {ids},
    }, true)
}

/** 取出后端返回的业务提示，取不到时使用调用方给的兜底文案。 */
export function courseErrorMessage(cause: unknown, fallback = '操作失败，请稍后重试。'): string {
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

/** 读取接口失败时的 HTTP 状态码，便于页面区分 404 不存在和其他请求失败。 */
export function courseErrorStatus(cause: unknown): number | undefined {
    return isAxiosError(cause) ? cause.response?.status : undefined
}
