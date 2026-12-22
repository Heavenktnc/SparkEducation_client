<script setup lang="ts">
import { useCourses } from '@/stores/courses'

const { submissions, review } = useCourses()
</script>

<template>
  <h2>课程审核</h2>
  <p v-if="!submissions.length" class="empty">暂无教师提交的课程</p>
  <article v-for="course in submissions" :key="course.id" class="course-row">
    <div>
      <h3>{{ course.title }}</h3>
      <p>{{ course.topic }} · {{ course.level }} · {{ course.lessons }} 课时</p>
    </div>
    <template v-if="course.status === '待审核'">
      <button @click="review(course.id, '已退回')">退回</button>
      <button class="primary" @click="review(course.id, '已发布')">通过并发布</button>
    </template>
    <span v-else>{{ course.status }}</span>
  </article>
</template>
