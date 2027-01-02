<script setup lang="ts">
import {useRoute} from 'vue-router'
import {ShoppingBag} from 'lucide-vue-next'

const route = useRoute()
</script>

<template>
  <section>
    <div class="overview"><h1>{{ route.meta.title }}</h1></div>
    <div class="pane empty">
      <ShoppingBag :size="36"/>
      <p>订单列表尚未接入</p>
    </div>
  </section>
</template>

<style scoped>
.pane.empty {
  padding-block: 12vh;
}
</style>
