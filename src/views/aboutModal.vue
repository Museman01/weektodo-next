<template>
  <div class="modal fade" id="aboutModal" ref="aboutDialog" tabindex="-1" aria-labelledby="about-modal-title" aria-hidden="true"
    :data-about-layout-zoomed="desktopZoom > 1.01 ? 'true' : undefined" :style="{ '--about-layout-zoom': desktopZoom }">
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <div class="modal-header about-header">
          <h5 class="modal-title" id="about-modal-title">{{ $t("about.about") }}</h5>
          <button type="button" class="close-modal about-close" @click="closeAbout" :aria-label="$t('phone.close')">
            <i class="bi-x-lg" aria-hidden="true"></i>
          </button>
        </div>
        <div class="modal-body about-body">
          <div class="about-brand">
            <div class="about-lockup">
              <img class="about-logo" src="/img/logo-color.svg" alt="" width="42" height="42">
              <strong>WeekToDo Next</strong>
            </div>
            <p class="about-version">{{ $t("about.version") }} {{ version }}</p>
          </div>

          <details ref="acknowledgments" class="about-credits">
            <summary>
              <span>{{ $t("about.specialThanks") }}</span>
              <i class="bi-chevron-down" aria-hidden="true"></i>
            </summary>
            <div class="about-credits-body">
              <a class="about-author" href="https://manuelernestog.github.io" rel="noopener noreferrer" target="_blank">
                <img src="/Avatar.webp" alt="" width="44" height="44">
                <span><strong>Manuel Ernesto García</strong>
                  <small>{{ $t("about.originalDeveloper") }}</small></span>
              </a>
              <p>{{ $t("about.origins") }}</p>
              <nav :aria-label="$t('about.specialThanks')" class="about-links">
                <a href="https://github.com/manuelernestog/weektodo" rel="noopener noreferrer" target="_blank">{{ $t("about.originalRepository") }}</a>
                <a href="https://github.com/manuelernestog/weektodo/graphs/contributors" rel="noopener noreferrer" target="_blank">{{ $t("about.contributors") }}</a>
                <a href="https://weektodo.me" rel="noopener noreferrer" target="_blank">{{ $t("about.originalWebsite") }}</a>
              </nav>
            </div>
          </details>

          <div class="about-license">
            <a :href="licenseUrl" target="_blank" rel="noopener noreferrer">{{ $t("about.license") }} · GPL-3.0</a>
            <a :href="fontLicenseUrl" target="_blank" rel="noopener noreferrer">{{ $t("about.fontLicense") }}</a>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import versionJson from "../../public/version.json";
import { requestModalClose, cancelPendingModalClose } from "../helpers/modalClose.js";

export default {
  name: "aboutModal",
  props: { desktopZoom: { type: Number, default: 1 } },
  data() {
    return { version: versionJson.version, licenseUrl: process.env.BASE_URL + "LICENSE.txt", fontLicenseUrl: process.env.BASE_URL + "fonts/Planner-Font-Credits.txt" };
  },
  mounted() { this.$refs.aboutDialog.addEventListener("hidden.bs.modal", this.collapseCredits); },
  beforeUnmount() {
    cancelPendingModalClose(this.$refs.aboutDialog);
    this.$refs.aboutDialog.removeEventListener("hidden.bs.modal", this.collapseCredits);
  },
  methods: {
    closeAbout() { requestModalClose(this.$refs.aboutDialog); },
    collapseCredits() { this.$refs.acknowledgments.open = false; },
  },
};
</script>

<style scoped>
.modal-dialog { max-width: min(390px, calc(100vw - 22px)); margin-inline: auto; }
.about-header { padding: 13px 17px; }
/* Keep the close header stationary when credits expand in a zoomed window. */
[data-about-layout-zoomed="true"] { --dialog-offset: 0px; }
[data-about-layout-zoomed="true"] .modal-dialog {
  max-width: min(390px, calc(100vw / var(--about-layout-zoom) - 24px));
  min-height: calc(100dvh / var(--about-layout-zoom) - 24px);
  margin: 12px auto;
}
[data-about-layout-zoomed="true"] .modal-content {
  max-height: calc(100dvh / var(--about-layout-zoom) - 24px);
  min-height: 0; overflow: hidden;
}
[data-about-layout-zoomed="true"] .modal-header { flex-shrink: 0; }
[data-about-layout-zoomed="true"] .modal-body { min-height: 0; flex: 1 1 auto; overflow: auto; }

.about-close {
  border: 0; border-radius: 16px; display: grid; place-items: center; width: 44px; height: 44px;
  background: var(--week-petal, #eaf0f5); color: var(--week-onPetal, #24435a);
}
.dark-theme .about-close { background: var(--week-petal, #2d3a47); color: var(--week-onPetal, #e5edf3); }
.about-body { padding: 19px; }
.about-brand { text-align: center; padding: 0 0 14px; }
.about-lockup { display: flex; gap: 9px; align-items: center; justify-content: center; }
.about-logo { width: 42px; height: 42px; flex: 0 0 42px; }
.about-lockup strong { font-size: clamp(20px, 6vw, 30px); letter-spacing: -.035em; }
.about-version { margin: 8px 0 0; font-size: 13px; }
.about-credits {
  border: 1px solid var(--week-line, #d0dce6);
  border-radius: 16px; background: var(--week-surface, #f2f6f9);
}
.dark-theme .about-credits { border-color: var(--week-line, #384655); background: var(--week-surface, #242d37); }
.about-credits summary {
  padding: 9px 11px; min-height: 46px; display: flex; align-items: center; justify-content: space-between;
  gap: 8px; list-style: none; cursor: pointer; font-weight: 650; font-size: 14px;
}
.about-credits summary::-webkit-details-marker { display: none; }
.about-credits summary i { font-size: 11px; transition: transform 180ms ease; }
.about-credits[open] summary i { transform: rotate(180deg); }
.about-credits-body { padding: 1px 11px 12px; font-size: 13px; }
.about-credits[open] .about-credits-body { animation: week-view-arrive 180ms var(--motion-standard, ease) both; }
.about-author { display: flex; align-items: center; gap: 10px; color: inherit; min-height: 54px; text-decoration: none; }
.about-author img { border-radius: 13px; flex: 0 0 44px; object-fit: cover; }
.about-author strong, .about-author small { display: block; }
.about-author small { margin-top: 2px; color: var(--week-muted, #526679); }
.dark-theme .about-author small { color: var(--week-muted, #aabac7); }
.about-credits-body p { margin: 7px 0 5px; }
.about-links { display: flex; flex-wrap: wrap; gap: 3px 10px; }
.about-links a, .about-license a { color: inherit; text-decoration: underline; text-underline-offset: 2px; }
.about-links a { padding: 4px 0; }
.about-license { margin-top: 11px; font-size: 13px; text-align: center; }
.about-license a { display: inline-block; padding: 5px 9px; }
.about-close:focus-visible, .about-credits summary:focus-visible, a:focus-visible {
  outline: 2px solid var(--week-primary, #377394); outline-offset: 2px;
}
.about-license { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px 16px; }
</style>
