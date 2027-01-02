<script setup lang="ts">
import {ref} from 'vue'
import {Download, ShieldAlert, Trash2, Upload} from 'lucide-vue-next'
import {useUserStore} from '@/stores/user'
import {notify} from '@/utils/notify'
import {confirmAction} from '../confirm'
import {
  clearSystemSettings,
  loadSystemSettings,
  normalizeSystemSettings,
  saveSystemSettings,
} from '../settings/configSchema'

const user = useUserStore()
/** 隐藏的文件选择器引用，用于触发 JSON 配置文件导入。 */
const importInput = ref<HTMLInputElement>()

/** 将当前浏览器保存的前端模板配置导出为 JSON 文件，便于备份或迁移对照。 */
function exportConfig() {
  const current = loadSystemSettings()
  const blob = new Blob([JSON.stringify(current, null, 2)], {type: 'application/json'})
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'spark-system-settings.json'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
  notify.success('已导出配置模板 JSON')
}

/** 触发隐藏的文件选择框，选择本地 JSON 模板配置文件。 */
function triggerImport() {
  importInput.value?.click()
}

/** 读取并校验上传的 JSON 配置文件，覆盖当前浏览器中的模板配置。 */
async function handleImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) {
    return
  }
  try {
    const content = await file.text()
    const parsed = normalizeSystemSettings(JSON.parse(content))
    const ok = saveSystemSettings(parsed)
    if (ok) {
      notify.success('已导入并保存配置模板')
    } else {
      notify.error('浏览器本地存储不可用，导入未能保存')
    }
  } catch {
    notify.error('配置文件格式无效，请确认是有效的 JSON 文件')
  }
}

/** 清空当前浏览器中保存的全部前端模板配置并恢复默认值。 */
async function resetAllSettings() {
  const confirmed = await confirmAction({
    title: '重置全部模板配置',
    message: '确定清空当前浏览器保存的全部前端配置模板并恢复默认吗？',
    hint: '该操作不影响界面动效开关与后端业务数据。',
    confirmText: '确认重置',
    tone: 'danger',
  })
  if (!confirmed) {
    return
  }
  clearSystemSettings()
  notify.success('已重置全部前端配置模板')
}
</script>

<template>
  <section class="tools-page">
    <div class="overview">
      <div>
        <h1>系统工具</h1>
        <p>提供当前账号信息查看及前端配置模板的导入、导出与重置工具。</p>
      </div>
    </div>

    <div class="pane tools-panel">
      <div class="tool-row">
        <div>
          <h3>当前登录管理员</h3>
          <p>{{ user.username || '管理员' }}（角色：ADMIN）</p>
        </div>
      </div>

      <div class="tool-row">
        <div>
          <h3>导出配置模板</h3>
          <p>将当前浏览器保存的前端配置模板导出为 JSON 文件，便于备份或联调对照。</p>
        </div>
        <button type="button" class="btn-secondary" @click="exportConfig">
          <Download :size="15"/>
          导出 JSON
        </button>
      </div>

      <div class="tool-row">
        <div>
          <h3>导入配置模板</h3>
          <p>从本地 JSON 文件恢复前端模板配置，字段会自动做类型与范围校验。</p>
        </div>
        <input ref="importInput" type="file" accept="application/json,.json" hidden @change="handleImport"/>
        <button type="button" class="btn-secondary" @click="triggerImport">
          <Upload :size="15"/>
          导入 JSON
        </button>
      </div>

      <div class="tool-row danger-row">
        <div>
          <h3>
            <ShieldAlert :size="15"/>
            重置全部模板配置
          </h3>
          <p>清空浏览器中保存的系统配置模板并恢复默认值，不影响后端业务数据与界面动效开关。</p>
        </div>
        <button type="button" class="btn-danger" @click="resetAllSettings">
          <Trash2 :size="15"/>
          重置全部
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tools-page {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
}

.tools-panel {
  display: flex;
  flex-direction: column;
  padding: clamp(14px, 1.6vw, 24px) clamp(18px, 1.8vw, 28px);
}

.tool-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18px;
  padding: 18px 0;
  border-bottom: 1px solid #f2e6dd;
}

.tool-row:last-child {
  border-bottom: 0;
}

.tool-row h3 {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
}

.tool-row p {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--muted);
}

.danger-row h3 {
  color: #b73726;
}

.btn-secondary,
.btn-danger {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 11px;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  flex: none;
  cursor: pointer;
  transition: opacity .15s ease, filter .15s ease, background .15s ease;
}

.btn-secondary {
  background: #fff;
  border: 1px solid #e6d6ca;
  color: var(--charcoal);
}

.btn-danger {
  background: #fff1ef;
  border: 1px solid #f2c9c3;
  color: #b73726;
}

@media (max-width: 640px) {
  .tool-row {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
