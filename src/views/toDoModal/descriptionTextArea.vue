<template>
  <div class="task-notes-editor" :class="{ 'task-notes-compact': compact }">
    <button v-if="compact" ref="summary" type="button" class="task-note-summary"
      aria-controls="task-notes-content" :aria-expanded="expanded" @click="expanded ? closeEditor() : openEditor()">
      <i class="bi-journal-text" aria-hidden="true"></i>
      <span>
        <strong>{{ $t(modelValue.trim() ? 'todoDetails.notes' : 'todoDetails.addNotes') }}</strong>
        <span v-if="!expanded && excerpt" class="task-note-excerpt">{{ excerpt }}</span>
      </span>
      <i class="bi-chevron-down task-disclosure-chevron" aria-hidden="true"></i>
    </button>
    <Transition name="task-disclosure" :css="compact" @before-leave="retire">
    <div v-if="!compact || expanded" id="task-notes-content" class="task-disclosure" @keydown.esc="onEscape">
    <div class="task-notes-content">
    <div class="task-notes-heading">
      <label for="task-note-field">{{ $t("todoDetails.notes") }}</label>
      <div class="task-note-actions">
      <button v-if="modelValue.trim()" ref="previewToggle" type="button" :aria-pressed="preview" @click="togglePreview">
        {{ $t(preview ? "todoDetails.editNotes" : "todoDetails.previewNotes") }}
      </button>
      <button v-if="compact" type="button" @click="closeEditor()">{{ $t('todoDetails.done') }}</button>
      </div>
    </div>
    <Transition name="task-local" mode="out-in" @before-leave="retire" @after-enter="restoreEditorFocus">
    <textarea v-if="!preview" id="task-note-field" ref="noteField" rows="4" class="todo-description-textarea"
      :value="modelValue" :placeholder="$t('todoDetails.notePlaceholder')"
      @input="$emit('update:modelValue', $event.target.value)" @blur="$emit('commit', $event)" @keydown="onNoteKey"></textarea>
    <div v-else class="todo-description" v-html="rendered"></div>
    </Transition>
    </div>
    </div>
    </Transition>
  </div>
</template>

<script>
import MarkdownIt from "markdown-it";
import markdownTargetBlankLinks from "../../helpers/markdownTargetBlankLinks";

export default {
  props: { modelValue: { type: String, default: "" }, savedValue: { type: String, default: "" }, compact: Boolean },
  emits: ["update:modelValue", "commit"],
  data() { return { preview: false, expanded: false, restoreFocus: false, md: new MarkdownIt({ html: false }) }; },
  computed: {
    rendered() { return this.md.render(this.modelValue); },
    excerpt() {
      // The live editor already contains the full text. Only render the
      // compact Markdown excerpt after closing, not on every keystroke.
      if (!this.compact || this.expanded || !this.modelValue.trim()) return "";
      const template = document.createElement("template");
      template.innerHTML = this.rendered;
      return template.content.textContent.trim().replace(/\s+/g, " ");
    },
  },
  methods: {
    prepareLayout(nextCompact, active) {
      if (nextCompact && (active || this.preview)) this.expanded = true;
    },
    openEditor() {
      this.expanded = true;
      this.preview = false;
      this.$nextTick(() => this.$refs.noteField?.focus());
    },
    togglePreview() {
      this.restoreFocus = this.preview;
      this.preview = !this.preview;
    },
    restoreEditorFocus(el) {
      if (!this.restoreFocus) return;
      this.restoreFocus = false;
      // Do not steal focus if the user already moved to another control
      // during the transition.
      if (document.activeElement === this.$refs.previewToggle)
        el.focus({ preventScroll: true });
    },
    onEscape(event) {
      if (event.isComposing) { event.stopPropagation(); return; }
      const dirty = this.modelValue !== this.savedValue;
      if (!dirty && !this.preview && !this.compact) return;
      event.preventDefault();
      event.stopPropagation();
      if (dirty) this.$emit("update:modelValue", this.savedValue);
      if (this.compact) this.closeEditor(false);
      else if (this.preview) {
        this.$refs.previewToggle?.focus({ preventScroll: true });
        this.togglePreview();
      }
    },
    onNoteKey(event) {
      if (event.isComposing || event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.compact) this.closeEditor();
      else this.$emit("commit");
    },
    retire(el) { el.inert = true; el.setAttribute("aria-hidden", "true"); },
    closeEditor(commit = true) {
      if (commit) this.$emit("commit");
      this.$refs.summary?.focus({ preventScroll: true });
      this.expanded = false;
    },
  },
  mounted() { markdownTargetBlankLinks.renderBlankLinks(this.md); },
};
</script>

<style scoped>
.task-note-actions { display: flex; flex-wrap: wrap; gap: 6px; }
.task-notes-compact { border-top: 1px solid var(--week-line, #a8b4c1); margin-top: 8px; padding-top: 3px; }
.task-note-summary {
  display: grid; grid-template-columns: 44px minmax(0, 1fr) 20px; align-items: start; gap: 6px;
  width: 100%; min-height: 48px; border: 0; border-radius: 10px; padding: 12px 4px 10px 0;
  color: inherit; background: none; text-align: start;
}
.task-note-summary > i:first-child { justify-self: center; color: var(--week-primary, inherit); font-size: 18px; }
.task-note-summary > i:last-child { justify-self: center; color: var(--week-muted, inherit); }
.task-note-summary strong { font-weight: 550; }
.task-note-excerpt {
  display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
  overflow: hidden; overflow-wrap: anywhere; font-size: 14px; color: var(--week-muted, inherit);
  margin-top: 3px;
}
.task-note-summary:focus-visible { outline: 2px solid var(--week-primary, #397899); }
.task-notes-heading {
  display: flex; flex-wrap: wrap; gap: 7px; align-items: center; justify-content: space-between;
  color: var(--week-muted, inherit); font-size: 13px; margin: 10px 0 5px;
}
.task-notes-heading button {
  min-height: 30px; border-radius: 999px; padding: 0 8px; cursor: pointer;
  border: 1px solid var(--week-line, #9aa7b5); color: inherit; background: transparent;
}
.task-notes-compact .task-notes-heading button { min-width: 44px; min-height: 44px; padding-inline: 12px; }
.todo-description-textarea, .todo-description {
  width: 100%; min-height: 108px; max-height: 45vh; margin: 0; padding: 9px 10px;
  color: inherit; background: var(--week-floor, transparent);
  border: 1px solid var(--week-line, #a8b4c1); border-radius: 12px;
  font: inherit; line-height: 1.45; overflow: auto; overflow-wrap: anywhere;
  user-select: text; -webkit-user-select: text;
}
.todo-description-textarea { resize: vertical; font-size: 16px; }
.todo-description-textarea:focus-visible, .task-notes-heading button:focus-visible {
  outline: 2px solid var(--week-primary, #397899); outline-offset: 2px;
}
</style>
