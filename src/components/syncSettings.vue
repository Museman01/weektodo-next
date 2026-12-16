<template>
  <details class="sync-settings">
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
      </form>
      <div role="status" class="sync-status"><p v-if="status" :key="status" class="small mt-2 mb-0 app-state-in">{{ $t("sync." + status) }}</p></div>
      <div v-if="review" class="sync-actions mt-2 app-state-in">
        <button class="btn btn-outline-secondary" type="button" :disabled="busy" @click="backup">{{ $t("sync.backupLocal") }}</button>
        <button class="btn btn-outline-secondary" type="button" :disabled="busy" @click="backupRemote">{{ $t("sync.backupRemote") }}</button>
        <button class="btn btn-outline-secondary" type="button" :disabled="busy || !backedUp" @click="useRemote">{{ $t("sync.useRemote") }}</button>
      </div>
    </div>
  </details>
</template>

<script>
import { acceptRemote, downloadSnapshot, forgetServer, runSync, savedConnection, saveRemoteBackup, checkSyncConnection } from "../platform/syncClient.js";

const errors = new Set(["badAddress", "missingToken", "unreachable", "denied", "changed", "tooLarge", "invalidData", "davFolder", "davAccount", "davRevision"]);

export default {
  data() { return { ...savedConnection(), token: "", busy: false, status: "", review: null, backedUp: false }; },
  computed: {
    canConnect() { return !this.busy && this.address && this.token && this.account.trim(); },
  },
  watch: {
    address() { this.review = null; this.backedUp = false; },
    token() { this.review = null; this.backedUp = false; },
    account() { this.review = null; this.backedUp = false; },
  },
  methods: {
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
      this.status = "working"; this.busy = true; this.review = null; this.backedUp = false;
      try {
        const result = await runSync(this.address, this.token, this.account);
        this.status = result.status;
        this.review = result.review || null;
        if (result.reload) window.location.reload();
      } catch (err) { this.status = errors.has(err.code) ? err.code : "failed"; }
      finally { this.busy = false; }
    },
    forget() {
      forgetServer();
      this.address = ""; this.account = ""; this.token = ""; this.review = null; this.backedUp = false; this.status = "forgotten";
    },
    backup() {
      if (this.review) {
        downloadSnapshot(this.review.local.backup, "WeekToDo-local-backup.wtdb");
        this.backedUp = true;
      }
    },
    backupRemote() { if (this.review) saveRemoteBackup(this.review); },
    async useRemote() {
      if (!this.review || !this.backedUp || !window.confirm(this.$t("sync.confirmRemote"))) return;
      this.busy = true;
      try {
        await acceptRemote(this.review, this.token);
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
.sync-settings input, .sync-settings select { font-size: 16px; user-select: text; -webkit-user-select: text; }
</style>
