// Card metadata is derived at render time, never written back to stored tasks.
export function taskCardPresentation(task = {}) {
  const time = typeof task.time === "string" && /^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(task.time)
    ? task.time.padStart(5, "0")
    : "";
  const subtasks = Array.isArray(task.subTaskList) ? task.subTaskList : [];
  const color = typeof task.color === "string" && task.color.trim() && task.color !== "none"
    ? task.color : null;
  return {
    time,
    color,
    completed: subtasks.filter((subtask) => subtask?.checked).length,
    total: subtasks.length,
    alarm: Boolean(task.alarm),
    hasNote: typeof task.desc === "string" && Boolean(task.desc.trim()),
    recurring: Boolean(task.repeatingEvent),
  };
}

export function listMenuAvailability(tasks, custom = false) {
  const list = Array.isArray(tasks) ? tasks : [];
  const hasTasks = list.length > 0;
  const hasOpenTasks = list.some((task) => !task.checked);
  return {
    completeAll: hasOpenTasks,
    reorder: list.length > 1,
    postpone: !custom && hasOpenTasks,
    copy: hasTasks,
    clear: hasTasks,
    remove: custom,
  };
}
