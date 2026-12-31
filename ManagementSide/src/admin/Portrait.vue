<script setup lang="ts">
defineProps<{ index: number; color: string }>()
</script>

<template>
  <svg class="portrait" viewBox="0 0 60 60" aria-hidden="true">
    <rect width="60" height="60" :fill="color"/>
    <g :transform="index % 2 ? 'translate(60 0) scale(-1 1)' : undefined">
      <path v-if="index % 3 === 0 || index === 4" fill="#322226" d="M9 51Q13 40 13 25C13 1 46 0 47 24Q47 41 54 51Z"/>
      <circle v-if="index === 4" cx="21" cy="12" r="10" fill="#322226"/>
      <path :fill="['#62362e','#222738','#fff0d9','#26574d','#9c3536','#352e46'][index % 6]"
            d="M6 61Q8 44 29 44T54 61Z"/>
      <path fill="#efab7f" d="M24 36H36V46Q30 52 24 46Z"/>
      <path fill="#ffd0a2" d="M17 26Q15 11 30 11T44 27Q44 43 32 43Q20 42 19 34Q12 33 15 27Z"/>
      <path fill="#322226"
            :d="index % 2 ? 'M17 29Q9 19 17 14Q16 7 26 9Q33 2 40 9Q53 10 44 23L36 18Q26 24 21 21L20 29Z' : 'M17 29Q10 9 29 8Q46 6 46 26L34 16Q31 23 21 24L20 29Z'"/>
      <g fill="#342127">
        <circle cx="28" cy="28" r="1.3"/>
        <circle cx="39" cy="28" r="1.3"/>
      </g>
      <g fill="none" stroke="#47252b" stroke-width="1.2" stroke-linecap="round">
        <path d="M30 36Q33 38 36 35"/>
        <g v-if="index === 1 || index === 2 || index === 5">
          <circle cx="27" cy="28" r="5"/>
          <circle cx="40" cy="28" r="5"/>
          <path d="M32 27h3M22 27l-5-1"/>
        </g>
      </g>
    </g>
  </svg>
</template>
