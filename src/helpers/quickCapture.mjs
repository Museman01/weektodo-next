export const inboxId = "weektodo-inbox";

export function quickCaptureTask({ title, date, time }) {
  if (typeof title !== "string" || !title.trim()) throw new TypeError("Task title is required");
  let listId = inboxId;
  if (date != null) {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RangeError("Invalid task date");
    const day = new Date(date + "T00:00:00Z");
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) throw new RangeError("Invalid task date");
    listId = date.replace(/-/g, "");
  }
  if (time != null && (typeof time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))) throw new RangeError("Invalid task time");
  return { text: title.trim(), checked: false, listId, desc: "", subTaskList: [], color: "none", priority: 0, tags: [], time: time ?? null, alarm: false, repeatingEvent: null };
}

export function withInbox(lists, listName) {
  if (lists.some((list) => list.listId === inboxId)) return lists;
  return [{ listId: inboxId, listName }, ...lists];
}
