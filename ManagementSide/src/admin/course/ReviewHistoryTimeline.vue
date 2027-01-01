<script setup lang="ts">
import {computed, type Component} from 'vue'
import {
  Archive,
  Circle,
  ClipboardCheck,
  Rocket,
  Send,
  ShieldCheck,
  Undo2,
  UserCheck,
  XCircle
} from 'lucide-vue-next'
import type {ReviewHistory, ReviewRecord} from '@/api/adminReviews'
import {formatDateTime} from './courseMeta'
import {
  checklistResultLabel,
  checklistResultTone,
  issueStatusMeta,
  policyLabel,
  reasonCodeLabel,
  severityLabel,
  stageLabel,
  taskStatusMeta
} from './reviewMeta'

/**
 * 审批路径：按轮次把「提交 → 认领 → 初审/审核 → 终审 → 发布或退回」画成横向流程图，
 * 已发生的节点显示处理人与时间，未发生的节点按当前策略预演为待处理；
 * 流程图下方补充认领/指派轨迹、结论详情（意见、原因码、检查清单）与问题项。
 * 审核记录弹窗与审核工作区底部共用此组件。
 */
const props = defineProps<{
  history: ReviewHistory[]
}>()

type FlowState = 'done' | 'current' | 'rejected' | 'pending' | 'cancelled' | 'skipped'

interface FlowStep {
  key: string
  label: string
  icon: Component
  state: FlowState
  actor?: string
  note?: string
  time?: string
  result?: string
}

/** 认领与指派类动作在流程图下方以轨迹条展示，不单独占节点。 */
const TRAIL_ACTIONS = new Set(['CLAIM', 'ASSIGN', 'TRANSFER'])
/** 提交动作已体现在流程起点，不再重复列入结论详情。 */
const SILENT_ACTIONS = new Set(['SUBMIT'])

/** 历史按轮次升序展示；后端已排序，这里再防御一次，避免乱序。 */
const rounds = computed(() => [...props.history].sort((a, b) => a.roundNo - b.roundNo))

/** 每轮任务对应的流程节点，按任务编号缓存避免模板重复计算。 */
const flowMap = computed(() => {
  const map = new Map<string, FlowStep[]>()
  for (const round of rounds.value) {
    map.set(round.taskId, buildFlow(round))
  }
  return map
})

function flowOf(round: ReviewHistory): FlowStep[] {
  return flowMap.value.get(round.taskId) ?? []
}

function trailRecords(round: ReviewHistory): ReviewRecord[] {
  return round.records.filter(record => TRAIL_ACTIONS.has(record.action))
}

/** 结论详情：通过、退回、免审发布、撤回、下架及未知动作，保留意见与清单等完整内容。 */
function detailRecords(round: ReviewHistory): ReviewRecord[] {
  return round.records.filter(record => !SILENT_ACTIONS.has(record.action) && !TRAIL_ACTIONS.has(record.action))
}

function buildFlow(round: ReviewHistory): FlowStep[] {
  const records = round.records
  const steps: FlowStep[] = []
  const submit = records.find(item => item.action === 'SUBMIT')
  const withdraw = records.find(item => item.action === 'WITHDRAW')
  const direct = records.find(item => item.action === 'DIRECT_PUBLISH')
  const offline = records.find(item => item.action === 'OFFLINE')

  steps.push({
    key: 'submit',
    label: '提交审核',
    icon: Send,
    state: 'done',
    actor: submit?.actorName || undefined,
    note: submit ? undefined : '历史提交，未记录提交人',
    time: submit?.createdTime ?? round.submittedTime ?? undefined
  })

  if (withdraw) {
    steps.push({
      key: 'withdraw',
      label: '撤回提交',
      icon: Undo2,
      state: 'cancelled',
      result: '已撤回',
      actor: withdraw.actorName || undefined,
      time: withdraw.createdTime ?? undefined
    })
    return steps
  }

  if (round.policy === 'DIRECT' || direct) {
    steps.push({
      key: 'direct',
      label: '免审发布',
      icon: Rocket,
      state: direct ? 'done' : 'pending',
      result: direct ? '已发布' : undefined,
      note: direct ? undefined : '等待免审发布',
      actor: direct?.actorName || undefined,
      time: direct?.createdTime ?? round.finishedTime ?? undefined
    })
    appendOffline(steps, offline)
    return steps
  }

  buildClaimStep(steps, round, records)

  if (round.policy === 'DOUBLE') {
    buildDoubleSteps(steps, round, records)
  } else {
    buildSingleSteps(steps, round, records)
  }
  steps.push(endStep(round))
  appendOffline(steps, offline)
  return steps
}

