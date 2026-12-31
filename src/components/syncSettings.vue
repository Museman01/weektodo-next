<template>
  <details ref="details" class="sync-settings">
    <summary>
      <span>{{ $t("sync.title") }}</span>
      <i class="bi-chevron-down" aria-hidden="true"></i>
    </summary>
    <div class="sync-body">
      <form @submit.prevent="sync" autocomplete="off">
        <label for="sync-address" class="form-label">{{ $t("sync.davAddress") }}</label>
        <input id="sync-address" v-model.trim="address" :disabled="busy" type="url" class="form-control mb-1"
          placeholder="https://example.com/dav/weektodo/" aria-describedby="dav-folder-help" required>
        <p id="dav-folder-help" class="small mb-2">{{ $t("sync.davHint") }}</p>
        <label for="sync-account" class="form-label">{{ $t("sync.davUser") }}</label>
        <input id="sync-account" v-model="account" :disabled="busy" type="text" class="form-control mb-2"
          autocomplete="off" autocapitalize="none" spellcheck="false" required>
        <label for="sync-token" class="form-label">{{ $t("sync.davPassword") }}</label>
        <input id="sync-token" v-model="token" :disabled="busy" type="password" class="form-control mb-2" autocomplete="off" required>
        <div class="sync-actions">
          <button class="btn btn-primary" type="submit" :disabled="!canConnect">{{ $t("sync.syncNow") }}</button>
          <button class="btn btn-outline-secondary" type="button" :disabled="!canConnect" @click="checkConnection">{{ $t("sync.testConnection") }}</button>
          <button v-if="address || token" class="btn btn-outline-secondary" type="button" :disabled="busy" @click="forget">{{ $t("sync.forget") }}</button>
        </div>
        <div class="form-check form-switch mt-3">
          <input id="sync-auto" class="form-check-input" type="checkbox" role="switch"
            :checked="autoEnabled" :disabled="busy || !canEnableAuto" aria-describedby="sync-auto-help"
            @change="toggleAuto($event.target.checked)">
          <label for="sync-auto" class="form-check-label">{{ $t("sync.autoTitle") }}</label>
        </div>
        <p id="sync-auto-help" class="small mt-1 mb-0">{{ $t("sync.autoHint") }}</p>
      </form>
      <div role="status" class="sync-status"><p v-if="status" :key="status" class="small mt-2 mb-0 app-state-in">{{ $t("sync." + status) }}</p></div>
      <div v-if="review" class="sync-actions mt-2 app-state-in">
        <button class="btn btn-outline-secondary" type="button" :disabled="busy" @click="backup">{{ $t("sync.backupLocal") }}</button>
        <button class="btn btn-outline-secondary" type="button" :disabled="busy" @click="backupRemote">{{ $t("sync.backupRemote") }}</button>
        <button class="btn btn-outline-secondary" type="button" :disabled="busy || !backedUp" @click="askRemote">{{ $t("sync.useRemote") }}</button>
      </div>
    </div>
    <dialog ref="remoteConfirm" class="sync-confirm-dialog app-native-dialog" aria-labelledby="sync-confirm-heading"
      @cancel.prevent.stop="cancelRemote" @keydown.esc.prevent.stop="cancelRemote"
      @click.self="cancelRemote" @close="onRemoteClosed">
      <h3 id="sync-confirm-heading">{{ $t("sync.useRemote") }}</h3>
      <p>{{ $t("sync.confirmRemote") }}</p>
      <div class="sync-confirm-actions">
        <button type="button" class="btn sync-confirm-cancel" autofocus @click="cancelRemote">{{ $t("ui.cancel") }}</button>
        <button type="button" class="btn sync-confirm-approve" :disabled="busy || !backedUp || remoteConfirmation !== review" @click="useRemote">{{ $t("sync.useRemote") }}</button>
      </div>
    </dialog>
  </details>
  <Teleport v-if="desktopStatusHost" :to="desktopStatusHost">
    <sync-indicator :presentation="presentation" :timestamp="lastSyncedAt" @open="$emit('open-review')" />
  </Teleport>
  <Teleport v-if="mobileStatusHost" :to="mobileStatusHost">
    <sync-indicator :presentation="presentation" :timestamp="lastSyncedAt" @open="$emit('open-review')" />
  </Teleport>
  <Teleport v-if="noticeHost" :to="noticeHost">
    <aside v-if="autoNotice" class="sync-auto-notice" role="status">
      <span>{{ $t("sync." + autoNotice) }}</span>
      <button class="btn btn-sm btn-outline-secondary" type="button" @click="$emit('open-review')">
        {{ $t("sync.openSettings") }}
      </button>
      <button class="btn btn-sm" type="button" :aria-label="$t('phone.close')" @click="autoNotice = ''">
        <i class="bi-x-lg" aria-hidden="true"></i>
      </button>
    </aside>
  </Teleport>
</template>

