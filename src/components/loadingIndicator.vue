<template>
  <span class="loading-indicator" :class="{ contained, moving }" :role="label ? 'status' : undefined"
    :aria-label="label || undefined" :aria-hidden="label ? undefined : 'true'">
    <svg class="loading-indicator-shape" viewBox="0 0 32 32" focusable="false" aria-hidden="true">
      <g class="loading-indicator-orbit">
        <g>
          <path :d="shape" fill="currentColor">
            <animate v-if="moving" attributeName="d" dur="4.55s" repeatCount="indefinite"
              calcMode="spline" :keyTimes="shapeTimes" :values="sequence" :keySplines="easeShapes" />
          </path>
          <animateTransform v-if="moving" attributeName="transform" type="rotate" dur="2.6s"
            repeatCount="indefinite" calcMode="spline" keyTimes="0;0.25;0.5;0.75;1" :keySplines="easeRotation"
            values="0 16 16;90 16 16;180 16 16;270 16 16;360 16 16" />
        </g>
      </g>
    </svg>
  </span>
</template>

<script>
import { loadingOutlines } from "../helpers/loadingShapes.mjs";

// Each shape hands off at zero velocity; the outer orbit keeps moving continuously.
const easing = "0.28 0 0.24 1";
const motionPreference = "(prefers-reduced-motion: reduce)";

export default {
  props: { label: { type: String, default: "" }, contained: Boolean },
  data() {
    return {
      moving: false,
      shape: loadingOutlines[0],
      sequence: [...loadingOutlines, loadingOutlines[0]].join(";"),
      shapeTimes: Array.from({ length: 8 }, (_, index) => index / 7).join(";"),
      easeShapes: Array(7).fill(easing).join(";"),
      easeRotation: Array(4).fill(easing).join(";"),
    };
  },
  mounted() {
    this.preference = window.matchMedia(motionPreference);
    this.preference.addEventListener?.("change", this.updateMotion);
    document.addEventListener("visibilitychange", this.updateMotion);
    this.updateMotion();
  },
  beforeUnmount() {
    this.preference?.removeEventListener?.("change", this.updateMotion);
    document.removeEventListener("visibilitychange", this.updateMotion);
  },
  methods: {
    updateMotion() { this.moving = !this.preference.matches && !document.hidden; },
  },
};
</script>

<style scoped>
.loading-indicator {
  display: inline-grid; place-items: center; vertical-align: middle; flex: none;
  color: var(--week-primary, #315e79); inline-size: 32px; block-size: 32px;
}
.loading-indicator.contained {
  inline-size: 40px; block-size: 40px; border-radius: 50%;
  color: var(--week-onPetal, #204660); background: var(--week-petal, #dcebf4);
}
.loading-indicator-shape { display: block; width: 32px; height: 32px; }
.loading-indicator-orbit { transform-box: view-box; transform-origin: 50% 50%; }
.loading-indicator.moving .loading-indicator-orbit { animation: loading-orbit 4.666s linear infinite; }
@keyframes loading-orbit { to { transform: rotate(1turn); } }
@media (prefers-reduced-motion: reduce) { .loading-indicator.moving .loading-indicator-orbit { animation: none; } }
</style>