function buildClaimStep(steps: FlowStep[], round: ReviewHistory, records: ReviewRecord[]) {
  const trail = records.filter(item => TRAIL_ACTIONS.has(item.action))
  const first = trail[0]
  if (first || round.assigneeName) {
    steps.push({
      key: 'claim',
      label: '认领',
      icon: UserCheck,
      state: 'done',
      actor: first?.actorName || round.assigneeName || undefined,
      note: first ? first.actionLabel : '已认领',
      time: first?.createdTime ?? undefined
    })
    return
  }
  if (round.status === 'PENDING') {
    steps.push({key: 'claim', label: '认领', icon: UserCheck, state: 'current', note: '待认领'})
    return
  }
  steps.push({key: 'claim', label: '认领', icon: UserCheck, state: 'skipped', note: '未记录'})
}

function buildSingleSteps(steps: FlowStep[], round: ReviewHistory, records: ReviewRecord[]) {
  const approve = records.filter(item => item.action === 'APPROVE').at(-1)
  const reject = records.filter(item => item.action === 'REJECT').at(-1)
  if (approve) {
    steps.push({
      key: 'review',
      label: '审核',
      icon: ClipboardCheck,
      state: 'done',
      result: '通过',
      actor: approve.actorName || undefined,
      time: approve.createdTime ?? undefined
    })
    return
  }
  if (reject) {
    steps.push({
      key: 'review',
      label: '审核',
      icon: ClipboardCheck,
      state: 'rejected',
      result: '不通过',
      actor: reject.actorName || undefined,
      time: reject.createdTime ?? undefined
    })
    return
  }
  const reviewing = round.status === 'IN_REVIEW'
  steps.push({
    key: 'review',
    label: '审核',
    icon: ClipboardCheck,
    state: reviewing ? 'current' : 'pending',
    note: reviewing ? '审核中' : '待审核',
    actor: reviewing ? round.assigneeName || undefined : undefined
  })
}

function buildDoubleSteps(steps: FlowStep[], round: ReviewHistory, records: ReviewRecord[]) {
  const approvals = records.filter(item => item.action === 'APPROVE')
  const rejects = records.filter(item => item.action === 'REJECT')
  const firstApprove = approvals.find(item => item.stage === 'FIRST')
  const finalApprove = approvals.find(item => item.stage === 'FINAL')
  let firstReject = rejects.find(item => item.stage === 'FIRST')
  let finalReject = rejects.find(item => item.stage === 'FINAL')
  // 兼容未记录阶段的历史退回：未出现初审通过时按初审退回处理，否则按终审退回处理。
  if (rejects.length && !firstReject && !finalReject) {
    const only = rejects.at(-1)
    if (firstApprove) {
      finalReject = only
    } else {
      firstReject = only
    }
  }

  const passedFirst = Boolean(firstApprove || finalApprove || finalReject || firstReject)
  if (firstReject && !firstApprove) {
    steps.push({
      key: 'first',
      label: '初审',
      icon: ClipboardCheck,
      state: 'rejected',
      result: '不通过',
      actor: firstReject.actorName || undefined,
      time: firstReject.createdTime ?? undefined
    })
    return
  }
  if (firstApprove || passedFirst) {
    steps.push({
      key: 'first',
      label: '初审',
      icon: ClipboardCheck,
      state: 'done',
      result: '通过',
      actor: firstApprove?.actorName || undefined,
      time: firstApprove?.createdTime ?? undefined,
      note: firstApprove ? undefined : '初审已通过'
    })
  } else if (round.status === 'IN_REVIEW' && round.stage === 'FIRST') {
    steps.push({
      key: 'first',
      label: '初审',
      icon: ClipboardCheck,
      state: 'current',
      note: '初审中',
      actor: round.assigneeName || undefined
    })
  } else {
    steps.push({key: 'first', label: '初审', icon: ClipboardCheck, state: 'pending', note: '待初审'})
  }

  if (finalReject) {
    steps.push({
      key: 'final',
      label: '终审',
      icon: ShieldCheck,
      state: 'rejected',
      result: '不通过',
      actor: finalReject.actorName || undefined,
      time: finalReject.createdTime ?? undefined
    })
    return
  }
  if (finalApprove || round.status === 'APPROVED') {
    steps.push({
      key: 'final',
      label: '终审',
      icon: ShieldCheck,
      state: 'done',
      result: '通过',
      actor: finalApprove?.actorName || undefined,
      time: finalApprove?.createdTime ?? undefined
    })
    return
  }
  if (round.status === 'WAITING_FINAL') {
    steps.push({
      key: 'final',
      label: '终审',
      icon: ShieldCheck,
      state: 'current',
      note: round.assigneeName ? '终审中' : '待认领终审',
      actor: round.assigneeName || undefined
    })
    return
  }
  if (round.status === 'IN_REVIEW' && round.stage === 'FINAL') {
    steps.push({
      key: 'final',
      label: '终审',
      icon: ShieldCheck,
      state: 'current',
      note: '终审中',
      actor: round.assigneeName || undefined
    })
    return
  }
  if (round.status === 'REJECTED') {
    steps.push({key: 'final', label: '终审', icon: ShieldCheck, state: 'skipped', note: '未进入终审'})
    return
  }
  steps.push({key: 'final', label: '终审', icon: ShieldCheck, state: 'pending', note: '待终审'})
}

