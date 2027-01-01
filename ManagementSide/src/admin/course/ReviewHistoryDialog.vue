<script setup lang="ts">
import {nextTick, ref} from 'vue'
import {AlertCircle, History, RefreshCw, X} from 'lucide-vue-next'
import {getCourseReviewHistory} from '@/api/adminCourses'
import {reviewErrorMessage, type ReviewHistory} from '@/api/adminReviews'
import ReviewHistoryTimeline from './ReviewHistoryTimeline.vue'

/**
 * 审核记录弹窗：课程列表与课程编辑页通过 open(courseId, title) 打开，
 * 内部拉取课程全部审核轮次并交给时间线组件展示。
 */
const dialog = ref<HTMLDialogElement>()
const courseId = ref('')
const courseTitle = ref('')
const history = ref<ReviewHistory[]>([])
const loading = ref(false)
const error = ref('')
let requestSeq = 0

/** 打开弹窗并加载指定课程的审核记录。 */
async function open(id: string, title: string) {
    courseId.value = id
    courseTitle.value = title
    await nextTick()
    if (dialog.value && !dialog.value.open) {
        dialog.value.showModal()
    }
    await load()
}

/** 拉取审核记录；快速切换课程时用递增序号丢弃迟到的旧响应。 */
async function load() {
    if (!courseId.value) {
        return
    }
    const seq = ++requestSeq
    loading.value = true
    error.value = ''
    try {
        const data = await getCourseReviewHistory(courseId.value)
        if (seq !== requestSeq) {
            return
        }
        history.value = data
    } catch (cause) {
        if (seq !== requestSeq) {
            return
        }
        history.value = []
        error.value = reviewErrorMessage(cause, '审批路径加载失败，请稍后重试。')
    } finally {
        if (seq === requestSeq) {
            loading.value = false
        }
    }
}

defineExpose({open})
</script>

<template>
  <dialog ref="dialog" class="history-dialog" aria-labelledby="history-dialog-title">
    <div class="history-card">
      <header class="history-head">
        <span class="head-icon" aria-hidden="true">
          <History :size="18"/>
        </span>
        <div class="head-text">
          <h2 id="history-dialog-title">审批路径</h2>
          <p v-if="courseTitle">{{ courseTitle }}</p>
        </div>
        <button type="button" class="icon-btn" aria-label="刷新审批路径" :disabled="loading" @click="load">
          <RefreshCw :size="15" :class="{ spin: loading }"/>
        </button>
        <button type="button" class="icon-btn" aria-label="关闭" @click="dialog?.close()">
          <X :size="17"/>
        </button>
      </header>
      <div class="history-body">
        <div v-if="loading && !history.length" class="history-state">正在加载审批路径…</div>
        <div v-else-if="error" class="history-state error" role="alert">
          <AlertCircle :size="26" aria-hidden="true"/>
          <p>{{ error }}</p>
          <button type="button" class="retry" @click="load">重新加载</button>
        </div>
        <ReviewHistoryTimeline v-else :history="history"/>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.history-dialog {
  width: min(900px, calc(100vw - 28px));
  max-width: none;
  max-height: 90dvh;
  margin: auto;
  padding: 0;
  color: inherit;
  border: 1px solid #ffffffcf;
  border-radius: 24px;
  background: #fff9f1f2;
  -webkit-backdrop-filter: blur(30px);
  backdrop-filter: blur(30px);
  box-shadow: 0 24px 80px #2c190e33, 0 4px 16px #2c190e14;
  overflow: hidden;
}

.history-dialog::backdrop {
  background: #21170f52;
}

.history-card {
  display: flex;
  flex-direction: column;
  max-height: 90dvh;
}

.history-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 18px 20px 14px;
  border-bottom: 1px solid #f0e2d6;
}

.head-icon {
  flex: none;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: #ffe9d5;
  color: var(--brand);
}

.head-text {
  flex: 1;
  min-width: 0;
}

.head-text h2 {
  font-size: 17px;
  font-weight: 650;
  color: #2b231e;
}

.head-text p {
  margin: 2px 0 0;
  font-size: 12.5px;
  color: #7a6b5f;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.icon-btn {
  flex: none;
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #fff8f0;
  border: 1px solid #f0e0d2;
  color: #6b5446;
}

.icon-btn:hover:not(:disabled) {
  background: #fff;
  color: var(--brand);
  border-color: #d6b399;
}

.icon-btn:disabled {
  opacity: .55;
  cursor: not-allowed;
}

.spin {
  animation: spin .8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.history-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 20px 20px;
  scrollbar-width: thin;
}

.history-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 40px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--muted);
}

.history-state.error {
  color: #8a3420;
}

.retry {
  padding: 7px 14px;
  border-radius: 20px;
  border: 1px solid #e2c8b3b3;
  background: #fff;
  color: var(--brand);
  font-size: 12.5px;
}

@media (max-width: 640px) {
  .history-head {
    padding: 14px 14px 12px;
  }

  .history-body {
    padding: 12px 14px 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .spin {
    animation: none;
  }
}
</style>
