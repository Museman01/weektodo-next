export const inboxId = "weektodo-inbox";

// Manual destination choices outrank parsed dates; parsed dates outrank the page context.
export function captureDestination(context = {}, parsedDate, override = null) {
  if (override) return { date: override.date || null, listId: override.date ? null : override.listId || inboxId };
  if (parsedDate) return { date: parsedDate, listId: null };
  return { date: context.date || null, listId: context.date ? null : context.listId || inboxId };
}

export function mobileCaptureContext(view, activeId) {
  if (view === "lists") return activeId ? { listId: activeId } : {};
  if ((view === "today" || view === "week") && /^\d{8}$/.test(activeId || "")) {
    return { date: activeId.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3") };
  }
  return {};
}

export function quickCaptureTask({ title, date, time, listId: requestedListId }) {
  if (typeof title !== "string" || !title.trim()) throw new TypeError("Task title is required");
  let listId = requestedListId || inboxId;
  if (typeof listId !== "string" || !listId.trim()) throw new TypeError("Invalid task list");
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