function endStep(round: ReviewHistory): FlowStep {
  if (round.status === 'APPROVED') {
    return {
      key: 'end',
      label: '发布',
      icon: Rocket,
      state: 'done',
      result: '已发布',
      time: round.finishedTime ?? undefined
    }
  }
  if (round.status === 'REJECTED') {
    return {
      key: 'end',
      label: '退回修改',
      icon: XCircle,
      state: 'rejected',
      result: '已退回',
      time: round.finishedTime ?? undefined
    }
  }
  if (round.status === 'CANCELLED') {
    return {
      key: 'end',
      label: '已取消',
      icon: Circle,
      state: 'cancelled',
      time: round.finishedTime ?? undefined
    }
  }
  return {
    key: 'end',
    label: '发布',
    icon: Rocket,
    state: 'pending',
    note: round.policy === 'DOUBLE' ? '终审通过后自动发布' : '审核通过后自动发布'
  }
}

function appendOffline(steps: FlowStep[], offline: ReviewRecord | undefined) {
  if (!offline) {
    return
  }
  steps.push({
    key: 'offline',
    label: '课程下架',
    icon: Archive,
    state: 'cancelled',
    result: '已下架',
    actor: offline.actorName || undefined,
    time: offline.createdTime ?? undefined
  })
}

/** 任务最终结论文案：双审初审通过但尚未结束时补充说明当前阶段。 */
function roundOutcome(round: ReviewHistory): string {
  const meta = taskStatusMeta(round.status)
  if (round.status === 'WAITING_FINAL') {
    return '初审已通过，等待终审'
  }
  if (round.status === 'PENDING' || round.status === 'IN_REVIEW') {
    return `${meta.label}中`
  }
  return meta.label
}

/** 取本轮提交人姓名：从提交动作记录中读取，历史接口不单独返回提交人字段。 */
function submitterName(round: ReviewHistory): string {
  const record = round.records.find(item => item.action === 'SUBMIT')
  return record?.actorName || '—'
}
</script>

