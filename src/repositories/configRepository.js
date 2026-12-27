import { normalizeTaskDensity } from "../helpers/taskDensity.mjs";
import { normalizeInterfaceLanguage, preferredInterfaceLanguage } from "../helpers/interfaceLanguage.mjs";
import { autoCalendarColumns } from "../helpers/plannerLayout.mjs";
import storageRepository from "./storageRepository";
import version_json from "../../public/version.json";
import moment from "moment";

export default {
  load() {
    let config = storageRepository.get("config");
    if (config) {
      const language = normalizeInterfaceLanguage(config.language);
      const taskDensity = normalizeTaskDensity(config.taskDensity);
      if (config.taskDensity !== taskDensity || config.language !== language || config.autoCalendarColumns == null || (config.calendar === false && config.customList === false)) {
        if (config.calendar === false && config.customList === false) config.calendar = true;
        config.language = language;
        config.taskDensity = taskDensity;
        config.autoCalendarColumns = autoCalendarColumns(config);
        storageRepository.set("config", config);
      }
      return config;
    } else {
      let default_config = {
        darkTheme: false,
        customList: true,
        desktopStartupView: "today",
        mobileStartupView: "today",
        calendar: true,
        firstTimeOpen: true,
        language: preferredInterfaceLanguage(typeof navigator === "undefined" ? [] : navigator.languages),
        version: version_json.version,
        checkUpdates: true,
        columns: 5,
        autoCalendarColumns: true,
        customColumns: 5,
        zoom: 100,
        calendarHeight: "calc(50% - 50px)",
        notificationOnStartup: true,
        notificationSound: "pop",
        openOnStartup: true,
        runInBackground: true,
        moveOldTasks: true,
        dateToShowInitialDonateModal: moment().add(15, "d").format("YYYY-MM-DD"),
        InitialDonateModalShown: false,
        mainDividerPosition: 1,
        darkTrayIcon: false,
        importing: false,
        compactView: true,
        taskDensity: "default",
        uiFont: "system",
        taskFont: "interface",
        startCalendarYesterday: false,
        notificationIndicator: true,
        autoReorderTasks: false,
        moveCompletedTaskToBottom: true,
        dailyConfetti: false,
        moveCompletedSubTaskToBottom: true,
        fullscreenToDoModal: false,
        weekStartOnMonday: true,
        lastDayOpened: moment().format("YYYY-MM-DD")
      };
      storageRepository.set("config", default_config);
      return default_config;
    }
  },
  update(config) {
    storageRepository.set("config", config);
  },
};
