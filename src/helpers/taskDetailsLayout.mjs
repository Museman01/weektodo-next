import { mobilePlannerQuery } from "./plannerLayout.mjs";

export const taskPanelQuery = "(min-width: 1200px) and (min-height: 600px)";

export function canUseTaskPanel(fullscreen, match = query => window.matchMedia(query).matches) {
  return !fullscreen && match(taskPanelQuery) && !match(mobilePlannerQuery);
}
