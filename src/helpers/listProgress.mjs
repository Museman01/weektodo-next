export function listProgress(tasks = []) {
  let completed = 0;
  for (const task of tasks) {
    if (task.checked) completed++;
  }
  return { completed, total: tasks.length };
}
