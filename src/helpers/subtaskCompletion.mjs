// Evaluate only after an explicit check, never during loading or when deleting a subtask.
export function shouldCompleteParent(task, changedSubtask) {
  return task?.checked === false && changedSubtask?.checked === true &&
    Array.isArray(task.subTaskList) && task.subTaskList.includes(changedSubtask) &&
    task.subTaskList.every((subtask) => subtask?.checked === true);
}
