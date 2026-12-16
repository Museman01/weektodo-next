<template>
  <div class="modal fade" id="welcomeModal" tabindex="-1" aria-hidden="true" :aria-label="$t('welcome.welcome')" data-bs-backdrop="static" data-bs-keyboard="false" >
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-body pb-2">
          <p class="welcome-step-counter small mb-0" aria-live="polite">{{ $t("welcome.step", { current: currentStep, total: totalSteps }) }}</p>
          <ul class="nav nav-tabs d-none" id="myTab" role="tablist">
            <li class="nav-item" role="presentation">
              <button class="nav-link active" data-bs-toggle="tab" data-bs-target="#welcome-1" id="welcome-1-tab"
                      role="tab">1
              </button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" data-bs-toggle="tab" data-bs-target="#welcome-2" id="welcome-2-tab"
                      role="tab">2
              </button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" data-bs-toggle="tab" data-bs-target="#welcome-2-1" id="welcome-2-1-tab"
                      role="tab">2-1
              </button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" data-bs-toggle="tab" data-bs-target="#welcome-3" id="welcome-3-tab"
                      role="tab">3
              </button>
            </li>
            <li class="nav-item" role="presentation">
              <button class="nav-link" data-bs-toggle="tab" data-bs-target="#welcome-4" id="welcome-4-tab"
                      role="tab">4
              </button>
            </li>
          </ul>
          <div class="tab-content welcome-step-pages" id="nav-tabContent">
            <div class="tab-pane fade show active" id="welcome-1">
              <language-view></language-view>
            </div>
            <div class="tab-pane fade" id="welcome-2">
              <theme-view></theme-view>
            </div>
              <div class="tab-pane fade" id="welcome-2-1">
              <app-view></app-view>
            </div>
            <div class="tab-pane fade" id="welcome-3">
              <backup-view></backup-view>
            </div>
            <div class="tab-pane fade" id="welcome-4">
              <done-view></done-view>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
    import isElectron from "is-electron";
    import LanguageView from "./welcome/languageView";
    import ThemeView from "./welcome/themeView";
    import doneView from "./welcome/doneView";
    import backupView from "./welcome/privacityView";
    import appView from "./welcome/appView";

    export default {
        name: "welcomeModal",
        components: {
            LanguageView,
            ThemeView,
            doneView,
            backupView,
            appView
        },
        data() {
            return { currentStep: 1, desktop: isElectron() };
        },
        computed: {
            totalSteps() { return this.desktop ? 5 : 4; }
        },
        mounted() {
            this.$el.addEventListener("shown.bs.tab", this.onStep);
        },
        beforeUnmount() {
            this.$el.removeEventListener("shown.bs.tab", this.onStep);
        },
        methods: {
            onStep(event) {
                const order = this.desktop ? ["1", "2", "2-1", "3", "4"] : ["1", "2", "3", "4"];
                const id = event.target.id;
                const index = order.findIndex((step) => id === "welcome-" + step + "-tab");
                if (index >= 0) this.currentStep = index + 1;
            }
        }
    }
</script>

<style>
#welcomeModal .modal-dialog { max-width: 550px; }
#app-container #welcomeModal .tab-pane.active.show { animation: none; }
/* Fade only the step's content, not the fixed wizard sheet or navigation. */
@keyframes welcome-content-in {
  from { opacity: .78; }
  to { opacity: 1; }
}
@media (prefers-reduced-motion: no-preference) {
  #welcomeModal .tab-pane.active.show > .welcome-step-content {
    animation: welcome-content-in 160ms var(--settings-curve) both;
  }
}
@media (prefers-reduced-transparency: no-preference) {
  #app-container[data-week-background="glassClear"] #welcomeModal .modal-content {
    background: color-mix(in srgb, var(--week-surface) 50%, transparent);
    -webkit-backdrop-filter: blur(3px);
    backdrop-filter: blur(3px);
  }
}

#welcomeModal .modal-content {
  block-size: min(386px, calc(100vh - var(--bs-modal-margin, 0.5rem) * 2));
  block-size: min(386px, calc(100dvh - var(--bs-modal-margin, 0.5rem) * 2));
  overflow: clip;
  padding: 0; border: 1px solid var(--settings-stroke); border-radius: var(--settings-radius);
  background: var(--settings-sheet); color: var(--settings-ink);
}
#welcomeModal .modal-body {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-block-size: 0;
  gap: 1rem;
  padding: 18px var(--settings-gutter) 16px !important;
}
#welcomeModal .welcome-step-counter { flex: none; color: var(--settings-muted); font-size: 13px; }
#welcomeModal .welcome-step-content h4 { font-size: 24px; font-weight: 700; margin: 0 0 12px; }
#welcomeModal .welcome-note { font-size: 13px; color: var(--settings-muted); margin: 7px 2px; }
#welcomeModal .welcome-control + .welcome-control, #welcomeModal .welcome-styles + .welcome-control { margin-top: 8px; }
#welcomeModal .settings-card input:not([type="radio"]), #welcomeModal .settings-card select {
  background-color: var(--settings-sheet); color: var(--settings-ink); border-color: var(--settings-stroke);
  border-radius: 12px; min-height: 44px;
}
#app-container #welcomeModal :is(button, select):focus-visible {
  outline: 2px solid var(--settings-accent); outline-offset: -2px;
}
#welcomeModal .welcome-step-pages { flex: 1; min-block-size: 0; position: relative; overflow: clip; }
#welcomeModal .tab-pane.active {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-rows: minmax(0, 1fr) 51px;
}
#welcomeModal .tab-pane.active > :first-child {
  min-block-size: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}
#welcomeModal .btn-footer {
  flex: none;
  gap: .5rem;
  margin-top: auto !important;
  padding-top: .75rem;
  border-top: 1px solid var(--settings-stroke);
  block-size: 51px;
}
#app-container #welcomeModal .btn-footer > .btn {
  flex: 1 1 0 !important; min-width: 0; min-height: 38px;
  padding-inline: .45rem; font-size: clamp(.82rem, 3.6vw, .9rem); font-weight: 650; white-space: nowrap;
  border: 1px solid var(--settings-stroke) !important; border-radius: 12px;
  background: var(--settings-row); color: var(--settings-ink);
}
#app-container #welcomeModal .btn-footer > .btn:last-child {
  color: var(--settings-on-accent); background: var(--settings-accent);
  border-color: var(--settings-accent) !important;
}
#app-container #welcomeModal .btn-footer > .btn:not(:last-child):hover {
  color: var(--settings-on-tint); background: var(--settings-tint);
}
#app-container #welcomeModal .btn-footer > .btn:last-child:focus-visible { outline-color: var(--settings-on-accent); }
</style>
