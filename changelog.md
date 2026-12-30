## 2.6.2

### 更新内容

- 重新区分经典与现代主题：经典恢复原版配色和传统控件，现代使用清晰的任务列表、圆形完成按钮和独立液态玻璃样式。
- 优化手机端性能，减少隐藏界面与折叠任务的渲染负担，降低滚动和动画开销；完成任务时使用线性位移动画，避免连续点击误勾相邻任务。
- 更便捷的手机任务操作：支持周视图滑动、快捷改期、列表内排序、左右滑动操作、详情上一条/下一条，以及返回时恢复滚动位置。
- 快速添加支持连续录入、键盘快捷键和打开新建任务；搜索可限定当前日期或清单，批量操作更容易触达。
- 改善手机键盘弹出后的编辑布局、子任务与备注操作、日期时间选择，以及窄屏和横屏上的控件位置。
- 保留既有任务、清单、备份、离线使用和 WebDAV 同步功能。

### What's new

- Distinct Classic and Modern appearances: Classic restores traditional colors and controls, while Modern offers a clear list-first layout, circular completion controls, and dedicated Liquid Glass styling.
- Lighter mobile rendering, scrolling, and animation workloads, with linear task-completion motion and protection against accidentally completing an adjacent task during repeated taps.
- Easier mobile task actions: swipe between weeks, reschedule quickly, reorder lists of tasks, reveal row actions by swiping, navigate adjacent tasks in details, and return to the previous scroll position.
- Quick Add supports sequential capture, keyboard shortcuts, and opening the new task. Search can be scoped to the current date or list, with more reachable batch actions.
- Improved keyboard-aware mobile editing, subtasks and notes, date and time controls, and narrow or landscape layouts.
- Existing tasks, lists, backups, offline access, and WebDAV sync are preserved.

## 2.6.1

### 更新内容

- 更顺畅的日期与时间选择、任务详情及清单菜单，支持完整键盘操作和焦点恢复。
- 优化中文输入法兼容性：候选词切换不会误提交、关闭编辑器或丢失草稿。
- 改进手机长按多选、批量改期、子任务排序及撤销，搜索支持跨页键盘浏览。
- 提升任务操作的可靠性：多标签页并行添加、勾选、移动、排序、删除及撤销时，保留其他标签页的独立变更；创建、重命名和排序清单也更稳妥。
- 加强备份文件校验、WebDAV 同步保护及本地数据清理；升级时保留任务、子任务和离线访问。
- 改进液态玻璃菜单边界、动画、对比度及键盘可访问性。

### What's new

- Refined date and time pickers, task editing, and list menus with keyboard navigation and focus restoration.
- Improved Chinese input method handling; candidate selection no longer unexpectedly submits or dismisses drafts.
- More reliable mobile long-press selection, batch rescheduling, subtask ordering, and undo; keyboard search navigation across result pages.
- Safer task and list changes across tabs, preserving independently added or edited records when supported operations overlap.
- Stronger backup validation, WebDAV safeguards, and local data cleanup; upgrades preserve tasks, subtasks, and offline access.
- Refined Liquid Glass menu placement, contrast, transitions, and accessibility.

## 2.6.0

### 更新内容

- 更紧凑的手机周计划与底部导航，收起、展开更流畅；桌面任务详情改为覆盖式右侧栏，点击左侧空白处即可关闭。
- 全新液态玻璃外观，包含十款材质；菜单、设置、日期选择、快捷添加、同步确认等窗口统一半透明风格，主题切换更自然。
- 更清晰的任务卡片、今日标记、空清单和操作菜单，修复三点按钮与删除按钮冲突、子任务勾选重影及日历溢出。
- 改善清单排序、快速重命名、搜索与复制；更便捷地添加、移动和批量改期任务。
- 更准确的重复任务结束日期与月末规则，改进同步状态提示及离线使用体验。
- 改善中英文界面、键盘操作、焦点反馈及减少动态效果设置。

### What's new

