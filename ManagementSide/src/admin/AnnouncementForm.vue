<script setup lang="ts">
import {ref, watch} from 'vue'
import {announce, type Announcement} from '@/api/notifications'
import {notify} from '@/utils/notify'
import GlassSelect from './GlassSelect.vue'

/** 公告收件范围下拉选项，统一交给 GlassSelect 渲染。 */
const AUDIENCE_OPTIONS = [
  {label: '指定用户', value: 'IDS'},
  {label: '学生', value: 'STUDENT'},
  {label: '教师', value: 'TEACHER'},
  {label: '全部启用用户', value: 'ALL'},
] as const

const emit = defineEmits<{ sent: [] }>()
const title = ref('')
const body = ref('')
const audience = ref<'ALL' | 'TEACHER' | 'STUDENT' | 'IDS'>('IDS')
const recipients = ref('')
const busy = ref(false)
const count = ref<number>()
const error = ref('')
watch([title, body, audience, recipients], () => {
  count.value = undefined
  error.value = ''
})

async function submit() {
  if (busy.value || count.value === 0) return
  const ids = [...new Set(recipients.value.split(/[\s,，]+/).filter(Boolean))]
  if (audience.value !== 'ALL' && !ids.length && (audience.value === 'IDS' || recipients.value.trim())) {
    error.value = '请填写用户编号'
    return
  }
  if (audience.value !== 'ALL' && (ids.length > 200 || ids.some(id => id.length > 64))) {
    error.value = '最多指定 200 位用户，每个编号最多 64 个字符'
    return
  }
  const data: Announcement = {
    title: title.value.trim(), body: body.value.trim(),
    scope: audience.value === 'ALL' ? 'ALL' : 'FILTERED',
    role: audience.value === 'IDS' || audience.value === 'ALL' ? undefined : audience.value,
    userIds: audience.value !== 'ALL' && ids.length ? ids : undefined,
  }
  const preview = count.value === undefined
  busy.value = true
  error.value = ''
  try {
    const total = await announce(preview ? 'preview' : 'send', data)
    if (preview) {
      count.value = total
    } else {
      notify.success('已发送给 ' + total + ' 位用户')
      emit('sent')
    }
  } catch {
    count.value = undefined
    error.value = preview ? '预览失败，请检查内容、权限和网络' : '未确认发送结果，请核实后再操作，避免重复发送'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="compose" @submit.prevent="submit">
    <fieldset :disabled="busy">
      <div class="field-group">
        <span class="field-label">收件范围</span>
        <GlassSelect v-model="audience" :options="AUDIENCE_OPTIONS" label="收件范围" class="audience-select"/>
      </div>
      <label v-if="audience !== 'ALL'">用户编号{{ audience === 'IDS' ? '' : '（选填，与角色取交集）' }}
        <textarea v-model="recipients" rows="2" placeholder="多个编号用逗号或空格分隔，最多 200 个"/>
      </label>
      <label>标题<input v-model="title" required maxlength="120" placeholder="例如：课程安排调整"></label>
      <label>通知正文<textarea v-model="body" rows="6" required maxlength="2000"
                               placeholder="填写用户将收到的内容"/></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <p v-else-if="count !== undefined" aria-live="polite">预计送达 {{ count }} 位启用用户，发送后不可撤回。</p>
      <p v-else>仅发送给启用的用户端账号。请先预览人数，再确认发送。</p>
      <button type="submit" :disabled="busy || !title.trim() || !body.trim() || count === 0">
        {{ busy ? '处理中…' : count === undefined ? '预览收件人数' : '确认发送' }}
      </button>
    </fieldset>
  </form>
</template>

<style scoped>
.compose {
  position: relative;
  z-index: 1;
  overflow: auto;
  padding: 20px 24px;
  color: #49372b;
}

fieldset {
  padding: 0;
  margin: 0;
  border: 0;
  min-width: 0;
}

label, .field-group {
  display: grid;
  gap: 7px;
  margin-bottom: 16px;
  font-size: 14px;
  font-weight: 600;
}

.field-group :deep(.audience-select) {
  width: 100%;
}

input, textarea {
  width: 100%;
  font: inherit;
  font-weight: 400;
  border: 1px solid #dccbc0;
  background: #fff;
  padding: 10px;
  border-radius: 10px;
}

textarea {
  resize: vertical;
}

p {
  font-size: 13px;
  line-height: 1.6;
  margin-bottom: 12px;
}

[role=alert] {
  color: #ac3320;
}

button {
  background: #a34821;
  color: white;
  border: 0;
  padding: 11px 20px;
  border-radius: 10px;
  cursor: pointer;
}

button:disabled {
  opacity: .5;
}
</style>