<script>
import { acceptRemote, downloadSnapshot, forgetServer, runSync, savedConnection, saveRemoteBackup, checkSyncConnection, hasSyncBaseline, lastSuccessfulSync } from "../platform/syncClient.js";

import syncIndicator from "./syncIndicator.vue";
import { syncPresentation } from "../helpers/syncPresentation.mjs";
import { closeNativeDialog, cancelNativeDialogExit, isNativeDialogExiting } from "../helpers/nativeDialogMotion.mjs";

const errors = new Set(["badAddress", "missingToken", "unreachable", "denied", "changed", "tooLarge", "invalidData", "davFolder", "davAccount", "davRevision", "syncBusy"]);

const autoIntervalMs = 60000;
const autoPauseStatuses = new Set(["conflict", "remoteMissing", "remoteAvailable", "autoNeedsSetup"]);
const retryable = new Set(["syncBusy", "unreachable"]);

export default {
  emits: ["open-review"],
  components: { syncIndicator },
  data() {
    return { ...savedConnection(), token: "", busy: false, status: "", review: null, backedUp: false,
      autoEnabled: false, autoNotice: "", autoReady: false, noticeHost: null, remoteConfirmation: null,
      desktopStatusHost: null, mobileStatusHost: null, lastSyncedAt: null, online: navigator.onLine };
  },
  computed: {
    presentation() {
      return syncPresentation({ address: this.address, account: this.account, token: this.token,
        status: this.status, busy: this.busy, autoEnabled: this.autoEnabled, online: this.online });
    },
    canConnect() { return !this.busy && this.address && this.token && this.account.trim(); },
    canEnableAuto() { return Boolean(this.canConnect && this.autoReady); },
  },
  watch: {
    address() { this.connectionChanged(); },
    token() { this.connectionChanged(); },
    account() { this.connectionChanged(); },
  },
  mounted() {
    this.autoReady = hasSyncBaseline(this.address, this.account);
    this.noticeHost = document.getElementById("app-container");
    this.refreshTimestamp();
    this.refreshStatusHosts();
    // The phone planner mounts/unmounts responsively; the desktop host stays mounted.
    const appBody = this.noticeHost?.querySelector(".app-body");
    if (appBody && typeof MutationObserver !== "undefined") {
      this.statusObserver = new MutationObserver(this.refreshStatusHosts);
      this.statusObserver.observe(appBody, { childList: true });
    }
    window.addEventListener("online", this.updateOnline);
    window.addEventListener("offline", this.updateOnline);
    this.autoTimer = window.setInterval(this.autoTick, autoIntervalMs);
    document.addEventListener("visibilitychange", this.autoTick);
    window.addEventListener("online", this.autoTick);
  },
  beforeUnmount() {
    cancelNativeDialogExit(this.$refs.remoteConfirm);
    this.autoEnabled = false;
    this.statusObserver?.disconnect();
    window.removeEventListener("online", this.updateOnline);
    window.removeEventListener("offline", this.updateOnline);
    window.clearInterval(this.autoTimer);
    document.removeEventListener("visibilitychange", this.autoTick);
    window.removeEventListener("online", this.autoTick);
  },
  methods: {
    updateOnline() { this.online = navigator.onLine; },
    refreshTimestamp() { this.lastSyncedAt = lastSuccessfulSync(this.address, this.account); },
    refreshStatusHosts() {
      this.desktopStatusHost = this.noticeHost?.querySelector(".desktop-corner-actions") || null;
      this.mobileStatusHost = this.noticeHost?.querySelector("#phone-sync-status-host") || null;
    },
    reveal() { this.$refs.details.open = true; },
    connectionChanged() {
      this.cancelRemote();
      this.autoEnabled = false;
      this.autoNotice = "";
      this.review = null;
      this.backedUp = false;
      this.autoReady = hasSyncBaseline(this.address, this.account);
      this.refreshTimestamp();
      if (this.status !== "forgotten") this.status = "";
    },
    toggleAuto(enabled) {
      this.autoEnabled = Boolean(enabled && this.canEnableAuto);
      if (this.autoEnabled) { this.autoNotice = ""; this.autoTick(); }
    },
    async autoTick() {
      if (!this.autoEnabled || !this.canConnect || document.visibilityState !== "visible" || !navigator.onLine) return;
      await this.performSync(true);
    },
    async checkConnection() {
      if (!this.canConnect) return;
      this.busy = true;
      this.status = "testing";
      try { this.status = await checkSyncConnection(this.address, this.token, this.account); }
      catch (err) { this.status = errors.has(err.code) ? err.code : "failed"; }
      finally { this.busy = false; }
    },
    async sync() {
      if (!this.canConnect) return;
      this.autoNotice = "";
      await this.performSync(false);
    },
    async performSync(automatic) {
      this.status = "working"; this.busy = true; this.review = null; this.backedUp = false;
      try {
        const result = await runSync(this.address, this.token, this.account, { automatic });
        this.status = result.status;
        this.refreshTimestamp();
        this.review = result.review || null;
        this.autoReady = hasSyncBaseline(this.address, this.account);
        if (autoPauseStatuses.has(result.status)) {
          this.autoEnabled = false;
          if (automatic) this.autoNotice = result.status;
        }
        if (result.reload) window.location.reload();
      } catch (err) {
        this.status = errors.has(err.code) ? err.code : "failed";
        if (!retryable.has(this.status)) {
          this.autoEnabled = false;
          if (automatic) this.autoNotice = this.status;
        }
      } finally { this.busy = false; }
    },
    forget() {
      this.autoEnabled = false; this.autoNotice = ""; this.autoReady = false;
      forgetServer();
      this.lastSyncedAt = null;
      this.address = ""; this.account = ""; this.token = ""; this.review = null; this.backedUp = false; this.status = "forgotten";
    },
    backup() {
      if (this.review) {
        downloadSnapshot(this.review.local.backup, "WeekToDo-local-backup.wtdb");
        this.backedUp = true;
      }
    },
    backupRemote() { if (this.review) saveRemoteBackup(this.review); },
    askRemote() {
      if (this.busy || !this.review || !this.backedUp || this.$refs.remoteConfirm?.open) return;
      this.remoteConfirmation = this.review;
      this.$refs.remoteConfirm.showModal();
    },
    onRemoteClosed() {
      // A queued native close event must not invalidate a fresh review.
      if (!this.$refs.remoteConfirm?.open) this.remoteConfirmation = null;
    },
    cancelRemote() {
      // Revoke consent immediately, even while the native dialog is fading.
      this.remoteConfirmation = null;
      return closeNativeDialog(this.$refs.remoteConfirm);
    },
    async useRemote() {
      const review = this.remoteConfirmation, dialog = this.$refs.remoteConfirm, token = this.token;
      if (this.busy || !review || !this.backedUp || review !== this.review || !dialog?.open || isNativeDialogExiting(dialog)) return;
      this.autoEnabled = false; this.autoNotice = ""; this.busy = true;
      try {
        await this.cancelRemote();
        if (review !== this.review || token !== this.token || !this.backedUp) return;
        await acceptRemote(review, token);
        window.location.reload();
      } catch (err) { this.status = errors.has(err.code) ? err.code : "failed"; }
      finally { this.busy = false; }
    },
  },
};
</script>