- A more compact mobile planner and smoothly collapsing navigation bar. Desktop task details slide over the workspace and close when clicking empty space.
- Ten Liquid Glass finishes and consistent translucent panels, settings, date pickers, menus, Quick Add, and sync confirmations.
- Clearer task cards and daily layout; corrected conflicting task controls, overlapping subtask text, and overflowing date pickers.
- Easier list ordering, renaming, filtering, copying, quick capture, task moves, and batch rescheduling.
- More accurate recurring end dates and month-end rules, clearer sync feedback, and improved offline usability.
- Improved English and Chinese interfaces, keyboard access, focus behavior, and reduced-motion support.

## 2.6.0-beta.1 · Preview / 测试版

基于 2.5.0 整合本轮界面与交互优化，供体验评估，尚非正式发布。

- 桌面周计划、今日标记和空清单布局更清晰，日期跨午夜自动更新，不打断编辑。
- 手机周计划显示每天待办数量，可直接跳转日期；横屏时底部导航与新增按钮并排。
- 快速添加跟随当前日期或清单；任务卡片统一显示时间、子任务等关键信息，任务操作菜单更易点击。
- 全局搜索覆盖任务、备注、子任务和清单，支持待办/已完成筛选、准确计数及分页浏览。
- 批量改期支持全选未完成、取消选择与撤销；任务完成、搜索结果和详情关闭后保持正确键盘焦点。
- 任务移动统一日历与清单选择，支持键盘操作、长名称换行和撤销。
- 重复任务自定义星期、结束日期和月末规则更准确，修复部分时区结束日期问题。
- 同步状态更清楚，保留离线使用；改善加载体积与中英文界面一致性。
- 主题按钮不再弹跳；液态玻璃拥有独立边栏、设置菜单与手机导航，新增月光、翡翠、琥珀、烟晶、蔷薇五款玻璃材质。

This preview brings together the latest UI and interaction improvements on top of 2.5.0. It is not a stable release.

- Clearer desktop week layout, current-day indicator, and empty list states; midnight rollover preserves editing.
- Mobile workload badges, date navigation, and a compact landscape dock.
- Contextual Quick Add, consistent task metadata, and touch- and keyboard-friendly task actions.
- Workspace search across titles, notes, subtasks, and lists, with status filters, exact counts, and pagination.
- Improved batch rescheduling, undo, and keyboard focus after completion and navigation.
- Unified calendar/list destination picker with long-name wrapping and undo.
- More accurate recurring task weekdays, inclusive end dates, and month-end rules.
- Clear sync status, offline support, smaller loading footprint, and consistent bilingual UI.
- Stationary theme controls and dedicated liquid-glass navigation and settings; five new glass finishes: Moon Pearl, Jade, Amber, Smoked Quartz, and Rose Satin.

## 2.5.0

- WebDAV 支持在当前页面会话中开启前台自动同步。单端变更自动上传，服务器有更新或双端冲突时暂停并提示处理，不会突然刷新或覆盖正在编辑的任务。
- 改进文件版本检查，避免过期同步与并发写入；新增双设备回归测试。

- Opt-in foreground WebDAV sync for the current page session. Uploads local-only changes, pauses for incoming changes or conflicts without interrupting an in-progress edit.
- More reliable revision checks, concurrent-write protection, and two-profile sync regression tests.

## 2.4.0

## 更新内容

- 快速添加支持识别中英文日期和时间，也可手动选择。周计划支持批量改期和撤销。
- 全局搜索可查找任务、备注和子任务。勾完最后一项子任务时会自动完成父任务。
- 改进页面、日历、菜单和任务详情的切换动效，支持系统的「减少动态效果」设置。
- 首次引导可选外观；「纯白」在深色模式下显示为「纯黑」。设置中可检查更新。
- 加宽桌面任务完成按钮的点击区，修复快速连点时可能误勾下一条的问题。

## Changes

