<template>
  <svg class="plane" viewBox="0 0 510 300" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="paper" x1=".25" y1="0" x2=".75" y2="1">
        <stop stop-color="#ff9e65"/>
        <stop offset="1" stop-color="#ed4937"/>
      </linearGradient>
      <linearGradient id="fold" x1=".8" y1="0" x2=".2" y2="1">
        <stop stop-color="#ff7850"/>
        <stop offset="1" stop-color="#d33225"/>
      </linearGradient>
    </defs>
    <circle cx="295" cy="158" r="125" fill="#ffdfcc" opacity=".52"/>
    <circle cx="295" cy="158" r="105" stroke="white" stroke-opacity=".7"/>
    <path d="M4 232C115 305 209 179 136 177C79 176 137 282 241 201" stroke="#dc6350" stroke-width="2"
          stroke-dasharray="6 6"/>
    <g transform="rotate(-8 295 146)">
      <path fill="url(#paper)" d="M127 100 453 53 241 156Z"/>
      <path fill="#af2d28" d="M241 156 453 53 252 231Z"/>
      <path fill="#f69b76" d="M252 231 272 163 453 53Z"/>
      <path fill="url(#fold)" d="M272 163 453 53 377 244Z"/>
      <path stroke="#ffbc9a" stroke-width="2" d="M127 100 453 53 272 163"/>
    </g>
    <path d="m135 67 4 12 12 4-12 4-4 12-4-12-12-4 12-4Zm300 128 5 15 15 5-15 5-5 15-5-15-15-5 15-5Z" fill="#ef7950"/>
    <path d="m222 28 3 10 10 3-10 3-3 10-3-10-10-3 10-3Z" fill="#e04a39"/>
    <circle cx="469" cy="127" r="5" fill="#eca572"/>
    <circle cx="99" cy="144" r="4" fill="#f7b88a"/>
  </svg>
</template>
