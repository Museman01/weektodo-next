// Export only the visible task titles and scheduled times. Private notes are
// deliberately not included, and exporting never modifies stored tasks.
export function listTasksText(tasks) {
  return (Array.isArray(tasks) ? tasks : []).map(task => {
    const text = typeof task?.text === "string" ? task.text : "";
    const time = typeof task?.time === "string" && task.time ? ` [${task.time}]` : "";
    return `- ${text}${time}`;
  }).join("\n");
}
