<template>
  <section class="phone-planner" :class="{ 'phone-planner--composer-only': composerOnly }" :data-phone-view="view" :aria-label="$t('phone.planner')">
    <div class="phone-header-stack" :class="{ 'phone-header-list-detail': view === 'lists' && pickedList }">
    <header class="phone-top">
      <div class="phone-brand" :class="{ 'phone-brand-week': view === 'week' }">
        <img :src="brandLogo" alt="" width="22" height="22"><span :style="view === 'week' ? { fontSize: '12px', letterSpacing: '0' } : null">WeekToDo Next</span>
      </div>
      <div class="phone-toolbar">
        <button v-if="ready" class="phone-icon" type="button" :aria-label="$t('workspaceSearch.title')" @click="$emit('search')"><i class="bi-search" aria-hidden="true"></i></button>
        <button v-if="view === 'week'" class="phone-icon" type="button" :aria-label="$t('ui.recurringTasks')"
          data-bs-toggle="modal" data-bs-target="#RecurrentEventsModal"><i class="bi-arrow-repeat" aria-hidden="true"></i></button>
        <button class="phone-icon" type="button" :aria-label="$t('settings.settings')" @click="openSettings"><i class="bi-gear" aria-hidden="true"></i></button>
      </div>
    </header>
    <div class="phone-heading-row" :class="{ 'phone-heading-list-detail': view === 'lists' && pickedList }">
      <div id="phone-sync-status-host"></div>
      <div class="phone-title" :key="view" :class="{ 'visually-hidden': view === 'lists' && pickedList }">
        <h1>{{ $t('phone.' + view) }}</h1>
        <div v-if="view === 'today'" class="phone-kicker">{{ displayDate(today) }}</div>
      </div>
    </div>
    </div>

    <div class="phone-content" :key="view">
      <p v-if="compactPreview" class="phone-demo-note phone-demo-note--compact">{{ $t(nextReviewPreview ? 'phone.nextReviewPreviewLabel' : 'phone.compactPreviewLabel') }}</p>
      <p v-else-if="demoMode" class="phone-demo-note">{{ $t('sync.demoLabel') }} <a href="/mobile">{{ $t('sync.exitDemo') }}</a></p>

      <div v-if="view === 'today' && isLoaded && progress.total" class="phone-summary phone-scene" :class="{ 'phone-summary--all': progress.total > 0 && percentage === 100 }">
        <div>
          <p>{{ $t('phone.completion') }}</p>
          <strong>{{ $t('phone.progress', progress) }}</strong>
        </div>
        <span class="phone-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-label="$t('phone.completion')"
          :aria-valuenow="percentage">
          <svg viewBox="0 0 52 52" aria-hidden="true">
            <circle class="phone-progress-track" cx="26" cy="26" r="22" />
            <circle class="phone-progress-fill" cx="26" cy="26" r="22" pathLength="100"
              :stroke-dasharray="percentage + ' 100'" transform="rotate(-90 26 26)" />
          </svg>
          <span>{{ percentage + '%' }}</span>
        </span>
      </div>

      <section v-if="view === 'week'" class="phone-week" :aria-label="$t('phone.chooseDate')">
        <div class="phone-week-heading">
          <button class="phone-icon" type="button" :aria-label="$t('phone.previousWeek')" @click="shiftWeek(-1)"><i class="bi-chevron-left" aria-hidden="true"></i></button>
          <planner-calendar id="phone-week-date-popup" class="phone-week-picker" :model-value="pickedDate"
            :week-starts-on="config.weekStartOnMonday ? 1 : 0" @update:model-value="pickCalendarDay">
            <template #caption><strong :key="weekKey" class="phone-week-caption phone-scene" :style="weekSceneStyle">{{ weekCaption }}</strong></template>
          </planner-calendar>
          <button class="phone-icon" type="button" :aria-label="$t('phone.nextWeek')" @click="shiftWeek(1)"><i class="bi-chevron-right" aria-hidden="true"></i></button>
        </div>
        <div ref="weekGrid" :key="weekKey" class="phone-week-grid phone-scene" :style="weekSceneStyle" role="toolbar" :aria-label="$t('phone.chooseDate')" @keydown="weekKeys"
          @touchstart="startWeekSwipe" @touchmove="moveWeekSwipe" @touchend="finishWeekSwipe" @touchcancel="clearWeekSwipePreview(false)">
          <button v-for="day in days" :key="day" type="button" :aria-label="weekDayLabel(day)"
            :aria-current="day === today ? 'date' : undefined" :aria-pressed="day === pickedDay" :data-week-day="day"
            :tabindex="day === pickedDay ? 0 : -1" aria-keyshortcuts="ArrowLeft ArrowRight Home End PageUp PageDown" @click="pickDay(day, $event)">
            <span>{{ displayDate(day, 'short') }}</span>
            <strong>{{ day.slice(-2).replace(/^0/, '') }}</strong>
            <span class="phone-day-badge" :class="{ 'phone-day-badge--pending': daySummary(day)?.pending, 'phone-day-badge--done': daySummary(day)?.total && !daySummary(day)?.pending }" aria-hidden="true">
              <template v-if="daySummary(day)?.pending">{{ daySummary(day).pending > 9 ? '9+' : daySummary(day).pending }}</template>
              <i v-else-if="daySummary(day)?.total" class="bi-check2" aria-hidden="true"></i>
            </span>
          </button>
        </div>
        <div class="phone-week-footer">
          <span class="phone-week-legend"><span>{{ $t("overview.pendingLegend") }}</span>
            <span><i class="bi-check2" aria-hidden="true"></i> {{ $t("overview.completedLegend") }}</span></span>
          <button type="button" class="phone-week-today" :disabled="pickedDay === today" @click="jumpToToday">
            {{ $t("overview.backToday") }}
          </button>
        </div>
      </section>

      <div v-if="view === 'lists' && !pickedList" class="phone-list-index phone-scene" :style="listIndexSceneStyle">
        <button v-if="lists.length > 1" class="phone-reorder-lists" type="button" data-bs-toggle="modal" data-bs-target="#ReorderCustomListsModal"><i class="bi-arrow-down-up" aria-hidden="true"></i> {{ $t('ui.reorderCustomLists') }}</button>
        <div v-if="lists.length >= 6 || listQuery" class="phone-list-filter">
          <div class="phone-list-filter-field">
            <i class="bi-search" aria-hidden="true"></i>
            <input ref="listFilterInput" type="text" inputmode="search" v-model="listQuery"
              :placeholder="$t('phone.filterLists')" :aria-label="$t('phone.filterLists')" autocomplete="off"
              @keydown="listFilterKeys" @compositionstart="filterComposing = true" @compositionend="filterComposing = false" @blur="filterComposing = false">
            <button v-if="listQuery" class="phone-icon phone-list-filter-clear" type="button" :aria-label="$t('phone.clearListFilter')" @click="clearListFilter"><i class="bi-x-lg" aria-hidden="true"></i></button>
          </div>
          <p v-if="listQuery.trim()" role="status" class="phone-list-filter-count">{{ $t('phone.filteredListCount', { count: filteredLists.length, total: lists.length }) }}</p>
        </div>
        <div v-if="listQuery.trim() && !filteredLists.length" class="phone-empty phone-no-lists">
          <i class="bi-search" aria-hidden="true"></i><strong>{{ $t('phone.noMatchingLists') }}</strong>
          <button class="phone-reorder-lists" type="button" @click="clearListFilter">{{ $t('phone.clearListFilter') }}</button>
        </div>
        <button v-for="list in filteredLists" :key="list.listId" type="button" class="phone-list-card" :data-list-id="list.listId" @click="selectList(list.listId, $event.currentTarget)">
          <span class="phone-list-icon"><i class="bi-list-check" aria-hidden="true"></i></span>
          <span class="phone-list-name"><strong>{{ list.listName || $t('phone.untitled') }}</strong>
            <span v-if="listSummaries[list.listId]" class="visually-hidden">{{ $t('phone.progress', listSummaries[list.listId]) }}</span></span>
          <span class="phone-list-count" aria-hidden="true">
            <template v-if="listSummaries[list.listId]?.pending">{{ listSummaries[list.listId].pending }}</template>
            <i v-else-if="listSummaries[list.listId]?.total" class="bi-check2" aria-hidden="true"></i>
          </span>
          <i class="bi-chevron-right phone-list-chevron" aria-hidden="true"></i>
        </button>
        <button class="phone-new-list" type="button" @click="openComposer('list', $event.currentTarget)"><span class="phone-list-icon"><i class="bi-plus-lg" aria-hidden="true"></i></span><span>{{ $t('phone.newList') }}</span></button>
      </div>

      <section v-else :key="activeId || 'tasks'" class="phone-tasks" :data-task-list-id="activeId" :class="{ 'phone-scene': view !== 'today' }" :style="taskSceneStyle" :aria-label="$t('phone.tasks')" @keydown.esc="escapeTaskMode" @focusin="revealBatchKeyboardFocus" @pointerdown.capture="holdNoticePadding">
        <div class="phone-section-title">
          <div class="phone-section-name">
            <button v-if="view === 'lists'" class="phone-icon" type="button" :aria-label="$t('phone.allLists')" @click="selectList('')"><i class="bi-arrow-left" aria-hidden="true"></i></button>
            <div class="phone-section-heading">
              <h2 ref="sectionHeading" tabindex="-1">{{ sectionTitle }}</h2>
              <p v-if="view === 'week' && selectedDayWorkload?.total" class="phone-day-workload" aria-live="polite" aria-atomic="true">
                {{ $t("overview.dayWorkload", selectedDayWorkload) }}
              </p>
            </div>
          </div>
          <div v-if="view === 'lists' && selectedList" class="phone-section-tools">
            <button v-if="canSortTasks" ref="sortTasksToggle" class="phone-icon phone-sort-toggle" type="button"
              :aria-label="$t(sortingTasks ? 'todoDetails.done' : 'phone.sortTasks')" :title="$t(sortingTasks ? 'todoDetails.done' : 'phone.sortTasks')"
              :aria-pressed="sortingTasks" :aria-disabled="sortPending || undoPending" @click="toggleTaskSort">
              <i :class="sortingTasks ? 'bi-check-lg' : 'bi-arrow-down-up'" aria-hidden="true"></i>
            </button>
            <button v-if="!sortingTasks && view === 'lists' && selectedList && isLoaded && taskRows.length" class="phone-icon phone-copy-list" type="button"
              :aria-label="$t('ui.copyTasks')" :title="$t('ui.copyTasks')" @click="copyList($event.currentTarget)"><i class="bi-clipboard" aria-hidden="true"></i></button>
            <button v-if="!sortingTasks && view === 'lists' && selectedList" ref="renameListButton" class="phone-icon" type="button" :aria-label="$t('phone.renameList')"
              @click="openComposer('rename', $event.currentTarget)"><i class="bi-pencil" aria-hidden="true"></i></button>
          </div>
        </div>
        <p v-if="sortError" class="phone-error" role="alert">{{ $t('phone.saveError') }}</p>
        <p v-if="listCopyFeedback" class="phone-copy-feedback" role="status">{{ $t('ui.tasksCopied') }}</p>
        <p v-if="!isLoaded" role="status" class="phone-empty d-flex align-items-center justify-content-center gap-2">
          <loading-indicator />{{ $t('phone.loading') }}
        </p>
        <div v-else-if="!taskRows.length" class="phone-empty phone-task-empty" role="status">
          <i :class="view === 'lists' ? 'bi-list-task' : 'bi-calendar2'" aria-hidden="true"></i>
          <div class="phone-empty-copy">
            <strong>{{ $t(view === 'lists' ? 'phone.emptyList' : activeId === today ? 'overview.noTasksToday' : 'phone.emptyDate') }}</strong>
            <span>{{ $t('phone.emptyHint') }}</span>
          </div>
        </div>
        <task-batch-selection v-else ref="batchSelection" mobile :id="activeId" :tasks="tasksFor(activeId)" :enabled="!quickActionPending && (view === 'week' || view === 'today')"
          v-slot="{ active, isSelected, toggle, eligible, pending, pressStart, pressMove, pressEnd, detailClick }">
          <component :is="rowListComponent" :tag="taskListMotion ? 'ul' : undefined" :name="taskListMotion ? 'week-row' : undefined" :css="taskListMotion ? true : undefined" class="phone-task-list" @before-leave="retireTaskRow" @after-leave="finishTaskRowLeave" @before-enter="restoreTaskRow" @after-enter="finishTaskRowEnter" @enter-cancelled="finishTaskRowEnter" @leave-cancelled="cancelTaskRowLeave" @click.capture="guardTaskMotionClick">
            <li v-for="(row, rowPosition) in sortingTasks ? sortableRows : openRows" :key="row.key" v-mobile-row-motion="taskListMotion" :data-phone-row-index="row.index" :data-phone-row-list="activeId" class="phone-task" :class="{ 'phone-task-done': row.task.checked, 'phone-task-actions-open': !active && quickActionTask === row.task }">
              <template v-if="sortingTasks">
                <button type="button" class="phone-icon phone-sort-handle" :data-sort-handle-index="row.index"
                  :aria-label="$t('phone.dragTask', { task: row.task.text })" :title="$t('phone.dragTask', { task: row.task.text })"
                  :aria-disabled="sortPending || undoPending" aria-keyshortcuts="ArrowUp ArrowDown"
                  @pointerdown="startSortDrag($event, row.task)" @pointermove="moveSortDrag" @pointerup="finishSortDrag"
                  @pointercancel="cancelSortDrag" @lostpointercapture="cancelSortDrag"
                  @keydown.up.prevent.stop="movePhoneTask(row.task, -1, $event.currentTarget)"
                  @keydown.down.prevent.stop="movePhoneTask(row.task, 1, $event.currentTarget)">
                  <i class="bi-grip-vertical" aria-hidden="true"></i>
                </button>
                <span class="phone-sort-task-name">{{ row.task.text }}</span>
                <div class="phone-sort-actions">
                  <button v-for="direction in [-1, 1]" :key="direction" type="button" class="phone-icon"
                    :data-sort-index="row.index" :data-sort-direction="direction"
                    :aria-label="$t(direction < 0 ? 'ui.moveListUp' : 'ui.moveListDown', { list: row.task.text })"
                    :aria-disabled="sortPending || undoPending || !sortableRows[rowPosition + direction]"
                    @click="movePhoneTask(row.task, direction, $event.currentTarget)">
                    <i :class="direction < 0 ? 'bi-chevron-up' : 'bi-chevron-down'" aria-hidden="true"></i>
                  </button>
                </div>
              </template>
              <template v-else>
              <label v-if="active && eligible(row.task)" class="phone-check"><input type="checkbox"
                :checked="isSelected(row.task)" :disabled="pending"
                :aria-label="$t('batch.pick', { task: row.task.text })" @change="toggle(row.task)"></label>
              <label v-else-if="!active" class="phone-check"><input type="checkbox" :checked="row.task.checked"
                :disabled="quickActionPending" :data-completion-index="row.index" :aria-label="$t('pwa.completeTask', { task: row.task.text })" @change="toggleTask(row.index, $event)"></label>
              <button class="phone-task-detail" type="button" :data-task-index="row.index" :aria-label="$t('pwa.taskDetails', { task: row.task.text })" :aria-description="cardDescriptions.get(row.task)" @pointerdown="startTaskDetailPress($event, row.task, pressStart)" @pointermove="pressMove" @pointerup="pressEnd" @pointercancel="pressEnd"
                @touchstart="startTaskSwipe($event, row.task, active)" @touchmove="moveTaskSwipe" @touchend="finishTaskSwipe($event, row.task, active)" @touchcancel="clearTaskSwipePreview(false)"
                @contextmenu="eligible(row.task) && view !== 'lists' && $event.preventDefault()"
                @click="clickTaskDetail($event, row, detailClick)" :disabled="quickActionPending || (active && (pending || !eligible(row.task)))">
                <span><span class="task-title-ink" :class="{ 'task-title-ink--done': row.task.checked, 'task-title-ink--sweeping': row.task.checked && isTaskStriking(row.task) }">{{ row.task.text }}</span></span>
                <task-card-meta :task="row.task" :show-alarm="$store.getters.config.notificationIndicator" show-color show-context />
              </button>
              <template v-if="!active && eligible(row.task)">
                <button type="button" class="phone-icon phone-row-action-toggle"
                  :aria-label="$t('phone.taskQuickActions', { task: row.task.text })" :aria-expanded="quickActionTask === row.task"
                  :aria-disabled="quickActionPending || undoPending" @click="toggleQuickActions(row.task, $event.currentTarget)"
                  @keydown.esc.stop.prevent="closeQuickActions(true)">
                  <i :class="quickActionTask === row.task ? 'bi-x-lg' : 'bi-three-dots'" aria-hidden="true"></i>
                </button>
                <Transition name="phone-actions" :css="false" @enter="enterRowDisclosure" @leave="leaveRowDisclosure"
                  @before-leave="retireTaskRow" @before-enter="restoreTaskRow" @leave-cancelled="restoreTaskRow" @after-leave="finishQuickActionLeave(row.task)">
                  <div v-if="quickActionTask === row.task || quickActionLeaving.has(row.task)" v-show="quickActionTask === row.task" class="phone-row-actions" role="group"
                    :aria-label="$t('phone.taskQuickActions', { task: row.task.text })" @keydown.esc.stop.prevent="closeQuickActions(true)">
                    <div class="phone-row-action-clip"><div class="phone-row-action-content">
                    <button v-for="destination in quickDateChoices(row.task)" :key="destination" type="button" class="phone-row-action"
                      :aria-label="$t(destination === 'today' ? 'todoDetails.moveToday' : 'todoDetails.moveTomorrow')"
                      :aria-disabled="quickActionPending || undoPending" @click="applyQuickAction(row.task, destination)">
                      <i :class="destination === 'today' ? 'bi-calendar3' : 'bi-calendar-plus'" aria-hidden="true"></i>{{ $t('ui.' + destination) }}
                    </button>
                    <button type="button" class="phone-row-action phone-row-action-danger" :aria-disabled="quickActionPending || undoPending"
                      @click="applyQuickAction(row.task, 'delete')"><i class="bi-trash" aria-hidden="true"></i>{{ $t('ui.remove') }}</button>
                    <p v-if="quickActionError" class="phone-error" role="alert">{{ $t('phone.saveError') }}</p>
                    </div></div>
                  </div>
                </Transition>
              </template>
              <i v-else class="bi-chevron-right phone-task-chevron" aria-hidden="true"></i>
              </template>
            </li>
          </component>
          <details v-if="doneRows.length && !sortingTasks" class="phone-completed" :open="completedOpen || completedLeaving">
            <summary ref="completedSummary" :aria-expanded="completedOpen" @click.prevent="toggleCompleted($event)">{{ $t('phone.completed', { count: doneRows.length }) }}</summary>
            <Transition name="phone-completed-panel" :css="false" @enter="enterCompletedDisclosure" @leave="leaveCompletedDisclosure"
              @before-leave="retireTaskRow" @before-enter="restoreTaskRow" @leave-cancelled="restoreTaskRow"
              @after-enter="finishCompletedEnter" @after-leave="finishCompletedLeave">
            <div v-if="completedOpen || completedLeaving" v-show="completedOpen" class="phone-completed-panel"><div class="phone-completed-clip">
            <component :is="rowListComponent" :tag="taskListMotion ? 'ul' : undefined" :name="taskListMotion ? 'week-row' : undefined" :css="taskListMotion ? true : undefined" class="phone-task-list" @before-leave="retireTaskRow" @after-leave="finishTaskRowLeave" @before-enter="restoreTaskRow" @after-enter="finishTaskRowEnter" @enter-cancelled="finishTaskRowEnter" @leave-cancelled="cancelTaskRowLeave" @click.capture="guardTaskMotionClick">
              <li v-for="row in doneRows" :key="row.key" v-mobile-row-motion="taskListMotion" :data-phone-row-index="row.index" :data-phone-row-list="activeId" class="phone-task phone-task-done" :class="{ 'phone-task-actions-open': !active && quickActionTask === row.task }">
                <label v-if="active && eligible(row.task)" class="phone-check"><input type="checkbox"
                  :checked="isSelected(row.task)" :disabled="pending"
                  :aria-label="$t('batch.pick', { task: row.task.text })" @change="toggle(row.task)"></label>
                <label v-else-if="!active" class="phone-check"><input type="checkbox" checked
                  :disabled="quickActionPending" :data-completion-index="row.index" :aria-label="$t('pwa.completeTask', { task: row.task.text })" @change="toggleTask(row.index, $event)"></label>
                <button class="phone-task-detail" type="button" :data-task-index="row.index" :aria-label="$t('pwa.taskDetails', { task: row.task.text })" :aria-description="cardDescriptions.get(row.task)" @pointerdown="startTaskDetailPress($event, row.task, pressStart)" @pointermove="pressMove" @pointerup="pressEnd" @pointercancel="pressEnd"
                @touchstart="startTaskSwipe($event, row.task, active)" @touchmove="moveTaskSwipe" @touchend="finishTaskSwipe($event, row.task, active)" @touchcancel="clearTaskSwipePreview(false)"
                @contextmenu="eligible(row.task) && view !== 'lists' && $event.preventDefault()"
                @click="clickTaskDetail($event, row, detailClick)" :disabled="quickActionPending || (active && (pending || !eligible(row.task)))">
                  <span><span class="task-title-ink" :class="{ 'task-title-ink--done': row.task.checked, 'task-title-ink--sweeping': row.task.checked && isTaskStriking(row.task) }">{{ row.task.text }}</span></span>
                  <task-card-meta :task="row.task" :show-alarm="$store.getters.config.notificationIndicator" show-color show-context />
                </button>
                <template v-if="!active && eligible(row.task)">
                <button type="button" class="phone-icon phone-row-action-toggle"
                  :aria-label="$t('phone.taskQuickActions', { task: row.task.text })" :aria-expanded="quickActionTask === row.task"
                  :aria-disabled="quickActionPending || undoPending" @click="toggleQuickActions(row.task, $event.currentTarget)"
                  @keydown.esc.stop.prevent="closeQuickActions(true)">
                  <i :class="quickActionTask === row.task ? 'bi-x-lg' : 'bi-three-dots'" aria-hidden="true"></i>
                </button>
                <Transition name="phone-actions" :css="false" @enter="enterRowDisclosure" @leave="leaveRowDisclosure"
                  @before-leave="retireTaskRow" @before-enter="restoreTaskRow" @leave-cancelled="restoreTaskRow" @after-leave="finishQuickActionLeave(row.task)">
                  <div v-if="quickActionTask === row.task || quickActionLeaving.has(row.task)" v-show="quickActionTask === row.task" class="phone-row-actions" role="group"
                    :aria-label="$t('phone.taskQuickActions', { task: row.task.text })" @keydown.esc.stop.prevent="closeQuickActions(true)">
                    <div class="phone-row-action-clip"><div class="phone-row-action-content">
                    <button v-for="destination in quickDateChoices(row.task)" :key="destination" type="button" class="phone-row-action"
                      :aria-label="$t(destination === 'today' ? 'todoDetails.moveToday' : 'todoDetails.moveTomorrow')"
                      :aria-disabled="quickActionPending || undoPending" @click="applyQuickAction(row.task, destination)">
                      <i :class="destination === 'today' ? 'bi-calendar3' : 'bi-calendar-plus'" aria-hidden="true"></i>{{ $t('ui.' + destination) }}
                    </button>
                    <button type="button" class="phone-row-action phone-row-action-danger" :aria-disabled="quickActionPending || undoPending"
                      @click="applyQuickAction(row.task, 'delete')"><i class="bi-trash" aria-hidden="true"></i>{{ $t('ui.remove') }}</button>
                    <p v-if="quickActionError" class="phone-error" role="alert">{{ $t('phone.saveError') }}</p>
                    </div></div>
                  </div>
                </Transition>
              </template>
              <i v-else class="bi-chevron-right phone-task-chevron" aria-hidden="true"></i>
              </li>
            </component>
            </div></div>
            </Transition>
          </details>
        </task-batch-selection>
      </section>
    </div>

    <p class="visually-hidden" aria-live="polite" aria-atomic="true">{{ taskAnnouncement }}</p>
    <div class="phone-bottom">
      <button v-if="ready" class="phone-add" type="button" @click="$emit('quick-add', captureContext())">
        <i class="bi-plus-lg" aria-hidden="true"></i><span>{{ $t('pwa.addTask') }}</span>
      </button>
      <nav ref="dock" class="phone-navigation" :class="{ 'phone-navigation--compact': dockCollapsed }"
        :aria-label="$t('pwa.plannerViews')" @pointerdown="startDockGesture" @pointerup="finishDockGesture"
        @pointercancel="dockPointer = null" @pointerleave="cancelDockWhenOutside" @click.capture="discardDockSwipeClick">
        <Transition name="phone-dock-pages">
        <div v-show="!dockCollapsed" ref="dockPages" class="phone-dock-destinations" id="phone-dock-pages"
          :inert="dockCollapsed ? '' : undefined" :aria-hidden="dockCollapsed ? 'true' : undefined"
          :style="{ '--dock-tab': Math.max(0, tabs.findIndex((tab) => tab.id === view)), '--dock-count': tabs.length }">
          <button v-for="tab in tabs" :key="tab.id" type="button" :aria-current="tab.id === view ? 'page' : undefined" @click="navigateDock(tab.id)">
            <span class="phone-nav-icon"><i :class="tab.icon" aria-hidden="true"></i></span><span>{{ $t('phone.' + tab.id) }}</span>
          </button>
        </div>
        </Transition>
        <button ref="dockToggle" class="phone-dock-toggle" type="button" :aria-expanded="!dockCollapsed"
          aria-controls="phone-dock-pages" :aria-label="dockCollapsed ? $t('phone.expandDock', { page: $t('phone.' + view) }) : $t('phone.collapseDock')"
          @click="setDock(!dockCollapsed, true)">
          <span class="phone-dock-compact-content" aria-hidden="true">
            <span class="phone-nav-icon"><i :class="activeTab?.icon" aria-hidden="true"></i></span>
            <span class="phone-dock-label">{{ $t('phone.' + view) }}</span>
          </span>
          <i class="bi-chevron-down phone-dock-chevron" aria-hidden="true"></i>
        </button>
      </nav>
    </div>

    <list-clipboard ref="listClipboard" />
    <dialog ref="composer" class="phone-composer app-native-dialog" @close="composerClosed" @cancel="cancelComposer" aria-labelledby="phone-composer-title">
      <form @submit.prevent="saveDraft">
        <div class="phone-composer-heading">
          <h2 id="phone-composer-title">{{ $t(mode === 'rename' ? 'phone.renameList' : 'phone.newList') }}</h2>
          <button type="button" class="phone-icon" :aria-label="$t('phone.close')" @click="closeComposer()" :disabled="saving"><i class="bi-x-lg" aria-hidden="true"></i></button>
        </div>
        <label class="visually-hidden" for="phone-draft">{{ $t('phone.listName') }}</label>
        <input id="phone-draft" ref="draftInput" v-model="draft" type="text" :maxlength="maxListNameLength"
          :placeholder="$t('phone.listName')" enterkeyhint="done" autocomplete="off" autofocus
          :disabled="saving" @keydown="draftKeys" @compositionstart="draftComposing = true" @compositionend="draftComposing = false" @blur="draftComposing = false">
        <button class="phone-save" type="submit" :disabled="!validDraftName || saving">{{ $t('phone.save') }}</button>
        <p v-if="saveError" class="phone-error" role="alert">{{ $t(saveError) }}</p>
      </form>
    </dialog>
  </section>