- Quick Add recognizes dates and times in Chinese and English. The week view supports batch rescheduling and undo.
- Search tasks, notes, and subtasks. Checking the last subtask completes its parent task.
- Smoother transitions across views, calendars, menus, and task details, with support for reduced motion.
- Choose an appearance during setup, switch between Pure White and Pure Black, and check for updates in Settings.
- Larger desktop completion targets prevent rapid clicks from affecting a neighboring task.

## 2.3.2

- The task editor on phones gives titles and subtasks more room, with scheduling options grouped together.
- Menus, dialogs, and switches open and close more smoothly.
- Optionally show confetti after completing the last task for today.
- Adding tasks from different tabs no longer overwrites an earlier addition. Postponing tasks works even if the next day has not been opened.
- Repeating tasks include the current day after opening the app; editing a rule updates the dates for future generation.
- The mobile Today view rolls over at midnight without moving an already open draft. Copied subtasks can be edited independently.
- The date picker's month grid can run using Rust/WebAssembly, with a JavaScript fallback.

## 2.3.1

- Undo completing, deleting, or moving a task directly from the confirmation message.
- A less crowded task editor on phones, with wrapping titles, collapsible time presets, and more room for subtasks.
- Four new palettes, a full-screen theme reveal, and a smooth light/dark transition.
- Clearer settings switches, font controls at the end of Appearance, and a centered WebDAV Sync row.
- Update notifications open the WeekToDo Next release notes on GitHub.

## 2.3.0

- A dedicated phone layout with Today, Week, and Lists; responsive task columns on desktop.
- Installable web app with offline access and optional manual WebDAV sync.
- Modern and classic themes, smoother light and dark transitions, comfortable and compact density, and separate interface and task fonts.
- Direct editing of task titles, dates, times, notes, and subtasks, with consistent calendar and options menus.
- Revised English and Simplified Chinese, categorized tips, and contributor credits in About.

## v2.2.0
Feb 14, 2024

- Adding Print and Export PDF Feature
- Adding new sidebar submenu
- To-do detail view textarea with dynamic height
- Adding Rebranding
- Using Sentry for error handle
- Fixing move old tasks to current day
- Adding recurring task filter
- Adding Month days recurring tasks
- Fixing typos and improving translations
- Adding Hindi, Vietnamese and Hebrew
- Adding Docker config To run the development web version
- Moving CI/CD to Github Actions


## v2.1.0
Jun 3, 2023

- Fixing Bugs
- Improving app performance
- Refactoring config menu
- Adding new colors to tasks color picker
- Upgrading all tech stack libraries
- Adding new repeating event option for custom weekdays selector
- Improving splash screen
- Adding sent subtask to bottom on complete setting
- Todo Description markdown link now redirect to external link in web browser
- Adding week start on monday setting
- Improving Chinese and Russian languages
- Close todoModal with Escape Key


## v2.0.0
Nov 24, 2022

- Adding telemetric system
- Adding custom list columns count setting
- Adding compact and expanded view settings
- Calendar start in today date if old items move automatically
- Adding new task list action
- Fixing Bugs
- Moving changelog, contributors, and support us views to web site
- Creating New Website
- Changing license to GNU GPL 3
- Adding Weekdays to recurrent events
- Adding Automatic Reorder Task Option
- Adding Setting to start week Yesterday
- Creating new Behavior Setting Menu
- Adding time to Copy task list action
- Improving contrast for old items/ checked tasks
- Raplacing name WeekToDo for WeekToDo
- improving dark theme switchers btn
- Adding details to recurrent events frecuency

## v1.9.0
Jul 28, 2022

- Disabling temporary offline version for browser for compatibility problems
- Changing Dynamically Tray menu language
- New setting for change Tray icon color
- Adding blur effect to windows background
- Adding exporting message
- Adding background image when no option selected in main view
- Adding clickable links for task texts
- Tasks details dynamic position
- Task details now show over center separator
- Adding Korean language
- Compacting sidebar
- Adding copy list to clipboard option
- Fixing initial notification bug
- Fixing importing bug from old versions
- Fixing edit task in main view bug
- Fixing bug for adding new task on the bottom of the list
- Fixing welcome modal layout bug
- Fixing problem with initial version notifications
- Fixing bug in subtask reorder in main view

