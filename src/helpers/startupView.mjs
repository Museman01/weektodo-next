export function visibleViews(config = {}) {
  return {
    calendar: config.calendar !== false || config.customList === false,
    customList: config.customList !== false,
  };
}

export function mobileStartup(config, saved, listIds, today, isDate) {
  const views = visibleViews(config);
  const stored = saved && typeof saved === "object" ? saved : {};
  const requested = config.mobileStartupView === "last" ? stored.view : config.mobileStartupView;
  const view = requested === "lists" && views.customList ? "lists"
    : !views.calendar ? "lists" : requested === "week" ? "week" : "today";
  return {
    view,
    pickedDay: config.mobileStartupView === "last" && isDate(stored.pickedDay) ? stored.pickedDay : today,
    pickedList: view === "lists" && config.mobileStartupView === "last" && listIds.includes(stored.pickedList) ? stored.pickedList : "",
  };
}

export function desktopStartup(config, savedDate, today, isDate) {
  return config.desktopStartupView === "last" && isDate(savedDate) ? savedDate : today;
}