</template>

<script>
import plannerCalendar from "./plannerCalendar.vue";
import { TransitionGroup } from "vue";
import listClipboard from "./listClipboard.vue";
import { normalizedListName, MAX_LIST_NAME_LENGTH } from "../helpers/customListName.mjs";
import { filterListNames } from "../helpers/filterListNames.mjs";
import taskBatchSelection from "./taskBatchSelection.vue";
import taskCardMeta from "./taskCardMeta.vue";
import { taskCardPresentation } from "../helpers/taskCardPresentation.mjs";
import moment from "moment";
import loadingIndicator from "./loadingIndicator.vue";
import { mobileStartup, visibleViews } from "../helpers/startupView.mjs";
import { compactPreview, demoMode, nextReviewPreview, profileStorage } from "../platform/workspaceProfile.js";
import { Modal } from "bootstrap";
import { celebrateToday } from "../helpers/dailyConfetti.mjs";
import { completionCue, microFeedback, allowsMotion } from "../helpers/uiMotion.mjs";
import { closeNativeDialog, cancelNativeDialogExit, isNativeDialogExiting } from "../helpers/nativeDialogMotion.mjs";
import { listProgress } from "../helpers/listProgress.mjs";
import { createMobileDateLabeler } from "../helpers/mobileDateLabels.mjs";
import { plannerDateRange, readWeekSummaries, dayWorkload } from "../helpers/plannerOverview.mjs";
import { withDb } from "../repositories/withDb.js";
import { nextDockScroll, dockSwipe } from "../helpers/dockMotion.mjs";
import { weekSwipe, weekSwipeCancelled } from "../helpers/weekSwipe.mjs";
import { createPointerReorder } from "../helpers/pointerReorder.mjs";
import repeatingEvents from "../helpers/repeatingEvents.js";
import { taskPosition, offerTaskUndo, taskUndo, taskUndoInProgress } from "../helpers/taskUndo.js";
import { reuseUnchangedTaskRows } from "../helpers/taskUndoPlan.mjs";
import toDoListRepository from "../repositories/toDoListRepository";
import notifications from "../helpers/notifications";
import { persistQuickCompletion, pendingTaskCompletion } from "../helpers/quickTaskCompletion.js";
import { isTaskStriking, markTaskStrike } from "../helpers/taskStrike.js";
import customListRepository from "../repositories/customToDoListIdsRepository.js";
import tasksHelper from "../helpers/tasksHelper.js";
import { captureViewport } from "../helpers/captureViewport.mjs";
import { mobileCaptureContext } from "../helpers/quickCapture.mjs";
import { findSearchTaskIndex, mobileSearchTarget, readStoredTaskList } from "../helpers/globalSearch.mjs";
import { mobileRowMotion, prepareMobileCompletionMotion } from "../helpers/mobileRowMotion.js";
import { createTaskRowHandoff, phoneTaskRowKey } from "../helpers/taskRowHandoff.mjs";

