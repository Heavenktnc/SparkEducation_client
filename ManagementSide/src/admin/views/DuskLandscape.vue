<template>
  <svg viewBox="0 0 800 800" aria-hidden="true">
    <defs>
      <clipPath id="disc">
        <circle cx="400" cy="400" r="341"/>
      </clipPath>
      <linearGradient id="sky" x2=".18" y2="1">
        <stop stop-color="#d53012"/>
        <stop offset=".33" stop-color="#f86032"/>
        <stop offset=".65" stop-color="#ffba76"/>
        <stop offset="1" stop-color="#ffecd4"/>
      </linearGradient>
      <linearGradient id="lake" x2="0" y2="1">
        <stop stop-color="#ffdc9c"/>
        <stop offset="1" stop-color="#ea6038"/>
      </linearGradient>
      <linearGradient id="peak" x2=".15" y2="1">
        <stop stop-color="#421f25"/>
        <stop offset="1" stop-color="#9c3a25"/>
      </linearGradient>
      <filter id="paper" x="0" y="0" width="100%" height="100%">
        <feTurbulence baseFrequency=".61" numOctaves="3" stitchTiles="stitch"/>
        <feColorMatrix type="saturate" values="0"/>
      </filter>
      <filter id="ridge" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency=".05 .015" numOctaves="4" result="rough"/>
        <feDisplacementMap in="SourceGraphic" in2="rough" scale="28" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>

    <circle cx="400" cy="400" r="369" fill="none" stroke="#ac6240" stroke-opacity=".38" stroke-width=".8"/>
    <g clip-path="url(#disc)">
      <path d="M0 0H800V800H0Z" fill="url(#sky)"/>
      <circle cx="332" cy="345" r="135" fill="#ffedcb"/>
      <g filter="url(#ridge)">
        <path fill="#ed8250" d="M0 335 155 403 234 385 295 415 394 375 468 396 525 356 605 330 800 258V580H0Z"/>
        <path fill="#d95128" d="M0 262 130 336 192 350 275 415 316 433 396 426 467 412 531 389 641 308 800 240V570H0Z"/>
        <path fill="#ae341f"
              d="M0 291 66 336 138 385 198 401 276 444 341 452 418 439 480 428 566 382 651 362 800 291V568H0Z"/>
        <path fill="url(#peak)"
              d="M0 316 82 365 145 422 240 447 313 476 356 482 468 444 527 438 634 387 710 322 800 297V570H0Z"/>
      </g>
      <path fill="url(#lake)" d="M0 485H800V800H0Z"/>
      <g class="ripples" fill="none" stroke="#fff2c7">
        <path v-for="n in 62" :key="n" :d="`M${313 + Math.sin(n*31)*n} ${486+n*2.7}h${14+n%11*5}`"
              :stroke-opacity="1-n/70" :stroke-width="n%3+.3"/>
      </g>
      <path fill="#582224"
            d="M0 330 144 435 217 455 284 479 322 485 0 496Z M800 339 669 406 581 449 492 473 363 485 800 497Z"/>
      <path fill="#361e21" d="M0 385 129 456 168 484 242 502 268 511 0 521Z M800 362 696 399 577 481 440 506 800 524Z"/>
      <path fill="#271e21"
            d="M0 416 159 513 296 557 0 576V829H800V413L634 471 580 513 454 550 390 561 620 571 500 602 420 612 199 636 41 578 0 563Z"/>
      <path fill="#191b1e" d="M0 493 72 505 150 549 218 559 317 612 394 629 542 642 643 587 800 499V800H0Z"/>
      <path filter="url(#paper)" opacity=".52" style="mix-blend-mode:overlay" d="M0 0H800V800H0Z"/>
    </g>

    <path class="trail" d="M40 498C24 241 310 124 538 139" pathLength="1" fill="none" stroke="#fff2d3"
          stroke-width="1.6"/>
    <g class="flight">
      <g transform="translate(538 139) rotate(12) scale(1.28)">
        <path fill="#fff9ec" d="M-51-4 46-30-17 6Z"/>
        <path fill="#dfa082" d="M-17 6 46-30-13 27Z"/>
        <path fill="#93362a" d="M-13 27 1 12-10 9Z"/>
        <path fill="#ffe3c4" d="M-10 9 46-30 7 26Z"/>
      </g>
    </g>
    <circle cx="60" cy="257" r="6" fill="#d84222"/>
  </svg>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .flight {
    offset-path: path("M40 498C24 241 310 124 538 139");
    offset-rotate: 0deg;
    offset-anchor: 538px 139px;
    offset-distance: 100%;
    animation: flight 1.85s cubic-bezier(.22, .68, .26, 1) both;
  }

  .trail {
    stroke-dasharray: 1;
    animation: draw 1.85s cubic-bezier(.22, .68, .26, 1) both;
  }

  .ripples {
    animation: tide 5s ease-in-out infinite alternate;
  }

  @keyframes flight {
    from {
      offset-distance: 0%;
      opacity: 0;
    }
    22% {
      opacity: 1;
    }
  }
  @keyframes draw {
    from {
      stroke-dashoffset: 1;
    }
  }
  @keyframes tide {
    to {
      transform: translateX(10px);
      opacity: .6;
    }
  }
}
</style>