<template>
  <div class="timeline">
    <div v-if="!rounds.length" class="timeline-empty">
      <p>该课程还没有审批流程</p>
      <small>提交审核、免审发布或下架后，这里会按轮次展示从提交到发布的完整路径。</small>
    </div>
    <ol v-else class="round-list">
      <li v-for="round in rounds" :key="round.taskId" class="round">
        <div class="round-head">
          <span class="round-no">第 {{ round.roundNo }} 轮</span>
          <span class="rv-tag plain">{{ policyLabel(round.policy) }}</span>
          <span class="rv-tag plain">{{ stageLabel(round.stage) }}</span>
          <span class="rv-tag" :class="'tone-' + taskStatusMeta(round.status).tone">
            {{ roundOutcome(round) }}
          </span>
          <span v-if="round.assigneeName" class="round-assignee">审核人 {{ round.assigneeName }}</span>
          <span class="round-meta">
            提交人 {{ submitterName(round) }} · 提交于 {{ formatDateTime(round.submittedTime) }}
            <template v-if="round.finishedTime"> · 结束于 {{ formatDateTime(round.finishedTime) }}</template>
          </span>
        </div>

        <div class="flow-scroll">
          <ol class="flow" :aria-label="`第 ${round.roundNo} 轮审批路径`">
            <template v-for="(step, index) in flowOf(round)" :key="step.key">
              <li class="flow-step" :class="'is-' + step.state">
                <span class="flow-dot">
                  <component :is="step.icon" :size="15" aria-hidden="true"/>
                </span>
                <strong class="flow-label">{{ step.label }}</strong>
                <span v-if="step.result" class="flow-result">{{ step.result }}</span>
                <small v-if="step.actor" class="flow-actor" :title="step.actor">{{ step.actor }}</small>
                <small v-if="step.note" class="flow-note">{{ step.note }}</small>
                <time v-if="step.time" class="flow-time">{{ formatDateTime(step.time) }}</time>
              </li>
              <li v-if="index < flowOf(round).length - 1" class="flow-link"
                  :class="'from-' + step.state" aria-hidden="true"></li>
            </template>
          </ol>
        </div>

        <div v-if="trailRecords(round).length" class="flow-trail">
          <span class="trail-title">认领与指派</span>
          <span v-for="record in trailRecords(round)" :key="record.recordId" class="trail-item">
            {{ record.actionLabel || record.action }} · {{ record.actorName || '系统' }} ·
            {{ formatDateTime(record.createdTime) }}
          </span>
        </div>

        <div v-if="detailRecords(round).length" class="record-list">
          <div v-for="record in detailRecords(round)" :key="record.recordId" class="record">
            <div class="record-head">
              <b>{{ record.actionLabel || record.action }}</b>
              <span v-if="record.action === 'APPROVE' || record.action === 'REJECT'"
                    class="record-stage">{{ stageLabel(record.stage) }}</span>
              <span class="record-actor">{{ record.actorName || '系统' }}</span>
              <time>{{ formatDateTime(record.createdTime) }}</time>
            </div>
            <div v-if="record.reasonCodes.length" class="record-tags">
              <span v-for="code in record.reasonCodes" :key="code" class="rv-tag plain tone-danger">
                {{ reasonCodeLabel(code) }}
              </span>
            </div>
            <p v-if="record.opinion" class="record-opinion">{{ record.opinion }}</p>
            <ul v-if="record.checklist.length" class="check-tags" aria-label="检查项结论">
              <li v-for="item in record.checklist" :key="item.code" class="check-item">
                <span class="check-tag" :class="'tone-' + checklistResultTone(item.result)">
                  <span class="check-name">{{ item.label || item.code }}</span>
                  <span class="check-state">{{ checklistResultLabel(item.result) }}</span>
                </span>
                <p v-if="item.note" class="check-note">{{ item.note }}</p>
              </li>
            </ul>
          </div>
        </div>
        <p v-else-if="!round.records.length" class="record-empty">本轮暂无动作记录</p>

        <div v-if="round.issues.length" class="issue-block">
          <span class="issue-title">本轮生成问题项 {{ round.issues.length }} 项</span>
          <ul class="issue-list">
            <li v-for="issue in round.issues" :key="issue.issueId" class="issue">
              <span class="rv-tag plain" :class="issue.severity === 'BLOCKER' ? 'tone-danger' : 'tone-warning'">
                {{ severityLabel(issue.severity) }}
              </span>
              <span class="issue-code">{{ issue.checkCodeLabel || issue.checkCode }}</span>
              <span class="issue-comment">{{ issue.comment }}</span>
              <span class="rv-tag" :class="'tone-' + issueStatusMeta(issue.status).tone">
                {{ issueStatusMeta(issue.status).label }}
              </span>
              <small v-if="issue.resolvedByName" class="issue-resolved">
                {{ issue.resolvedByName }} 于第 {{ issue.resolvedRoundNo }} 轮处理
              </small>
            </li>
          </ul>
        </div>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.timeline-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 34px 16px;
  text-align: center;
  color: var(--muted);
}

.timeline-empty p {
  font-size: 13.5px;
  color: #4f463f;
}

.round-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* 每轮审核是一张浅色卡片，左侧竖线标示轮次顺序。 */
.round {
  position: relative;
  padding: 14px 16px 14px 18px;
  border: 1px solid #f0e2d6;
  border-radius: 16px;
  background: #fffdfa;
}

