export function recurringOptions(t, first) {
  const choices = [["3","daily"], ["2","weekly"], ["4","weekdays"], ["5","customWeekdays"],
    ["1","monthly"], ["6","daysOfMonth"], ["0","yearly"]];
  return [first, ...choices.map(([value, name]) => ({ value, label: t("todoDetails." + name) }))];
}
