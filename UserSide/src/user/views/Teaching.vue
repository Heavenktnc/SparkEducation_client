<script setup lang="ts">
import {reactive} from 'vue'
import {useCourses} from '@/stores/courses'

const {submissions, submit} = useCourses()
const initial = {title: '', topic: '', lessons: 1, level: '入门'}
const draft = reactive({...initial})

async function send() {
  if (!await submit({...draft})) return
  Object.assign(draft, initial)
}
</script>

<template>
  <h2>教师工作台</h2>
  <form class="submission" @submit.prevent="send">
    <label>课程名称<input v-model.trim="draft.title" required maxlength="60" placeholder="输入课程名称"/></label>
    <label>课程方向<input v-model.trim="draft.topic" required maxlength="12" placeholder="例如前端开发"/></label>
    <label>难度<select v-model="draft.level">
      <option>入门</option>
      <option>进阶</option>
      <option>高级</option>
    </select></label>
    <label>课时<input v-model.number="draft.lessons" type="number" required min="1" max="999"/></label>
    <button class="primary" :disabled="!draft.title || !draft.topic">提交审核</button>
  </form>
  <h3>提交记录</h3>
  <p v-if="!submissions.length" class="note">尚未提交课程</p>
  <article v-for="course in submissions" :key="course.id" class="course-row">
    <div>{{ course.title }} · {{ course.lessons }} 课时</div>
    <span>{{ course.status }}</span>
  </article>
  <p class="note">审核通过后，课程会显示在课程中心。</p>
</template>