.round::before {
  content: '';
  position: absolute;
  left: 0;
  top: 14px;
  bottom: 14px;
  width: 3px;
  border-radius: 3px;
  background: linear-gradient(#ffb27a, var(--accent));
}

.round-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
}

.round-no {
  font-size: 14px;
  font-weight: 650;
  color: #2b231e;
}

.round-assignee {
  font-size: 12px;
  color: #5d524b;
}

.round-meta {
  flex: 1 1 100%;
  font-size: 12px;
  color: #7a6b5f;
}

/* 横向审批流程图：节点 + 连接线，窄屏时横向滚动。 */
.flow-scroll {
  margin-top: 12px;
  overflow-x: auto;
  padding: 2px 2px 4px;
}

.flow {
  display: flex;
  align-items: flex-start;
  min-width: 560px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.flow-step {
  flex: 0 0 auto;
  width: 150px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 0 4px;
  text-align: center;
}

.flow-dot {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  margin-bottom: 4px;
  border: 1px solid #e7d8ca;
  border-radius: 50%;
  background: #fbf5ee;
  color: #9b8a7c;
}

.flow-label {
  font-size: 13px;
  font-weight: 600;
  color: #3f352e;
}

.flow-result {
  font-size: 12px;
  font-weight: 600;
  color: #6b5b4e;
}

.flow-actor {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  color: #5d524b;
}

.flow-note {
  font-size: 11.5px;
  color: #8d7d70;
}

.flow-time {
  font-size: 11px;
  color: #a0907f;
  white-space: nowrap;
}

.flow-link {
  flex: 1 1 26px;
  min-width: 18px;
  height: 2px;
  margin-top: 15px;
  border-radius: 2px;
  background: repeating-linear-gradient(90deg, #e3d3c4 0 5px, transparent 5px 10px);
}

.flow-link.from-done {
  background: linear-gradient(90deg, #d55a2a, #f0a173);
}

.flow-link.from-rejected {
  background: #d9a79c;
}

.flow-step.is-done .flow-dot {
  border-color: transparent;
  background: var(--action);
  color: #fff;
  box-shadow: 0 4px 10px #b9391333;
}

.flow-step.is-done .flow-result {
  color: #1c7a4a;
}

.flow-step.is-current .flow-dot {
  border-color: var(--accent);
  background: #fff2e3;
  color: var(--brand);
  box-shadow: 0 0 0 4px #ff6b351f;
}

.flow-step.is-current .flow-label,
.flow-step.is-current .flow-result,
.flow-step.is-current .flow-note {
  color: var(--brand);
}

.flow-step.is-rejected .flow-dot {
  border-color: transparent;
  background: #c0392b;
  color: #fff;
}

.flow-step.is-rejected .flow-label,
.flow-step.is-rejected .flow-result {
  color: #a32a1c;
}

.flow-step.is-cancelled .flow-dot {
  border-style: dashed;
  background: #f4efe9;
  color: #8d7d70;
}

.flow-step.is-cancelled .flow-result {
  color: #7a6b5f;
}

.flow-step.is-pending .flow-dot,
.flow-step.is-skipped .flow-dot {
  border-style: dashed;
}

.flow-step.is-pending .flow-label {
  color: #7a6b5f;
}

.flow-step.is-skipped {
  opacity: .62;
}

.flow-trail {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px 8px;
  margin-top: 10px;
  font-size: 12px;
  color: #6b5446;
}

.trail-title {
  font-weight: 600;
}

.trail-item {
  padding: 2px 9px;
  border-radius: 999px;
  background: #f7efe6;
  color: #6b5446;
}

.record-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.record {
  padding: 10px 12px;
  border-radius: 12px;
  background: #fff6ee;
  border: 1px solid #f6e7da;
}

.record-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  font-size: 12.5px;
  color: #4f463f;
}

.record-head b {
  font-weight: 600;
  color: #2b231e;
}

.record-stage {
  padding: 1px 7px;
  border-radius: 8px;
  background: #ffe9d5;
  color: #9a4a12;
  font-size: 11px;
}

.record-actor {
  color: #4f463f;
}

.record-head time {
  margin-left: auto;
  color: #8d7d70;
  font-size: 11.5px;
  white-space: nowrap;
}

.record-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 6px;
}

.record-tags .rv-tag {
  font-size: 11.5px;
  padding: 2px 8px;
  white-space: normal;
  text-align: left;
}

.record-opinion {
  margin: 6px 0 0;
  padding: 8px 10px;
  border-radius: 10px;
  background: #fff;
  border: 1px dashed #ead6c6;
  font-size: 12.5px;
  line-height: 1.65;
  color: #3f352e;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

/* 检查项结论以胶囊标签竖向排列：每项一枚标签，结果用颜色区分，不再使用表格分隔线。 */
.check-tags {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.check-item {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  max-width: 100%;
}

.check-tag {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  padding: 4px 12px;
  border: 1px solid rgba(255, 255, 255, .78);
  border-radius: 999px;
  background: radial-gradient(120% 140% at 12% 0%, rgba(255, 255, 255, .9), rgba(255, 255, 255, 0) 56%),
  linear-gradient(135deg, rgba(255, 251, 246, .8), rgba(243, 233, 223, .52));
  -webkit-backdrop-filter: blur(14px) saturate(170%);
  backdrop-filter: blur(14px) saturate(170%);
  box-shadow: 0 4px 12px rgba(72, 42, 20, .1),
  0 1px 3px rgba(72, 42, 20, .06),
  inset 0 1px 0 rgba(255, 255, 255, .95),
  inset 0 -1px 0 rgba(255, 255, 255, .4);
  color: #4a3d34;
  font-size: 12px;
  line-height: 1.5;
  overflow: hidden;
}

/* 玻璃表面的斜向高光。 */
.check-tag::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(115deg, rgba(255, 255, 255, .55) 0%, rgba(255, 255, 255, 0) 36%,
  rgba(255, 255, 255, .18) 58%, rgba(255, 255, 255, 0) 76%);
  pointer-events: none;
}

.check-tag > * {
  position: relative;
}

.check-tag.tone-success {
  border-color: rgba(255, 255, 255, .82);
  background: radial-gradient(120% 140% at 12% 0%, rgba(255, 255, 255, .94), rgba(255, 255, 255, 0) 58%),
  linear-gradient(135deg, rgba(224, 255, 241, .84), rgba(183, 239, 218, .55));
  color: #075f50;
  box-shadow: 0 4px 12px rgba(7, 95, 80, .13),
  0 1px 3px rgba(7, 95, 80, .07),
  inset 0 1px 0 rgba(255, 255, 255, .96),
  inset 0 -1px 0 rgba(255, 255, 255, .45);
}

.check-tag.tone-danger {
  border-color: rgba(255, 255, 255, .82);
  background: radial-gradient(120% 140% at 12% 0%, rgba(255, 255, 255, .92), rgba(255, 255, 255, 0) 58%),
  linear-gradient(135deg, rgba(255, 232, 226, .86), rgba(255, 204, 195, .55));
  color: #a3341f;
  box-shadow: 0 4px 12px rgba(163, 52, 31, .13),
  0 1px 3px rgba(163, 52, 31, .07),
  inset 0 1px 0 rgba(255, 255, 255, .96),
  inset 0 -1px 0 rgba(255, 255, 255, .45);
}

.check-tag.tone-neutral {
  background: radial-gradient(120% 140% at 12% 0%, rgba(255, 255, 255, .9), rgba(255, 255, 255, 0) 56%),
  linear-gradient(135deg, rgba(246, 242, 238, .84), rgba(224, 215, 207, .55));
  color: #5b534c;
}

.check-name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.check-state {
  flex: none;
  font-weight: 600;
}

.check-state::before {
  content: '';
  display: inline-block;
  width: 1px;
  height: 10px;
  margin-right: 6px;
  vertical-align: -1px;
  background: currentColor;
  opacity: .28;
}

.check-note {
  margin: 0;
  padding-left: 12px;
  font-size: 11.5px;
  line-height: 1.55;
  color: #8a7464;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.record-empty {
  margin: 10px 0 0;
  font-size: 12.5px;
  color: var(--muted);
}

.issue-block {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed #eddfd2;
}

.issue-title {
  font-size: 12px;
  font-weight: 600;
  color: #6b5446;
}

.issue-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}

.issue {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px 8px;
  font-size: 12.5px;
}

.issue-code {
  color: #4f463f;
  font-weight: 500;
}

.issue-comment {
  flex: 1 1 200px;
  min-width: 0;
  color: #3f352e;
  overflow-wrap: anywhere;
}

.issue-resolved {
  flex: 1 1 100%;
  color: #8d7d70;
  font-size: 11.5px;
}
</style>