<style scoped>
.sync-settings summary {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  min-block-size: 56px; padding: 12px; list-style: none;
  border-radius: inherit; cursor: pointer; font-weight: 650; line-height: 1.35;
}
.sync-settings summary::-webkit-details-marker { display: none; }
.sync-settings summary:focus-visible {
  outline: 2px solid var(--settings-accent, currentColor); outline-offset: -3px;
}
.sync-settings {
  border-radius: inherit;
}
.sync-settings summary i {
  flex: none; color: var(--settings-muted, currentColor);
  transition: transform var(--m3-fast-effects-time) var(--m3-fast-effects);
}
.sync-settings[open] summary i { transform: rotate(180deg); }
.sync-body { padding: 12px; border-block-start: 1px solid var(--settings-stroke); }
@media (prefers-reduced-motion: reduce) { .sync-settings summary i { transition: none; } }
.sync-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.sync-settings input { font-size: 16px; user-select: text; -webkit-user-select: text; }
.sync-confirm-dialog { width:min(440px,calc(100vw - 24px)); max-height:calc(100dvh - 24px); overflow:auto;
  padding:20px; border-radius:24px; border:1px solid var(--week-line,#b7c4ce);
  background:var(--week-floor,#fff); color:var(--week-ink,#203044); }
.sync-confirm-dialog h3 { font-size:18px; font-weight:650; margin:0 0 10px; }
.sync-confirm-actions { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px; }
.sync-confirm-actions button { min-height:44px; color:inherit; border:1px solid var(--week-line,#b7c4ce);
  border-radius:14px; padding:6px 12px; }
.sync-confirm-actions .sync-confirm-approve { background:var(--week-primary,#315e79); color:var(--week-onPrimary,#fff); }
.sync-confirm-dialog::backdrop { background:rgba(20,30,40,.32); }
.sync-auto-notice {
  position: fixed; z-index: 1035; inset-block-start: max(12px, env(safe-area-inset-top));
  inset-inline-end: 12px; max-width: min(390px, calc(100vw - 24px));
  display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px;
  color: var(--week-ink, #263748); background: var(--week-raised, #fbfcfd);
  border: 1px solid var(--week-line, #bbc7d0); border-radius: 14px;
  box-shadow: 0 4px 16px #0002; font-size: .9rem;
}
.dark-theme .sync-auto-notice { color: var(--week-ink, #e3e9ee); background: var(--week-raised, #242c35); }
</style>
