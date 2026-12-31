<script setup lang="ts">
import {onMounted, ref, watch} from 'vue'
import {dataMotion} from './preferences'

const props = defineProps<{ value: number; delay?: number }>()
const displayed = ref(props.value)

onMounted(() => {
  watch(() => props.value, (target, previous, cleanup) => {
    const from = previous === undefined ? 0 : displayed.value
    if (!dataMotion.value || target === from) {
      displayed.value = target
      return
    }
    displayed.value = from
    const start = performance.now() + (previous === undefined ? props.delay ?? 340 : 0)
    let frame: number

    function tick(now: number) {
      const t = Math.min(1, Math.max(0, (now - start) / 1050))
      displayed.value = Math.round(from + (target - from) * (1 - (1 - t) ** 2))
      if (t < 1) frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    cleanup(() => cancelAnimationFrame(frame))
  }, {immediate: true})
})
</script>

<template>
  <span class="counter"><span aria-hidden="true">{{ displayed }}</span><span class="target">{{ value }}</span></span>
</template>

<style scoped>
.counter {
  display: inline-grid;
  font-variant-numeric: tabular-nums;
}

.counter > span {
  grid-area: 1 / 1;
}

.target {
  opacity: 0;
}
</style>