## v1.8.5
Jul 08, 2022

- Fixing incompatible style option for Firefox
- Hiding zoom option for Firefox
- Fixing initial load bug for old task and notifications
- Adding view for swap custom lists
- Adding option to quickly maximize / restore main panels
- Adding undo options for remove tasks
- Adding confirmation modal for remove repeating events
- Improving list headers style
- Adding menu to list headers
- Adding option to Reorder tasks lists
- Adding option to Clear tasks lists
- Adding offline availability for web browser
- Adding option to install app from browser
- Fixing bug in automatic movement of old tasks

## v1.8.0
Jun 27, 2022

- Adding repeating tasks
- Adding repeating tasks view
- Fixing todo lists length when the column grows
- Improving listing performance
- Restyling Modal components
- Restyling To-do hover efect
- Fixing bug moving to-do to date in modal
- Building .Pacman format app for arch distributions
- Adding option for move automatically old tasks
- Moving checked tasks to the bottom of the list
- Showing contribute modal after 7 days of use
- Improving contribute modal
- Fixing Config menu sync with welcome modal
- Adding importing alert

## v1.7.0
Apr 09, 2022

- Open task detail with middle click
- Opening app automatic on startup
- Adding app tray system
- Closing app in background
- Improving windows position function
- Refactoring Config Menu UI
- Adding Notification Options
- Adding Reset Data Option
- Fixing bug in task clock icon
- Adding notification on Startup
- Adding custom sound to notification
- Improving donate view
- Minior UI improvment
- Adding notifications to task
- Adding data clear confirmation modal
- Fixing traditional Chinese
- Adding simplified Chinese translation
- Bulding PKG for MacOS

## v1.6.1
Feb 17, 2022

- Fixing major bug in modal detail sub-task field edit action
- Fixing minors bugs
- Adding time to task detail
- Adding time to task item in main view

## v1.6.0
Feb 06, 2022

- Edit release
- Delete release
- Fixing problem with Polish languages selection
- Adding color picker
- Adding circles and checked circles to tasks
- Fixing problem with calendar for Arabic, Polish and Italian
- Refactoring donate View
- Adding social links to about view
- Refactoring Contributor Modal
- Adding Sponsor Modal
- Adding Collaborator Modal
- Adding Contributor / Sponsor web page
- Adding Sponsors to Main Website
- Adding Sponsors to Splash Screen

## v1.5.0
Jan 03, 2022

- Adding Arabic, Italian and Polish languages
- Adding contributors section
- Fixing style problems in task details
- Adding duplicate and remove task in details form
- Redirecting to new Domain Name
- Updating contribute section

## v1.4.0
Sep 17, 2021

- Fixing drag and drop error on task quick editing
- Adding details to tasks
- Adding sub-tasks
- Creating sub-task drag and drop
- Introducing MarkDown to task Notes
- Adding Honney Badger for exception capture

## v1.3.0
Jul 27, 2021

- Fixing Germany errors
- Adding setting to hide Calendar
- Adding setting to change columns count
- Adding setting to change view zoom
- Fixing columns align bug
- Fixing drag and drop bug
- Adding Resizable view divider
- Resizable view divider double click set size to default

## v1.2.0
Jul 02, 2021

- Performance improvements
- Fixing bugs
- Implementing macOS compatibility
- Generating macOS desktop application
- Adding Sponsor space in splash screen
- Updating Contribute View
- Configuring continuous integration and continuous deployment tool for futures release

## v1.1.0
May 17, 2021

- Adding smooth animations
- Adding animation to drag and drop
- Refactoring donation menu
- Refactoring about view
- Adding changelog view
- Adding check for update option for desktop version
- Improving User Interface elements
- Adding Germany languag

## v1.0.0
Apr 02, 2021

- Initial release