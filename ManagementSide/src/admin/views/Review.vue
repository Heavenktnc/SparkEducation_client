<script setup lang="ts">
import {computed, ref} from 'vue'
import {useCourses} from '@/stores/courses'

const {submissions, review} = useCourses()
const filter = ref('全部')
const items = computed(() => submissions.value.filter(item => filter.value === '全部' || item.status === filter.value))
const saving = ref(false)

async function decide(id: string, status: '已发布' | '已退回') {
  saving.value = true
  try {
    await review(id, status)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section>
    <div class="overview"><h1>课程审核</h1>
      <div class="filters">
        <button v-for="name in ['全部','待审核','已发布','已退回']" :key="name"
                :aria-pressed="filter === name" @click="filter = name">{{ name }}
        </button>
      </div>
    </div>
    <div class="pane">
      <p v-if="!items.length" class="empty">{{ submissions.length ? '没有符合条件的课程' : '暂无教师提交的课程' }}</p>
      <article v-for="course in items" :key="course.id" class="course-row">
        <div><h3>{{ course.title }}</h3>
          <p>{{ course.topic }} · {{ course.level }} · {{ course.lessons }} 课时</p></div>
        <template v-if="course.status === '待审核'">
          <button :disabled="saving" @click="decide(course.id, '已退回')">退回</button>
          <button class="primary" :disabled="saving" @click="decide(course.id, '已发布')">通过并发布</button>
        </template>
        <span v-else>{{ course.status }}</span>
      </article>
    </div>
  </section>
</template>
