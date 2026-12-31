import moment from "moment";
import configRepository from "../repositories/configRepository.js";
import { withDb } from "../repositories/withDb.js";
import { compactPreview, controlsDemo, nextReviewPreview, profileStorage } from "./workspaceProfile.js";
import { restoreBackup } from "../helpers/backupData.mjs";

const zh = {
  labels: ["工作", "生活"],
  today: ["整理本周的优先事项", "回复待处理消息", "散步 20 分钟"],
  tomorrow: ["准备项目讨论", "整理桌面文件"],
  later: ["回顾本周计划"], work: ["更新项目进度", "汇总会议纪要"], life: ["买水果", "给植物浇水"],
};
const en = {
  labels: ["Work", "Personal"],
  today: ["Set priorities for the week", "Reply to pending messages", "Take a 20-minute walk"],
  tomorrow: ["Prepare for the project meeting", "Organize desktop files"],
  later: ["Review the week’s plan"], work: ["Update project progress", "Summarize meeting notes"], life: ["Buy fruit", "Water the plants"],
};
const controlsZh = {
  labels: ["工作清单", "采购清单"],
  today: ["准备周会：整理讨论记录，确认负责人和截止时间，更新项目清单", "回顾本周进度", "给项目安排一次短讨论"],
  tomorrow: ["核对待交付材料", "发出会议纪要"],
  later: ["整理下周的三件优先事项"], work: ["补齐项目说明", "归档上周材料"], life: ["买水果和酸奶", "补充便签纸"],
  note: "## 会前准备\n- 把待定问题放到议程里。\n- 记录每项工作的负责人。\n\n可以直接编辑这里，也可以切换到 Markdown 预览。",
  parts: ["列出待讨论的问题", "核对参会人时间", "发出更新后的议程"],
};
const controlsEn = {
  labels: ["Work", "Shopping"],
  today: ["Prepare the weekly meeting: gather decisions, confirm owners and deadlines, and update the project checklist", "Review this week’s progress", "Set aside time for a short project discussion"],
  tomorrow: ["Check deliverables", "Send the meeting notes"],
  later: ["Pick next week’s three priorities"], work: ["Finish the project brief", "Archive last week’s notes"], life: ["Buy fruit and yogurt", "Restock sticky notes"],
  note: "## Before the meeting\n- Add open questions to the agenda.\n- Confirm who owns each next step.\n\nEdit this note or open the Markdown preview.",
  parts: ["List open questions", "Check availability", "Send the updated agenda"],
};
export async function seedDemo() {
  if (profileStorage.getItem("seeded-v1")) return;
  const config = configRepository.load();
  const copy = config.language === "zh_cn" ? (controlsDemo ? controlsZh : zh) : (controlsDemo ? controlsEn : en);
  const day = (offset) => moment().add(offset, "days").format("YYYYMMDD");
  const rows = (listId, labels, checked = []) => labels.map((text, i) => ({
    listId, text, checked: checked.includes(i), desc: "", subTaskList: [], color: "none",
    priority: 0, tags: [], time: i === 0 ? "09:30" : null, alarm: false, repeatingEvent: null,
  }));
  const ids = ["20000101T12000000", "20000101T12000100"];
  const extra = !compactPreview ? [] : config.language === "zh_cn"
    ? ["查看日历安排", "确认报告格式", "整理参考资料", "安排午餐", "检查设备状态", "预约明天的会议", "写下今日总结"]
    : ["Check the calendar", "Confirm report format", "Organize references", "Plan lunch", "Check device status", "Schedule tomorrow's meeting", "Write today's summary"];
  const todayRows = rows(day(0), [...copy.today, ...extra], [1]);
  if (controlsDemo) {
    todayRows[0].desc = copy.note;
    todayRows[0].subTaskList = copy.parts.map((text, i) => ({ text, checked: i === 0, editing: false }));
    todayRows[0].color = "#557e9c";
  }
  await withDb((db) => restoreBackup(db, profileStorage, {
    config: { ...config, firstTimeOpen: false, moveOldTasks: false, backgroundTheme: nextReviewPreview ? "glassClear" : compactPreview ? "glassJade" : "lagoon" },
    lists: ids.map((listId, i) => ({ listId, listName: copy.labels[i] })),
    stores: {
      todoLists: Object.fromEntries([
        [day(0), todayRows],
        [day(1), rows(day(1), copy.tomorrow)],
        [day(3), rows(day(3), copy.later)],
        [ids[0], rows(ids[0], copy.work, [1])],
        [ids[1], rows(ids[1], copy.life)],
      ]),
      repeating_events: {}, repeating_events_by_date: {},
    },
  }));
  profileStorage.setItem("seeded-v1", "true");
}