// The gesture translation is separate from the completion list's FLIP
// transform. Weak keys avoid retaining any retired task row.
const taskSwipeSettles = new WeakMap();
function stopTaskSwipeSettle(row) {
  taskSwipeSettles.get(row)?.cancel();
  taskSwipeSettles.delete(row);
}

// Keep each retiring disclosure's actual painted geometry until Vue hands it
// back to the next transition. Separate records let two row menus crossfade
// without changing the task list or exposing stale controls.
const disclosurePaint = new WeakMap();
const disclosureAnimations = new WeakMap();
const disclosureClasses = ["phone-actions-enter-active", "phone-actions-leave-active", "phone-completed-panel-enter-active", "phone-completed-panel-leave-active"];
function clearDisclosurePaint(el) {
  for (const name of ["height", "grid-template-rows", "opacity", "translate", "overflow"]) el.style.removeProperty(name);
  el.classList.remove(...disclosureClasses);
}
function cancelDisclosureAnimation(el) {
  const record = disclosureAnimations.get(el);
  disclosureAnimations.delete(el);
  record?.animations.forEach(animation => animation.cancel());
}
function freezeDisclosure(el) {
  if (!el || !allowsMotion() || !el.getClientRects().length || getComputedStyle(el).display === "none") return;
  const css = getComputedStyle(el);
  const row = el.classList.contains("phone-row-actions");
  const paint = {height: parseFloat(css.height) || 0, opacity: Number(css.opacity), x: parseFloat(css.translate) || 0};
  disclosurePaint.set(el, paint);
  el.style.height = paint.height + "px";
  el.style.overflow = "clip";
  if (row) {
    el.style.opacity = String(paint.opacity);
    el.style.translate = paint.x + "px 0px";
  }
  cancelDisclosureAnimation(el);
  el.classList.remove(...disclosureClasses);
}
function animateDisclosure(el, open, done, enabled) {
  const origin = disclosurePaint.get(el);
  disclosurePaint.delete(el);
  cancelDisclosureAnimation(el);
  clearDisclosurePaint(el);
  if (!enabled || !allowsMotion() || typeof el.animate !== "function" ||
      !el.getClientRects().length || getComputedStyle(el).display === "none") { done(); return; }
  const css = getComputedStyle(el);
  const full = parseFloat(css.height) || 0;
  if (!full) { done(); return; }
  const row = el.classList.contains("phone-row-actions");
  const from = origin || (open ? {height: 0, opacity: 0, x: 6} : {height: full, opacity: 1, x: 0});
  const to = open ? {height: full, opacity: 1, x: 0} : {height: 0, opacity: 0, x: 6};
  const easing = row ? "cubic-bezier(.22,.68,.32,1)" :
    css.getPropertyValue("--motion-enter").trim() || "cubic-bezier(.2,.7,.25,1)";
  el.classList.add((row ? "phone-actions" : "phone-completed-panel") + (open ? "-enter-active" : "-leave-active"));
  el.style.overflow = "clip";
  const run = (frames, duration, curve) => el.animate(frames, {duration: Math.max(40, duration), easing: curve, fill: "both"});
  const duration = 220 * Math.min(1, Math.abs(to.height - from.height) / Math.max(full, from.height, 1));
  const animations = [];
  if (row) {
    el.style.height = from.height + "px";
    animations.push(run([{height: from.height + "px"}, {height: to.height + "px"}], duration, easing));
  } else {
    // The archive's intrinsic size can change while its nested row menu
    // retires. Use its exact painted fraction, not a stale pixel destination.
    const fraction = Math.max(0, Math.min(1, from.height / full));
    const track = fraction + "fr";
    el.style.gridTemplateRows = track;
    animations.push(run([{gridTemplateRows: track}, {gridTemplateRows: open ? "1fr" : "0fr"}], duration, easing));
  }
  if (row) {
    el.style.opacity = String(from.opacity);
    el.style.translate = from.x + "px 0px";
    animations.push(
      run([{opacity: from.opacity}, {opacity: to.opacity}], 190 * Math.abs(to.opacity - from.opacity), "ease"),
      run([{translate: from.x + "px 0px"}, {translate: to.x + "px 0px"}], 200 * Math.abs(to.x - from.x) / 6, easing),
    );
  }
  const record = {animations, finish: () => {
    if (disclosureAnimations.get(el) !== record) return;
    disclosureAnimations.delete(el);
    done();
    animations.forEach(animation => animation.cancel());
    clearDisclosurePaint(el);
  }};
  disclosureAnimations.set(el, record);
  Promise.allSettled(animations.map(animation => animation.finished)).then(record.finish);
}

