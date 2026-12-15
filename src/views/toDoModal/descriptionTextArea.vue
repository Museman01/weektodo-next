<template>
  <div class="task-notes-editor">
    <div class="task-notes-heading">
      <label for="task-note-field">{{ $t("todoDetails.notes") }}</label>
      <button v-if="modelValue.trim()" type="button" :aria-pressed="preview" @click="preview = !preview">
        {{ $t(preview ? "todoDetails.editNotes" : "todoDetails.previewNotes") }}
      </button>
    </div>
    <textarea v-if="!preview" id="task-note-field" rows="4" class="todo-description-textarea"
      :value="modelValue" :placeholder="$t('todoDetails.notePlaceholder')"
      @input="$emit('update:modelValue', $event.target.value)" @blur="$emit('commit')"></textarea>
    <div v-else class="todo-description" v-html="rendered"></div>
  </div>
</template>

<script>
import MarkdownIt from "markdown-it";
import markdownTargetBlankLinks from "../../helpers/markdownTargetBlankLinks";

export default {
  props: { modelValue: { type: String, default: "" } },
  emits: ["update:modelValue", "commit"],
  data() { return { preview: false, md: new MarkdownIt({ html: false }) }; },
  computed: {
    rendered() { return this.md.render(this.modelValue); },
  },
  mounted() { markdownTargetBlankLinks.renderBlankLinks(this.md); },
};
</script>

<style scoped>
.task-notes-heading {
  display: flex; flex-wrap: wrap; gap: 7px; align-items: center; justify-content: space-between;
  color: var(--week-muted, inherit); font-size: 13px; margin: 10px 0 5px;
}
.task-notes-heading button {
  min-height: 30px; border-radius: 999px; padding: 0 8px; cursor: pointer;
  border: 1px solid var(--week-line, #9aa7b5); color: inherit; background: transparent;
}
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