export default {
  components: { loadingIndicator, taskBatchSelection, taskCardMeta, plannerCalendar, listClipboard },
  directives: { mobileRowMotion },
  emits: ["quick-add", "search", "composer-active", "composer-return-focus"],
  props: { ready: Boolean, composerOnly: Boolean },
  data() {
    const today = moment().format("YYYYMMDD");
    let saved;
    try { saved = JSON.parse(profileStorage.getItem("mobile-last-view")); } catch { saved = null; }
    const initial = mobileStartup(this.$store.getters.config, saved,
      this.$store.getters.cTodoListIds.map((list) => list.listId), today,
      (value) => typeof value === "string" && moment(value, "YYYYMMDD", true).isValid());
    return {
      compactPreview, demoMode, nextReviewPreview, today, ...initial, pendingDays: new Map(), loadedDays: new Set(),
      draft: "", draftComposing: false, filterComposing: false, dayTimer: 0, mode: "list", saving: false, saveError: false, taskKeys: new WeakMap(), rowHandoff: createTaskRowHandoff(phoneTaskRowKey),
      dockCollapsed: false, dockY: 0, dockDirection: 0, dockDistance: 0,
      dockHoldUntil: 0, dockPointer: null, dockClickUntil: 0,
      dockNavigationRevision: 0, dockPagePositions: new Map(),
      sortingTasks: false, sortPending: false, sortError: false,
      quickActionTask: null, quickActionOrigin: null, quickActionPending: false, quickActionError: false,
      quickActionLeaving: new Map(),
      taskTouch: null, swipeClick: null, noticePaddingPointer: null, noticePaddingTimer: 0,
      taskAnnouncement: "", taskListMotion: allowsMotion(), completedExpanded: null, completedLeaving: false, completedManualMotion: false, completedPreferences: new Map(), completionFocus: null, completionMotionTimer: 0, completionMotionCleanup: null, completionSourceRect: null,
      weekSceneDirection: 0, taskSceneDirection: 0, returningToLists: false, weekTouch: null, listReturnContext: null,
      weekSummary: {}, weekSummaryGeneration: 0, listCopyFeedback: false, listCopyTimer: 0, listCopyGeneration: 0, listQuery: "", maxListNameLength: MAX_LIST_NAME_LENGTH,
    };
  },
  computed: {
    validDraftName() { return normalizedListName(this.draft); },
    languageTag() { return this.$i18n.locale === "zh_cn" ? "zh-CN" : "en"; },
    dateLabeler() { return createMobileDateLabeler(this.languageTag); },
    // Vue TransitionGroup records every child rectangle even with css=false.
    // A plain keyed list is enough when the system requests reduced motion.
    rowListComponent() { return this.taskListMotion ? TransitionGroup : "ul"; },
    brandLogo() { return process.env.BASE_URL + "img/logo-color.svg"; },
    config() { return this.$store.getters.config; },
    availableViews() { return visibleViews(this.config); },
    tabs() {
      return [
        ...(this.availableViews.calendar ? [{ id: "today", icon: "bi-sun" }, { id: "week", icon: "bi-calendar-week" }] : []),
        ...(this.availableViews.customList ? [{ id: "lists", icon: "bi-list-ul" }] : []),
      ];
    },
    activeTab() { return this.tabs.find((tab) => tab.id === this.view); },
    lists() { return this.$store.getters.cTodoListIds; },
    filteredLists() { return filterListNames(this.lists, this.listQuery, this.$t("phone.untitled")); },
    listSummaries() {
      if (this.view !== "lists" || this.pickedList) return {};
      const loaded = this.$store.getters.todoLists;
      return Object.fromEntries(this.filteredLists.flatMap(({ listId }) => {
        if (!Array.isArray(loaded[listId])) return [];
        const summary = listProgress(loaded[listId]);
        return [[listId, { ...summary, pending: summary.total - summary.completed }]];
      }));
    },
    selectedList() { return this.lists.find((list) => list.listId === this.pickedList); },
    activeId() { return this.view === "today" ? this.today : this.view === "week" ? this.pickedDay : this.selectedList?.listId; },
    isLoaded() {
      if (!this.activeId || !this.ready) return false;
      if (this.view === "lists") return Array.isArray(this.$store.getters.todoLists[this.activeId]);
      return this.loadedDays.has(this.activeId);
    },
    pickedDate() { return moment(this.pickedDay, "YYYYMMDD").toDate(); },
    weekStart() {
      const date = moment(this.pickedDay, "YYYYMMDD");
      return this.config.weekStartOnMonday ? date.startOf("isoWeek") : date.day(0);
    },
    weekKey() { return this.weekStart.format("YYYYMMDD"); },
    weekSceneStyle() { return { "--phone-scene-x": `${10 * this.weekSceneDirection}px`, "--phone-scene-y": "0px" }; },
    taskSceneStyle() {
      return { "--phone-scene-x": `${8 * this.taskSceneDirection}px`, "--phone-scene-y": this.taskSceneDirection ? "0px" : "4px" };
    },
    listIndexSceneStyle() { return this.returningToLists ? { "--phone-scene-x": "-8px", "--phone-scene-y": "0px" } : null; },
    days() { return Array.from({ length: 7 }, (_, offset) => this.weekStart.clone().add(offset, "day").format("YYYYMMDD")); },
    weekCaption() {
      return plannerDateRange(this.weekKey, 7, false, this.languageTag);
    },
    weekWorkload() {
      if (this.view !== "week") return {};
      const { todoLists, repeatingEventDateCache, repeatingEventByDate, repeatingEventList } = this.$store.getters;
      return Object.fromEntries(this.days.map(day => {
        const live = todoLists[day], stored = this.weekSummary[day];
        if (!Array.isArray(live) && !stored) return [day, null];
        return [day, dayWorkload(Array.isArray(live) ? live : stored.tasks,
          repeatingEventDateCache[day] || [], repeatingEventByDate[day] || stored?.occurrences || {}, repeatingEventList)];
      }));
    },
    selectedDayWorkload() { return this.weekWorkload[this.pickedDay] || null; },
    sectionTitle() {
      if (this.view === "lists") return this.selectedList?.listName || this.$t("phone.untitled");
      return this.view === "today" ? this.$t("phone.tasks") : this.displayDate(this.pickedDay);
    },
    taskRows() { return this.tasksFor(this.activeId).map((task, index) => ({ task, index, key: this.taskKey(task) })); },
    sortableRows() { return this.taskRows.filter(row => !row.task.checked); },
    canSortTasks() { return this.view === "lists" && !!this.selectedList && this.isLoaded && !this.config.autoReorderTasks && this.sortableRows.length > 1; },
    undoPending() { return taskUndoInProgress.value; },
    tomorrowId() { return moment(this.today, "YYYYMMDD").add(1, "day").format("YYYYMMDD"); },
    openRows() {
      return this.taskRows.filter((row) => !row.task.checked || (this.taskListMotion && isTaskStriking(row.task)));
    },
    doneRows() {
      return this.taskRows.filter((row) => row.task.checked && !(this.taskListMotion && isTaskStriking(row.task)));
    },
    completedOpen() { return this.completedExpanded ?? this.completedPreferences.get(this.activeId) ?? !this.openRows.length; },
    // Derive accessible metadata only for rows actually shown. Opening an
    // action menu, scrolling the dock or changing selection should not count
    // every unrelated task's subtasks again.
    cardDescriptions() {
      const rows = this.completedOpen ? [...this.openRows, ...this.doneRows] : this.openRows;
      const showAlarm = this.$store.getters.config.notificationIndicator;
      return new Map(rows.map(({ task }) => [task, this.describeTaskCard(task, showAlarm)]));
    },
    progress() { return listProgress(this.tasksFor(this.activeId)); },
    percentage() { return this.progress.total ? Math.round(this.progress.completed / this.progress.total * 100) : 0; },
  },
  watch: {
    ready: { immediate: true, handler() { this.loadCurrent(); this.loadWeekOverview(); } },
    composerOnly: { flush: "post", handler() {
      const dialog = this.$refs.composer, input = this.$refs.draftInput;
      if (!dialog?.open || !input) return;
      // A media-query change can briefly hide the parent before Vue applies
      // the composer-only layout. Restore the native dialog's input focus
      // only if that handoff lost focus, keeping its live selection.
      const active = document.activeElement;
      if (active === dialog || !dialog.contains(active)) {
        const start = input.selectionStart, end = input.selectionEnd, direction = input.selectionDirection;
        input.focus({ preventScroll: true });
        if (start != null) input.setSelectionRange(start, end, direction || "none");
      }
      this.updateComposerViewport();
    } },
    canSortTasks(value) { if (!value) this.sortingTasks = false; },
    activeId() { this.listCopyGeneration++; this.cancelSortDrag(); this.clearWeekSwipePreview(false); this.clearCompletionMotionWindow(); this.closeQuickActions(); this.settleMobileDisclosures(); this.quickActionLeaving.clear(); this.clearTaskSwipePreview(false); this.swipeClick = null; this.sortingTasks = this.sortError = false; clearTimeout(this.listCopyTimer); this.listCopyFeedback = false; this.completedExpanded = null; this.completedLeaving = this.completedManualMotion = false; this.completionFocus = null; this.loadCurrent(); },
    doneRows(rows) {
      if (!rows.length) this.completedLeaving = this.completedManualMotion = false;
      this.$nextTick(this.restoreCompletionFocus);
    },
    sortingTasks(sorting) { if (sorting) this.completedLeaving = this.completedManualMotion = false; else this.cancelSortDrag(); },
    taskRows(rows) {
      if (!this.quickActionPending && this.quickActionTask && !rows.some(row => row.task === this.quickActionTask)) this.closeQuickActions();
    },
    view() { this.listCopyGeneration++; if (this.view !== "lists") this.listQuery = ""; this.rememberView(); this.loadWeekOverview(); },
    weekKey() { this.clearWeekSwipePreview(false); this.loadWeekOverview(); },
    pickedDay() { this.rememberView(); },
    pickedList() { this.rememberView(); },
    tabs(tabs) {
      if (!tabs.some((tab) => tab.id === this.view)) this.changeView(tabs[0].id);
    },
  },
  mounted() {
    this.sortDragController = createPointerReorder({
      enabled: () => this.sortingTasks && this.canSortTasks && !this.sortPending && !this.undoPending,
      context: () => this.activeId, rows: () => this.sortableRows,
      rowSelector: ".phone-task[data-phone-row-index]", listSelector: ".phone-task-list",
      rowIndex: row => Number(row.dataset.phoneRowIndex),
      bounds: () => this.sortDragBounds(),
      scrollBy: delta => {
        const before = window.scrollY;
        window.scrollBy({ top: delta, behavior: "instant" });
        return window.scrollY - before;
      },
      drop: (task, target, after, origin) => this.reorderPhoneTask(task, target, after, origin),
    });
    this.dockY = this.scrollPosition();
    this.refreshToday();
    document.addEventListener("visibilitychange", this.refreshToday);
    document.addEventListener("touchstart", this.cancelWeekMultiTouch, { capture: true, passive: true });
    document.addEventListener("pointerdown", this.dismissQuickActionsOutside, true);
    document.addEventListener("click", this.dismissQuickActionsOutside);
    document.addEventListener("pointerup", this.releaseNoticePadding, true);
    document.addEventListener("pointercancel", this.releaseNoticePadding, true);
    document.addEventListener("click", this.finishNoticePadding);
    window.addEventListener("blur", this.clearNoticePadding);
    window.addEventListener("focus", this.refreshToday);
    window.addEventListener("focus", this.loadWeekOverview);
    window.addEventListener("scroll", this.onDockScroll, { passive: true });
    this.motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.motionPreference.addEventListener?.("change", this.updateMotionPreference);
  },
  beforeUnmount() {
    this.settleMobileDisclosures(true);
    this.rowHandoff.clear();
    this.cancelSortDrag();
    this.clearWeekSwipePreview(false);
    this.clearTaskSwipePreview(false);
    this.clearCompletionMotionWindow();
    cancelNativeDialogExit(this.$refs.composer);
    this.cancelComposerRetirement();
    this.stopComposerViewport();
    clearTimeout(this.listCopyTimer);
    clearTimeout(this.dayTimer);
    document.removeEventListener("visibilitychange", this.refreshToday);
    document.removeEventListener("touchstart", this.cancelWeekMultiTouch, true);
    document.removeEventListener("pointerdown", this.dismissQuickActionsOutside, true);
    document.removeEventListener("click", this.dismissQuickActionsOutside);
    document.removeEventListener("pointerup", this.releaseNoticePadding, true);
    document.removeEventListener("pointercancel", this.releaseNoticePadding, true);
    document.removeEventListener("click", this.finishNoticePadding);
    window.removeEventListener("blur", this.clearNoticePadding);
    this.clearNoticePadding();
    window.removeEventListener("focus", this.refreshToday);
    window.removeEventListener("focus", this.loadWeekOverview);
    this.weekSummaryGeneration++;
    window.removeEventListener("scroll", this.onDockScroll);
    this.motionPreference?.removeEventListener?.("change", this.updateMotionPreference);
  },
  methods: {
    isTaskStriking,
    listProgress,
    enterRowDisclosure(el, done) { animateDisclosure(el, true, done, this.taskListMotion); },
    leaveRowDisclosure(el, done) { animateDisclosure(el, false, done, this.taskListMotion); },
    enterCompletedDisclosure(el, done) { animateDisclosure(el, true, done, this.completedManualMotion && this.taskListMotion); },
    leaveCompletedDisclosure(el, done) { animateDisclosure(el, false, done, this.completedManualMotion && this.taskListMotion); },
    settleMobileDisclosures(discard = false) {
      this.$el?.querySelectorAll?.(".phone-row-actions, .phone-completed-panel").forEach(el => {
        if (!discard) disclosureAnimations.get(el)?.finish();
        cancelDisclosureAnimation(el);
        disclosurePaint.delete(el);
        clearDisclosurePaint(el);
      });
    },
    toggleCompleted(event) {
      if (!this.activeId) return;
      // The archive header can slide under the just-activated checkbox. A
      // repeat pointer tap in that old hit area during the same row motion
      // must not collapse the archive. Other header taps and keyboard
      // activations remain available, including after the motion settles.
      const source = this.completionSourceRect;
      if (event?.detail && source && this.taskListMotion &&
          event.clientX >= source.left && event.clientX <= source.right &&
          event.clientY >= source.top && event.clientY <= source.bottom &&
          this.$el.querySelector(".phone-task.week-row-move, .phone-task.week-row-leave-active, .task-title-ink--sweeping")) return;
      const next = !this.completedOpen;
      if (this.taskListMotion) freezeDisclosure(this.$refs.completedSummary?.parentElement?.querySelector('.phone-completed-panel'));
      this.closeQuickActions();
      // Keep native details open until the explicit close animation finishes.
      // The collapsing content is inert immediately and is unmounted afterward.
      this.completedManualMotion = this.taskListMotion;
      this.completedLeaving = !next && this.taskListMotion;
      if (!next && this.$refs.completedSummary?.parentElement?.querySelector(".phone-completed-panel")?.contains(document.activeElement))
        this.$refs.completedSummary.focus({ preventScroll: true });
      // Remember only deliberate toggles, not automatic reveal for all-done,
      // search results or reopening a task. Bound this tab-local cache.
      this.completedPreferences.delete(this.activeId);
      this.completedPreferences.set(this.activeId, next);
      if (this.completedPreferences.size > 64) {
        this.completedPreferences.delete(this.completedPreferences.keys().next().value);
      }
      this.completedExpanded = null;
    },
    finishCompletedEnter() {
      if (this.completedOpen) this.completedLeaving = this.completedManualMotion = false;
    },
    finishCompletedLeave() {
      if (!this.completedOpen) this.completedLeaving = this.completedManualMotion = false;
    },
    async loadWeekOverview() {
      if (!this.ready || this.view !== "week") return;
      const generation = ++this.weekSummaryGeneration;
      const days = this.days.slice();
      try {
        const result = await withDb(db => readWeekSummaries(db, days));
        if (generation === this.weekSummaryGeneration) this.weekSummary = result;
      } catch {
        if (generation === this.weekSummaryGeneration) this.weekSummary = {};
      }
    },
    daySummary(day) { return this.weekWorkload[day] || null; },
    weekDayLabel(day) {
      const summary = this.daySummary(day), label = this.displayDate(day);
      return summary ? label + " · " + this.$t("overview.dayWorkload", summary) : label;
    },
    selectWeekDate(day) {
      if (this.pickedDay === day) return;
      const direction = day > this.pickedDay ? 1 : -1;
      this.taskSceneDirection = direction;
      if (!this.days.includes(day)) this.weekSceneDirection = direction;
      this.pickedDay = day;
    },
    focusWeekDay() {
      this.$nextTick(() => this.$refs.weekGrid?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }));
    },
    jumpToToday() {
      this.selectWeekDate(this.today);
      this.focusWeekDay();
    },
    pickCalendarDay(date) {
      if (date instanceof Date && Number.isFinite(date.getTime())) this.selectWeekDate(moment(date).format("YYYYMMDD"));
    },
    cancelWeekMultiTouch(event) {
      if (event.touches.length !== 1) {
        this.cancelSortDrag();
        this.clearWeekSwipePreview(false);
        this.clearTaskSwipePreview(false);
      }
    },
    startWeekSwipe(event) {
      this.clearWeekSwipePreview(false);
      if (event.touches.length !== 1) return;
      const touch = event.touches[0], grid = event.currentTarget;
      stopTaskSwipeSettle(grid);
      const rect = grid.getBoundingClientRect();
      this.weekTouch = { id: touch.identifier, x: touch.clientX, y: touch.clientY, grid,
        left: -Math.min(12, Math.max(0, rect.left)), right: Math.min(12, Math.max(0, innerWidth - rect.right)) };
    },
    setWeekSwipePreview(start, delta = 0) {
      const grid = start.grid, week = grid.closest(".phone-week");
      if (!delta) {
        week?.removeAttribute("data-week-swipe-preview");
        grid.style.removeProperty("--phone-week-swipe-offset");
        return;
      }
      week?.setAttribute("data-week-swipe-preview", delta < 0 ? "next" : "previous");
      const offset = allowsMotion() ? Math.max(start.left, Math.min(start.right, delta * .22)) : 0;
      grid.style.setProperty("--phone-week-swipe-offset", offset + "px");
    },
    clearWeekSwipePreview(settle = false) {
      const start = this.weekTouch;
      this.weekTouch = null;
      if (!start?.grid) return start;
      const grid = start.grid, offset = parseFloat(grid.style.getPropertyValue("--phone-week-swipe-offset")) || 0;
      this.setWeekSwipePreview(start);
      if (settle && offset && allowsMotion() && grid.isConnected && grid.animate) {
        stopTaskSwipeSettle(grid);
        try {
          const animation = grid.animate([{ translate: offset + "px 0" }, { translate: "0px 0" }],
            { duration: 155, easing: "cubic-bezier(.22,.68,.32,1)" });
          taskSwipeSettles.set(grid, animation);
          const done = () => { if (taskSwipeSettles.get(grid) === animation) taskSwipeSettles.delete(grid); };
          animation.finished.then(done, done);
        } catch { /* Grid already returned to its original position. */ }
      }
      return start;
    },
    moveWeekSwipe(event) {
      const start = this.weekTouch;
      if (!start) return;
      const touch = event.touches[0];
      if (event.touches.length !== 1 || touch.identifier !== start.id || !start.grid.isConnected ||
          weekSwipeCancelled(start, { x: touch.clientX, y: touch.clientY })) {
        this.clearWeekSwipePreview(false);
        return;
      }
      const delta = touch.clientX - start.x, x = Math.abs(delta), y = Math.abs(touch.clientY - start.y);
      // A clear horizontal drag previews direction without changing the date.
      // Vertical movement and pinch zoom retain their native behavior.
      if (x >= 12 && x >= y * 1.5) {
        if (event.cancelable) event.preventDefault();
        this.setWeekSwipePreview(start, delta);
      } else this.setWeekSwipePreview(start);
    },
    finishWeekSwipe(event) {
      const start = this.weekTouch;
      const touch = start && !event.touches.length && this.view === "week" &&
        Array.from(event.changedTouches).find(t => t.identifier === start.id);
      const direction = touch ? weekSwipe(start, { x: touch.clientX, y: touch.clientY }) : 0;
      this.clearWeekSwipePreview(!direction && !!touch);
      if (!direction) return;
      // Suppress the synthetic tap on a day button only for a decided swipe.
      if (event.cancelable) event.preventDefault();
      this.shiftWeek(direction);
    },
    startTaskDetailPress(event, task, pressStart) {
      // A new primary contact is not the compatibility click of an earlier
      // row swipe. Retain the existing long-press/selection handler.
      if (event.isPrimary && event.button === 0) this.swipeClick = null;
      pressStart(event, task);
    },
    startTaskSwipe(event, task, active) {
      this.clearTaskSwipePreview(false);
      this.swipeClick = null;
      if (active || this.quickActionPending || this.undoPending || this.sortingTasks || task.repeatingEvent != null || event.touches.length !== 1) return;
      const touch = event.touches[0], row = event.currentTarget.closest(".phone-task");
      if (!row || row.classList.contains("week-row-move") || row.classList.contains("week-row-leave-active")) return;
      stopTaskSwipeSettle(row);
      const rect = row.getBoundingClientRect();
      this.taskTouch = { task, row, id: touch.identifier, x: touch.clientX, y: touch.clientY,
        left: -Math.min(20, Math.max(0, rect.left)), right: Math.min(12, Math.max(0, innerWidth - rect.right)) };
    },
    clearTaskSwipePreview(settle = false) {
      const start = this.taskTouch;
      this.taskTouch = null;
      if (!start?.row) return start;
      const row = start.row, offset = parseFloat(row.style.getPropertyValue("--phone-task-swipe-offset")) || 0;
      row.removeAttribute("data-phone-swipe-preview");
      row.style.removeProperty("--phone-task-swipe-offset");
      if (settle && offset && this.taskListMotion && row.isConnected && row.animate) {
        stopTaskSwipeSettle(row);
        try {
          const animation = row.animate([{ translate: offset + "px 0" }, { translate: "0px 0" }],
            { duration: 155, easing: "cubic-bezier(.22,.68,.32,1)" });
          taskSwipeSettles.set(row, animation);
          const done = () => { if (taskSwipeSettles.get(row) === animation) taskSwipeSettles.delete(row); };
          animation.finished.then(done, done);
        } catch { /* The row is already at its original position. */ }
      }
      return start;
    },
    moveTaskSwipe(event) {
      const start = this.taskTouch;
      if (!start) return;
      const touch = event.touches[0];
      if (event.touches.length !== 1 || touch.identifier !== start.id || !start.row.isConnected ||
          weekSwipeCancelled(start, { x: touch.clientX, y: touch.clientY })) {
        this.clearTaskSwipePreview(false); return;
      }
      const delta = touch.clientX - start.x, x = Math.abs(delta), y = Math.abs(touch.clientY - start.y);
      const opening = delta < 0 && this.quickActionTask !== start.task;
      const closing = delta > 0 && this.quickActionTask === start.task;
      if (x >= 12 && x >= y * 1.5 && (opening || closing)) {
        if (event.cancelable) event.preventDefault();
        start.row.setAttribute("data-phone-swipe-preview", opening ? "open" : "close");
        const offset = this.taskListMotion ? Math.max(start.left, Math.min(start.right, delta * .24)) : 0;
        start.row.style.setProperty("--phone-task-swipe-offset", offset + "px");
      } else {
        start.row.removeAttribute("data-phone-swipe-preview");
        start.row.style.removeProperty("--phone-task-swipe-offset");
      }
    },
    finishTaskSwipe(event, task, active) {
      const start = this.clearTaskSwipePreview(true);
      if (!start || start.task !== task || active || this.quickActionPending || this.sortingTasks ||
          event.touches.length || !this.tasksFor(this.activeId).includes(task)) return;
      const touch = Array.from(event.changedTouches).find(t => t.identifier === start.id);
      if (!touch) return;
      const direction = weekSwipe(start, { x: touch.clientX, y: touch.clientY });
      if (!direction) return;
      if (event.cancelable) event.preventDefault();
      this.swipeClick = event.currentTarget;
      if (direction > 0) {
        if (this.quickActionTask !== task) this.toggleQuickActions(task, event.currentTarget.closest(".phone-task")?.querySelector(".phone-row-action-toggle"));
      } else if (this.quickActionTask === task) this.closeQuickActions();
    },
    clickTaskDetail(event, row, detailClick) {
      const suppressed = this.swipeClick === event.currentTarget && event.detail > 0;
      this.swipeClick = null;
      if (suppressed || this.quickActionPending) return;
      this.closeQuickActions();
      detailClick(event, row.task, () => this.showTask(row, event.currentTarget));
    },
    toggleQuickActions(task, origin) {
      if (this.quickActionPending || this.undoPending || this.sortingTasks || task.repeatingEvent != null ||
          !this.tasksFor(this.activeId).includes(task)) return;
      if (this.quickActionTask === task) { this.closeQuickActions(); return; }
      if (this.taskListMotion) {
        freezeDisclosure(this.quickActionOrigin?.closest('.phone-task')?.querySelector('.phone-row-actions'));
        freezeDisclosure(origin?.closest('.phone-task')?.querySelector('.phone-row-actions'));
      }
      this.keepQuickActionForLeave(this.quickActionTask);
      this.quickActionTask = task;
      this.quickActionLeaving.delete(task);
      this.quickActionOrigin = origin;
      this.quickActionError = false;
    },
    closeQuickActions(restoreFocus = false) {
      if (restoreFocus && this.quickActionPending) return;
      const origin = this.quickActionOrigin;
      if (this.taskListMotion) freezeDisclosure(origin?.closest('.phone-task')?.querySelector('.phone-row-actions'));
      this.keepQuickActionForLeave(this.quickActionTask);
      this.quickActionTask = this.quickActionOrigin = null;
      this.quickActionError = false;
      if (restoreFocus) this.$nextTick(() => origin?.isConnected && origin.focus({ preventScroll: true }));
    },
    keepQuickActionForLeave(task) {
      if (!task || !this.tasksFor(this.activeId).includes(task)) return;
      // Keep only an outgoing menu mounted until its leave ends. A new
      // activation of the same row then reverses the same live element.
      const marker = Symbol();
      this.quickActionLeaving.set(task, marker);
      setTimeout(() => {
        // A row can disappear through navigation, completion or sorting
        // before its normal after-leave hook. Do not retain it indefinitely.
        if (this.quickActionLeaving.get(task) === marker) this.finishQuickActionLeave(task);
      }, 450);
    },
    finishQuickActionLeave(task) {
      if (this.quickActionTask !== task) this.quickActionLeaving.delete(task);
    },
    dismissQuickActionsOutside(event) {
      if (!this.quickActionTask || this.quickActionPending) return;
      // Collapsing an inline menu on pointerdown moves the rows underneath
      // the finger before the browser synthesizes its click. Within the
      // task list, let the actual click/row handler finish before dismissing.
      // Blank space outside the list still dismisses immediately.
      if (event.type === "pointerdown" && event.target?.closest(".phone-tasks")) return;
      const row = this.quickActionOrigin?.closest(".phone-task");
      if (!row || !row.contains(event.target)) this.closeQuickActions();
    },
    holdNoticePadding(event) {
      if (!event.isPrimary || event.button !== 0) return;
      const root = this.$el.closest("#app-container");
      const held = this.$el.style.getPropertyValue("--phone-pressed-padding");
      if (!held && !root?.querySelector(":scope > .task-undo-notice, :scope > .app-body > .quick-capture-feedback.quick-capture-phone.has-feedback")) return;
      // Notice expiry can reduce the document's scroll range while a
      // finger is down near its end. Hold just the existing clearance,
      // not the notice or scroll itself, through the synthesized click.
      clearTimeout(this.noticePaddingTimer);
      this.noticePaddingPointer = event.pointerId;
      const padding = getComputedStyle(this.$el).paddingBottom;
      this.$el.style.setProperty("--phone-pressed-padding", padding);
      // An inline snapshot avoids recomputing nested CSS math when the
      // notice's conditional rules disappear. Leave all normal styles intact.
      this.$el.style.paddingBottom = padding;
    },
    releaseNoticePadding(event) {
      if (this.noticePaddingPointer !== event.pointerId) return;
      if (event.type === "pointercancel") { this.clearNoticePadding(); return; }
      this.noticePaddingPointer = null;
      // Fallback for a release that generates no click.
      this.noticePaddingTimer = setTimeout(this.clearNoticePadding, 400);
    },
    finishNoticePadding(event) {
      if (!event.detail || this.noticePaddingPointer !== null || !this.$el.style.getPropertyValue("--phone-pressed-padding")) return;
      clearTimeout(this.noticePaddingTimer);
      this.noticePaddingTimer = setTimeout(this.clearNoticePadding, 0);
    },
    clearNoticePadding() {
      clearTimeout(this.noticePaddingTimer);
      this.noticePaddingTimer = 0;
      this.noticePaddingPointer = null;
      if (this.$el?.style?.getPropertyValue("--phone-pressed-padding")) {
        this.$el.style.removeProperty("padding-bottom");
        this.$el.style.removeProperty("--phone-pressed-padding");
      }
    },
    quickDateChoices(task) {
      if (task.checked || task.repeatingEvent != null || !this.config.calendar) return [];
      return ["today", "tomorrow"].filter(destination =>
        this.activeId !== (destination === "today" ? this.today : this.tomorrowId));
    },
    async applyQuickAction(task, action) {
      if (this.quickActionTask !== task || this.quickActionPending || this.undoPending || task.repeatingEvent != null) return;
      const id = this.activeId, target = action === "today" ? this.today : this.tomorrowId, lists = this.$store.getters.todoLists, source = lists[id];
      const before = taskPosition(source, source?.indexOf(task) ?? -1);
      if (!before || action !== "delete" && !this.quickDateChoices(task).includes(action)) return;
      const group = task.checked ? this.doneRows : this.openRows.filter(row => !row.task.checked);
      const at = group.findIndex(row => row.task === task), adjacent = group[at + 1]?.task || group[at - 1]?.task;
      const previousFocus = document.activeElement;
      this.quickActionPending = true;
      this.quickActionError = false;
      try {
        const options = { sourceSignature: JSON.stringify(source), reorder: this.config.autoReorderTasks ? tasksHelper.reorderTasksList : undefined };
        if (action === "delete") {
          const saved = await toDoListRepository.applyRowAction(id, before, "delete", options);
          this.$store.commit("loadTodoLists", { todoListId: id, todoList: reuseUnchangedTaskRows(lists[id], saved.list) });
          notifications.refreshDayNotifications(this, id);
          offerTaskUndo(this, "deleted", saved.before, id);
        } else {
          const saved = await toDoListRepository.move(id, target, before, options);
          this.$store.commit("loadTodoLists", { todoListId: id, todoList: reuseUnchangedTaskRows(lists[id], saved.source) });
          this.$store.commit("loadTodoLists", { todoListId: target, todoList: reuseUnchangedTaskRows(lists[target], saved.target) });
          notifications.refreshDayNotifications(this, id);
          notifications.refreshDayNotifications(this, target);
          const moved = lists[target][saved.index], capture = {
            kind: "task", id: target, captureIndex: saved.index,
            captureRow: JSON.parse(JSON.stringify(moved)), captureSnapshot: JSON.stringify(lists[target]),
          };
          offerTaskUndo(this, "moved", saved.before, id, target, moved, undefined, {
            label: action === "today" ? "undo.movedToday" : "undo.movedTomorrow",
            reveal: () => this.revealMovedTask(target, capture),
          });
        }
        this.closeQuickActions();
        this.quickActionPending = false;
        await this.$nextTick();
        if (id === this.activeId && (document.activeElement === previousFocus || document.activeElement === document.body)) {
          const index = lists[id].indexOf(adjacent);
          const row = index >= 0 ? this.$el.querySelector(`.phone-task-detail[data-task-index="${index}"]`) : null;
          (row || this.$refs.sectionHeading)?.focus({ preventScroll: true });
        }
      } catch {
        if (this.activeId === id && this.quickActionTask === task) this.quickActionError = true;
      } finally { this.quickActionPending = false; }
    },
    async revealMovedTask(target, capture) {
      if (!this.$el?.isConnected || !this.config.calendar) return false;
      const receipt = taskUndo.value, originRevision = this.dockNavigationRevision;
      const valid = revision => this.$el?.isConnected && this.config.calendar &&
        this.dockNavigationRevision === revision && taskUndo.value === receipt && !taskUndoInProgress.value;
      await pendingTaskCompletion(this.$store, target);
      if (!valid(originRevision)) return false;
      const before = JSON.stringify(this.tasksFor(target));
      const fresh = await withDb(db => readStoredTaskList(db, target));
      if (!valid(originRevision) || findSearchTaskIndex(fresh, capture) < 0) return false;
      const current = this.tasksFor(target), currentSignature = JSON.stringify(current), freshSignature = JSON.stringify(fresh);
      if (currentSignature !== before && currentSignature !== freshSignature) return false;
      if (currentSignature !== freshSignature)
        this.$store.commit("loadTodoLists", { todoListId: target, todoList: reuseUnchangedTaskRows(current, fresh) });
      const view = target === this.today ? "today" : "week";
      this.changeView(view);
      const revision = this.dockNavigationRevision;
      if (view === "week") this.selectWeekDate(target);
      await this.$nextTick();
      await this.loadCurrent();
      await this.$nextTick();
      if (!valid(revision) || this.activeId !== target) return false;
      const index = findSearchTaskIndex(this.tasksFor(target), capture);
      if (index < 0) return false;
      const row = this.$el.querySelector(`.phone-task-detail[data-task-index="${index}"]`);
      if (!row) return false;
      // Reveal the row on its actual day, without opening an inspector that
      // could become stale if the user immediately undoes the move.
      row.scrollIntoView({ block: "center", behavior: "instant" });
      row.focus({ preventScroll: true });
      this.setDock(false, true);
      return true;
    },
    weekKeys(event) {
      const day = event.target?.dataset.weekDay;
      if (!day || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const offset = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7 }[event.key];
      let target;
      if (event.key === "Home") target = this.days[0];
      else if (event.key === "End") target = this.days[6];
      else if (offset) target = moment(day, "YYYYMMDD").add(offset, "day").format("YYYYMMDD");
      if (!target) return;
      event.preventDefault();
      this.selectWeekDate(target);
      this.focusWeekDay();
    },
    rememberView() {
      profileStorage.setItem("mobile-last-view", JSON.stringify({
        view: this.view, pickedDay: this.pickedDay, pickedList: this.pickedList,
      }));
    },
    updateMotionPreference() {
      const motion = allowsMotion();
      if (motion === this.taskListMotion) return;
      this.settleMobileDisclosures();
      this.clearWeekSwipePreview(false);
      this.clearTaskSwipePreview(false);
      this.completedLeaving = this.completedManualMotion = false;
      const focus = document.activeElement;
      const row = focus?.closest?.(".phone-task[data-phone-row-index]");
      const task = row && this.$el.contains(row) ? this.tasksFor(this.activeId)[Number(row.dataset.phoneRowIndex)] : null;
      const controls = el => Array.from(el.querySelectorAll("button,input"));
      const controlIndex = task ? controls(row).indexOf(focus) : -1;
      const listId = this.activeId;
      this.clearCompletionMotionWindow();
      this.taskListMotion = motion;
      this.$nextTick(() => {
        if (listId !== this.activeId) return;
        const rowFor = target => {
          const index = this.tasksFor(listId).indexOf(target);
          return index < 0 ? null : this.$el.querySelector(`.phone-task[data-phone-row-index="${index}"]`);
        };
        if (this.quickActionTask && !this.quickActionOrigin?.isConnected) {
          this.quickActionOrigin = rowFor(this.quickActionTask)?.querySelector(".phone-row-action-toggle") || null;
        }
        if (controlIndex < 0 || document.activeElement !== document.body) return;
        const replacement = rowFor(task);
        const target = replacement ? controls(replacement)[controlIndex] : null;
        (target || this.$refs.sectionHeading)?.focus({ preventScroll: true });
      });
    },
    pickDay(day, event) {
      if (this.pickedDay === day) return;
      this.selectWeekDate(day);
      microFeedback(event.currentTarget, "select");
    },
    scrollPosition() {
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      return Math.max(0, Math.min(max, window.scrollY));
    },
    updateDockState(collapsed) {
      if (collapsed === this.dockCollapsed) return;
      if (collapsed && this.$refs.dockPages?.contains(document.activeElement)) {
        this.$refs.dockToggle?.focus({ preventScroll: true });
      }
      this.dockCollapsed = collapsed;
    },
    setDock(collapsed, manual = false) {
      this.updateDockState(collapsed);
      this.dockDirection = 0;
      this.dockDistance = 0;
      this.dockY = this.scrollPosition();
      if (manual) this.dockHoldUntil = performance.now() + 360;
    },
    onDockScroll() {
      const position = this.scrollPosition();
      const old = this.dockY;
      if (old === position) return;
      this.dockY = position;
      if (this.$refs.composer?.open) return;
      const focused = document.activeElement;
      if (performance.now() < this.dockHoldUntil || this.$refs.dock?.contains(focused) && focused?.matches(":focus-visible")) return;
      const next = nextDockScroll(old, this.dockDirection, this.dockDistance, position, this.dockCollapsed);
      this.dockDirection = next.direction;
      this.dockDistance = next.distance;
      this.updateDockState(next.collapsed);
    },
    startDockGesture(event) {
      if (!event.isPrimary || event.button !== 0) return;
      // Only suppress a click synthesized by the preceding swipe. A new
      // primary contact is a separate action, even before the morph settles.
      this.dockClickUntil = 0;
      if (event.pointerType === "mouse") return;
      this.dockPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    },
    finishDockGesture(event) {
      const start = this.dockPointer;
      this.dockPointer = null;
      if (!start || start.id !== event.pointerId) return;
      const result = dockSwipe(start, { x: event.clientX, y: event.clientY });
      if (result === null) return;
      this.dockClickUntil = performance.now() + 360;
      this.setDock(result, true);
    },
    cancelDockWhenOutside(event) {
      // Touch pointers retain implicit capture when a thumb slides beyond the capsule.
      if (event.pointerType === "mouse") this.dockPointer = null;
    },
    discardDockSwipeClick(event) {
      if (event.detail && performance.now() < this.dockClickUntil) {
        event.preventDefault();
        event.stopPropagation();
        this.dockClickUntil = 0;
      }
    },
    captureContext() { return mobileCaptureContext(this.view, this.activeId); },
    searchScope() {
      if (!this.activeId) return null;
      const dated = this.view !== "lists";
      return { id: this.activeId, dated, label: dated
        ? this.displayDate(this.activeId, "date")
        : this.selectedList?.listName || this.$t("phone.untitled") };
    },
    async navigateSearchResult(result) {
      const target = mobileSearchTarget(result, this.today, this.lists);
      if (!target) return false;
      // Navigate first, then resolve the current task; a search snapshot can be stale.
      // A result in the page already visible should not switch Today/Week
      // or lose the custom-list index's return position.
      if (result.kind !== "task" || this.activeId !== target.id) {
        this.changeView(target.view);
        if (target.view === "lists") this.selectList(target.id);
        else this.pickedDay = target.id;
      }
      this.sortingTasks = false;
      await this.$nextTick();
      if (this.view !== "lists") await this.loadCurrent();
      else if (!Array.isArray(this.$store.getters.todoLists[target.id])) {
        await this.$store.dispatch("loadTodoLists", target.id);
      }
      await this.$nextTick();
      if (this.activeId !== target.id) return false;
      if (result.kind === "list") {
        this.$refs.sectionHeading?.focus();
        return true;
      }
      const tasks = this.tasksFor(target.id);
      const index = findSearchTaskIndex(tasks, result);
      if (index < 0) return false;
      // A completed task can be inside a collapsed disclosure. Reveal it so
      // that dismissing details lands on the actual search result.
      const task = tasks[index];
      let origin = this.$el.querySelector(`.phone-task-detail[data-task-index="${index}"]`);
      if (task.checked && (!origin || origin.closest("details"))) {
        this.completedExpanded = true;
        await this.$nextTick();
        if (this.activeId !== target.id) return false;
        // Closed completed sections deliberately have no row DOM. Resolve
        // the current row after disclosure opens, rather than using a stale
        // or missing element as the detail modal's focus return target.
        const currentIndex = this.tasksFor(target.id).indexOf(task);
        if (currentIndex < 0) return false;
        origin = this.$el.querySelector(`.phone-task-detail[data-task-index="${currentIndex}"]`);
        this.showTask({ task, index: currentIndex }, origin || this.$refs.sectionHeading);
        return true;
      }
      this.showTask({ task, index }, origin || this.$refs.sectionHeading);
      return true;
    },
    describeTaskCard(task, showAlarm) {
      const meta = taskCardPresentation(task);
      return [meta.time && `${this.$t("taskCard.time")}: ${meta.time}`,
        meta.total && this.$t("taskCard.subtaskProgress", meta),
        showAlarm && meta.alarm && this.$t("taskCard.reminder"),
        meta.recurring && this.$t("taskCard.recurring"), meta.hasNote && this.$t("taskCard.hasNote")]
        .filter(Boolean).join(" · ");
    },
    taskKey(task) {
      if (!this.taskKeys.has(task)) this.taskKeys.set(task, Symbol());
      return this.taskKeys.get(task);
    },
    tasksFor(id) { return this.$store.getters.todoLists[id] || []; },
    displayDate(id, style = "long") { return this.dateLabeler(id, style); },
    navigateDock(id) {
      const previous = this.view;
      const switching = previous !== id;
      const backToLists = !switching && id === "lists" && !!this.pickedList;
      if (switching) {
        this.dockPagePositions.set(previous, {
          context: this.activeId || "",
          position: previous === "lists" && !this.pickedList && this.listQuery.trim() ? 0 : this.scrollPosition(),
        });
      }
      this.changeView(id);
      // Re-selecting Lists inside a list already uses its own return anchor.
      if (backToLists) return;
      const revision = this.dockNavigationRevision;
      const context = this.activeId || "";
      const saved = switching ? this.dockPagePositions.get(id) : null;
      const top = saved?.context === context ? saved.position : 0;
      this.$nextTick(() => {
        if (!this.$el?.isConnected || this.view !== id || (this.activeId || "") !== context ||
            this.dockNavigationRevision !== revision) return;
        window.scrollTo({ top, behavior: "instant" });
        this.setDock(false, true);
      });
    },
    changeView(id) {
      this.dockNavigationRevision++;
      if (id === "lists" && this.view === "lists" && this.pickedList) this.selectList("");
      if (id !== this.view) {
        this.clearWeekSwipePreview(false);
        // Dock navigation temporarily hides a list without leaving its
        // detail. Keep the unfiltered index's exact return anchor while
        // the same list remains selected. Filtered indexes still reset on
        // leaving Lists, and selecting a different list replaces the anchor.
        if (!this.pickedList || this.listReturnContext?.id !== this.pickedList ||
            this.listReturnContext.query !== "" || !this.selectedList) this.listReturnContext = null;
        this.weekSceneDirection = 0;
        this.taskSceneDirection = 0;
        this.returningToLists = false;
      }
      this.view = id;
      this.setDock(false);
    },
    async copyList(origin) {
      const id = this.activeId;
      if (this.view !== "lists" || !this.isLoaded) return;
      const generation = ++this.listCopyGeneration;
      const current = () => generation === this.listCopyGeneration && this.view === "lists" && id === this.activeId;
      const copied = await this.$refs.listClipboard.copy(this.tasksFor(id), origin, current);
      if (!copied || !current()) return;
      this.listCopyFeedback = true;
      clearTimeout(this.listCopyTimer);
      this.listCopyTimer = setTimeout(() => { this.listCopyFeedback = false; }, 3000);
    },
    clearListFilter() {
      this.listQuery = "";
      this.$nextTick(() => this.$refs.listFilterInput?.focus());
    },
    listFilterKeys(event) {
      if (this.filterComposing || event.isComposing || event.keyCode === 229) {
        if (event.key === "Enter" || event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.clearListFilter();
      } else if (event.key === "Enter" && this.listQuery.trim() && this.filteredLists.length) {
        event.preventDefault();
        this.selectList(this.filteredLists[0].listId, this.$refs.listFilterInput);
      }
    },
    selectList(id, origin = null) {
      const previous = this.pickedList;
      if (id === previous) return;
      const context = this.listReturnContext;
      if (id) {
        // Capture the index before its cards are replaced by the task page.
        // The card's viewport offset also works if list metadata changes.
        this.listReturnContext = origin && !previous ? {
          id, query: this.listQuery, position: this.scrollPosition(),
          offset: origin.getBoundingClientRect().top,
          filter: origin === this.$refs.listFilterInput, collapsed: this.dockCollapsed,
        } : null;
      } else this.listReturnContext = null;
      this.returningToLists = !id;
      this.taskSceneDirection = id ? 1 : 0;
      this.pickedList = id;
      this.$nextTick(() => {
        if (this.view !== "lists" || this.pickedList !== id) return;
        if (id) {
          if (!origin) return;
          window.scrollTo({ top: 0, behavior: "instant" });
          this.setDock(false, true);
          this.$refs.sectionHeading?.focus({ preventScroll: true });
          return;
        }
        // The title and list index have different heights. Wait for the
        // restored layout before calculating its reading-position anchor.
        requestAnimationFrame(() => {
          if (this.view !== "lists" || this.pickedList !== id || !this.$el?.isConnected) return;
          const saved = context?.id === previous && context.query === this.listQuery ? context : null;
          const card = [...this.$el.querySelectorAll(".phone-list-card")].find(el => el.dataset.listId === previous);
          const target = saved?.filter ? this.$refs.listFilterInput : card || this.$refs.listFilterInput;
          if (saved) {
            const top = target ? window.scrollY + target.getBoundingClientRect().top - saved.offset : saved.position;
            window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
            this.setDock(saved.collapsed, true);
          } else if (target) {
            target.scrollIntoView({ block: "nearest", behavior: "instant" });
            this.setDock(this.dockCollapsed, true);
          }
          target?.focus({ preventScroll: true });
        });
      });
    },
    shiftWeek(offset) {
      this.weekSceneDirection = offset;
      this.taskSceneDirection = offset;
      this.pickedDay = moment(this.pickedDay, "YYYYMMDD").add(offset, "week").format("YYYYMMDD");
    },
    refreshToday() {
      const now = moment();
      const current = now.format("YYYYMMDD");
      if (current !== this.today) {
        if (this.pickedDay === this.today) this.pickedDay = current;
        this.today = current;
      }
      clearTimeout(this.dayTimer);
      this.dayTimer = setTimeout(this.refreshToday, Math.max(1, now.clone().add(1, "day").startOf("day").diff(now) + 50));
    },
    async loadCurrent() {
      if (!this.ready || !this.activeId || this.view === "lists") return;
      const id = this.activeId;
      if (this.loadedDays.has(id)) return;
      if (this.pendingDays.has(id)) return this.pendingDays.get(id);
      if (this.$store.getters.repeatingEventByDate[id]) {
        this.loadedDays.add(id);
        return;
      }
      const pending = (async () => {
        await this.$store.dispatch("loadTodoLists", id);
        await repeatingEvents.syncRecurringDate(id, this);
        this.loadedDays.add(id);
      })();
      this.pendingDays.set(id, pending);
      try { await pending; }
      catch { this.saveError = true; }
      finally { this.pendingDays.delete(id); }
    },
    openSettings() {
      Modal.getOrCreateInstance(document.getElementById("configModal")).show();
    },
    draftKeys(event) {
      if ((event.key === "Enter" || event.key === "Escape") &&
          (this.draftComposing || event.isComposing || event.keyCode === 229)) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    clearComposerViewport() {
      const style = this.$refs.composer?.style;
      for (const property of ["--composer-viewport-height", "--composer-viewport-bottom"]) style?.removeProperty(property);
    },
    updateComposerViewport() {
      const dialog = this.$refs.composer, viewport = window.visualViewport;
      if (!this.composerTracking || !dialog?.open) return;
      if (viewport?.scale > 1.01) { this.clearComposerViewport(); return; }
      const usable = captureViewport(window.innerHeight, viewport?.height, viewport?.offsetTop);
      dialog.style.setProperty("--composer-viewport-height", usable.height + "px");
      dialog.style.setProperty("--composer-viewport-bottom", usable.bottom + "px");
    },
    startComposerViewport() {
      if (!this.composerTracking) {
        this.composerTracking = true;
        window.addEventListener("resize", this.updateComposerViewport);
        window.visualViewport?.addEventListener("resize", this.updateComposerViewport);
        window.visualViewport?.addEventListener("scroll", this.updateComposerViewport);
      }
      this.updateComposerViewport();
    },
    stopComposerViewport() {
      this.composerTracking = false;
      window.removeEventListener("resize", this.updateComposerViewport);
      window.visualViewport?.removeEventListener("resize", this.updateComposerViewport);
      window.visualViewport?.removeEventListener("scroll", this.updateComposerViewport);
      this.clearComposerViewport();
    },
    cancelComposer(event) {
      event.preventDefault();
      if (!this.draftComposing && !this.saving) this.closeComposer();
    },
    closeComposer(restore = true) {
      const dialog = this.$refs.composer;
      if (!dialog?.open || (restore && this.saving) || isNativeDialogExiting(dialog)) return;
      const context = this.composerOrigin;
      this.composerOrigin = null;
      closeNativeDialog(dialog, () => {
        this.composerClosed();
        if (restore && !this.composerOnly && context?.origin?.isConnected && context.origin.getClientRects().length) {
          window.scrollTo({ top: context.position, behavior: "instant" });
          this.setDock(context.collapsed, true);
          context.origin.focus({ preventScroll: true });
        }
      });
    },
    cancelComposerRetirement() {
      this.composerRetireRevision = (this.composerRetireRevision || 0) + 1;
      clearTimeout(this.composerRetireTimer);
      if (this.composerRetireFrame != null) cancelAnimationFrame(this.composerRetireFrame);
      this.composerRetireFrame = null;
      this.composerRetiring = false;
    },
    composerClosed() {
      const dialog = this.$refs.composer;
      if (!dialog || dialog.open || !this.composerSessionActive || this.composerRetiring) return;
      this.composerRetiring = true;
      const revision = this.composerRetireRevision = (this.composerRetireRevision || 0) + 1;
      this.draftComposing = false;
      if (this.composerOnly) this.$emit("composer-return-focus");
      const finish = () => {
        if (revision !== this.composerRetireRevision || dialog.open) return;
        this.cancelComposerRetirement();
        this.stopComposerViewport();
        this.composerSessionActive = false;
        this.draft = "";
        this.saveError = false;
        this.$emit("composer-active", false);
      };
      // Keep the closed top-layer dialog and its original contents for
      // the native departure transition. A wide layout must not unmount
      // it mid-fade, and a quick reopen invalidates this retirement.
      if (!allowsMotion() || !window.CSS?.supports("transition-behavior", "allow-discrete")) { finish(); return; }
      this.composerRetireFrame = requestAnimationFrame(() => {
        this.composerRetireFrame = null;
        if (revision !== this.composerRetireRevision || dialog.open) return;
        const animations = dialog.getAnimations?.() || [];
        if (!animations.length) finish();
        else Promise.allSettled(animations.map(animation => animation.finished)).then(finish);
      });
      this.composerRetireTimer = setTimeout(finish, 350);
    },
    openComposer(mode, origin) {
      const dialog = this.$refs.composer;
      if (!dialog || dialog.open || this.saving) return;
      this.cancelComposerRetirement();
      this.composerSessionActive = true;
      this.composerOrigin = { origin, position: this.scrollPosition(), collapsed: this.dockCollapsed, listId: mode === "rename" ? this.pickedList : null };
      this.draftComposing = false;
      this.mode = mode;
      this.draft = mode === "rename" ? this.selectedList?.listName || "" : "";
      this.saveError = false;
      dialog.showModal();
      this.$emit("composer-active", true);
      this.startComposerViewport();
      dialog.scrollTop = 0;
      this.$refs.draftInput?.focus({ preventScroll: true });
    },
    async restoreDesktopRename(state) {
      if (!state || this.$refs.composer?.open) return false;
      if (this.view !== "lists") this.changeView("lists");
      this.selectList(state.id);
      await this.$nextTick();
      this.openComposer("rename", this.$refs.renameListButton);
      if (!this.$refs.composer?.open) return false;
      this.composerOrigin.listId = state.id;
      this.draft = state.draft;
      this.saveError = state.error || false;
      await this.$nextTick();
      const input = this.$refs.draftInput;
      if (this.$refs.composer?.open && input) {
        input.focus({ preventScroll: true });
        if (state.start != null) input.setSelectionRange(state.start, state.end, state.direction || "none");
      }
      return true;
    },
    async saveDraft() {
      const text = this.validDraftName;
      if (!text || this.saving || this.draftComposing || !this.$refs.composer?.open) return;
      const mode = this.mode, id = this.composerOrigin?.listId;
      this.saving = true;
      this.saveError = false;
      let created = null, success = false;
      try {
        if (mode === "rename") {
          if (!customListRepository.rename(this.$store, id, text)) {
            this.saveError = "ui.listChangedElsewhere";
            return;
          }
        } else if (mode === "list") {
          created = await customListRepository.create(this.$store, moment().format("YYYYMMDDTHHmmssSSS"), text);
          this.$store.commit("newCustomTodoList", created);
        }
        success = true;
      } catch { this.saveError = "phone.saveError"; } finally {
        this.saving = false;
        if (success) {
          this.closeComposer(!created);
          if (created && !this.composerOnly && this.$refs.composer?.isConnected) {
            this.listQuery = "";
            this.selectList(created.listId);
            this.$nextTick(() => {
              if (this.view !== "lists" || this.pickedList !== created.listId) return;
              window.scrollTo({ top: 0, behavior: "instant" });
              this.setDock(false, true);
              this.$refs.sectionHeading?.focus({ preventScroll: true });
            });
          }
        } else {
          this.$nextTick(() => {
            if (this.$refs.composer?.open) this.$refs.draftInput?.focus({ preventScroll: true });
          });
        }
      }
    },
    clearCompletionMotionWindow() {
      clearTimeout(this.completionMotionTimer);
      this.completionMotionTimer = 0;
      this.completionSourceRect = null;
      this.completionMotionCleanup?.();
      this.completionMotionCleanup = null;
    },
    prepareCompletionMotionWindow(origin) {
      this.clearCompletionMotionWindow();
      if (!this.taskListMotion) return;
      const bounds = origin?.closest(".phone-check")?.getBoundingClientRect();
      if (bounds) this.completionSourceRect = { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom };
      this.completionMotionCleanup = prepareMobileCompletionMotion(this.$el);
      // Covers the strike cue and both the 220ms move and 180ms leave.
      this.completionMotionTimer = window.setTimeout(() => this.clearCompletionMotionWindow(), 650);
    },
    guardTaskMotionClick(event) {
      // A second pointer tap at the old checkbox coordinate may otherwise
      // complete the next task while cards are sliding into their new slots.
      // Only guard actual moving/striking rows, not keyboard activations,
      // reduced-motion users, scrolling, or any toolbar/Undo controls.
      if (!event.detail || !this.taskListMotion || !event.target?.closest(".phone-task")) return;
      if (!event.currentTarget?.querySelector(".week-row-move, .week-row-leave-active, .task-title-ink--sweeping")) return;
      event.preventDefault();
      event.stopPropagation();
    },
    retireTaskRow(row) {
      if (this.taskTouch?.row === row) this.clearTaskSwipePreview(false);
      stopTaskSwipeSettle(row);
      // An animated outgoing row must not expose stale checkbox indexes or
      // duplicate interactive controls while its replacement enters.
      row.inert = true;
      row.setAttribute("aria-hidden", "true");
      this.rowHandoff.retire(row);
    },
    restoreTaskRow(row) {
      row.inert = false;
      row.removeAttribute("aria-hidden");
      this.rowHandoff.prepare(row);
    },
    finishTaskRowLeave(row) { this.rowHandoff.finish(row); },
    finishTaskRowEnter(row) { this.rowHandoff.finishEnter(row); },
    cancelTaskRowLeave(row) { this.restoreTaskRow(row); this.rowHandoff.finishEnter(row); },
    planCompletionFocus(task, origin) {
      this.completionFocus = null;
      if (!origin?.matches(":focus-visible") || document.activeElement !== origin) return;
      const group = task.checked ? this.doneRows : this.openRows.filter(row => !row.task.checked);
      const at = group.findIndex(row => row.task === task);
      const next = at < 0 ? null : group[at + 1]?.task || group[at - 1]?.task;
      this.completionFocus = { id: this.activeId, origin, task: next || (task.checked ? task : null) };
    },
    restoreCompletionFocus() {
      const request = this.completionFocus;
      if (!request) return;
      // Never steal focus if the user has moved elsewhere while a row animates.
      if (request.id !== this.activeId || (document.activeElement !== request.origin && document.activeElement !== document.body)) {
        this.completionFocus = null;
        return;
      }
      const index = request.task ? this.tasksFor(request.id).indexOf(request.task) : -1;
      const selector = request.task?.checked ? ".phone-completed " : ".phone-tasks > .phone-task-list ";
      const target = request.task && index >= 0
        ? this.$el.querySelector(selector + `input[data-completion-index="${index}"]`)
        : this.$el.querySelector(".phone-completed summary");
      if (!target || !target.getClientRects().length || target.closest("details:not([open])") && target.tagName !== "SUMMARY") return;
      this.completionFocus = null;
      target.focus({ preventScroll: true });
    },
    toggleTask(index, event) {
      if (this.quickActionPending) return;
      this.closeQuickActions();
      const toDoListId = this.activeId;
      const before = taskPosition(this.tasksFor(toDoListId), index);
      const sourceSignature = JSON.stringify(this.tasksFor(toDoListId));
      const task = before?.task;
      if (!task) return;
      this.prepareCompletionMotionWindow(event?.target);
      this.planCompletionFocus(task, event?.target);
      // Reopening a task from an automatically expanded all-done section should
      // not hide the remaining completed tasks mid-operation.
      if (task.checked && event?.target?.closest(".phone-completed")) this.completedExpanded = true;
      if (!task.checked) {
        markTaskStrike(task);
        completionCue(event?.target, this.tasksFor(toDoListId).every((item) => item === task || item.checked), task);
      }
      this.$store.commit("checkTodo", { toDoListId, index });
      this.taskAnnouncement = this.$t(task.checked ? "motion.complete" : "motion.reopened", { name: task.text });
      const tasks = this.tasksFor(toDoListId);
      if (tasks[index]?.checked && this.config.moveCompletedTaskToBottom) {
        this.$store.commit("moveTodoToEnd", { toDoListId, index });
      }
      if (this.config.autoReorderTasks) tasksHelper.reorderTasksList(tasks);
      persistQuickCompletion(this,toDoListId,before,sourceSignature,this.config);
      this.$nextTick(this.restoreCompletionFocus);
      celebrateToday({
        enabled: this.config.dailyConfetti,
        listId: toDoListId, tasks, task, wasChecked: before.before.checked,
      });
    },
    toggleTaskSort() {
      if (!this.canSortTasks || this.sortPending || this.undoPending || this.quickActionPending) return;
      this.cancelSortDrag();
      this.closeQuickActions();
      this.sortError = false;
      this.sortingTasks = !this.sortingTasks;
    },
    exitTaskSort(event) {
      if (!this.sortingTasks || this.sortPending || this.undoPending) return;
      event.preventDefault();
      event.stopPropagation();
      if (this.sortDragController?.active) { this.cancelSortDrag(); return; }
      this.sortingTasks = this.sortError = false;
      this.$nextTick(() => this.$refs.sortTasksToggle?.focus({ preventScroll: true }));
    },
    sortNeighbor(task, direction) {
      const at = this.sortableRows.findIndex(row => row.task === task);
      return at < 0 ? null : this.sortableRows[at + direction];
    },
    startSortDrag(event, task) { this.sortDragController?.start(event, task); },
    moveSortDrag(event) { this.sortDragController?.move(event); },
    cancelSortDrag(event) { return this.sortDragController?.cancel(event); },
    finishSortDrag(event) { return this.sortDragController?.finish(event); },
    revealBatchKeyboardFocus(event) {
      const target = event.target;
      const section = event.currentTarget;
      if (!target?.closest?.(".phone-task") || !target.matches(":focus-visible") ||
          !section.querySelector(".batch-controls-active")) return;
      // The browser's focus scroll only sees the viewport; sticky selection
      // controls and the fixed dock can cover part of it. Correct just that
      // obscured portion after the native keyboard scroll has settled.
      requestAnimationFrame(() => {
        if (document.activeElement !== target || !target.isConnected) return;
        const toolbar = section.querySelector(".batch-controls-active");
        if (!toolbar) return;
        const dock = section.closest(".phone-planner")?.querySelector(".phone-bottom");
        const top = Math.max(4, toolbar.getBoundingClientRect().bottom + 4);
        const bottom = Math.min(innerHeight - 4, (dock?.getBoundingClientRect().top ?? innerHeight) - 4);
        if (bottom <= top) return;
        const rect = target.getBoundingClientRect();
        const delta = rect.top < top || rect.height > bottom - top ? rect.top - top
          : rect.bottom > bottom ? rect.bottom - bottom : 0;
        if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: "instant" });
      });
    },
    sortDragBounds() {
      const dock = this.$refs.dock?.closest(".phone-bottom")?.getBoundingClientRect();
      return { top: 4, bottom: Math.min(innerHeight - 4, (dock?.top ?? innerHeight) - 4) };
    },
    async movePhoneTask(task, direction, origin) {
      if (this.sortDragController?.active) return;
      return this.reorderPhoneTask(task, this.sortNeighbor(task, direction), direction > 0, origin, direction);
    },
    async reorderPhoneTask(task, target, afterAnchor, origin, direction = 0) {
      if (!this.sortingTasks || !this.canSortTasks || this.sortPending || this.undoPending || !target) return;
      const id = this.activeId, lists = this.$store.getters.todoLists, source = lists[id];
      const index = source.indexOf(task);
      target = this.sortableRows.find(row => row.task === target.task);
      const before = taskPosition(source, index);
      if (!before || !target) return;
      this.sortPending = true;
      this.sortError = false;
      try {
        const moved = await toDoListRepository.reorderTask(id, before, {
          sourceSignature: JSON.stringify(source), anchor: JSON.parse(JSON.stringify(target.task)),
          anchorIndex: target.index, afterAnchor,
        });
        const merged = reuseUnchangedTaskRows(lists[id], moved.list);
        if (lists[id].includes(task) && JSON.stringify(task) === JSON.stringify(moved.list[moved.index])) merged[moved.index] = task;
        this.$store.commit("loadTodoLists", { todoListId: id, todoList: merged });
        const current = lists[id];
        const undoBefore = { ...moved.before, task: current[moved.index],
          previous: current[moved.previousIndex], next: current[moved.nextIndex] };
        notifications.refreshDayNotifications(this, id);
        offerTaskUndo(this, "moved", undoBefore, id, id, current[moved.index]);
        await this.$nextTick();
        if (this.activeId === id && this.sortingTasks && (document.activeElement === origin || document.activeElement === document.body)) {
          const handle = origin?.classList?.contains("phone-sort-handle");
          const selector = handle ? `[data-sort-handle-index="${moved.index}"]` :
            `[data-sort-index="${moved.index}"][data-sort-direction="${direction}"]`;
          this.$el.querySelector(selector)?.focus({ preventScroll: true });
        }
      } catch { if (this.activeId === id) this.sortError = true; } finally { this.sortPending = false; }
    },
    escapeTaskMode(event) {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (this.$refs.batchSelection?.active) {
        event.preventDefault();
        event.stopPropagation();
        this.$refs.batchSelection.cancel();
      } else this.exitTaskSort(event);
    },
    showTask(row, origin) {
      this.$store.commit("actionsSelectedTodoIdUpdate", { toDo: row.task, index: row.index });
      Modal.getOrCreateInstance(document.getElementById("toDoModal")).show(origin || this.$refs.sectionHeading);
    },
  },
};
</script>
