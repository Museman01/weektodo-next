import { rrulestr } from "rrule";
import { recurrenceWindow, appendRuleDates, replaceRuleDates } from "../../helpers/recurrenceWindow.mjs";

const state = { repeatingEventDateCache: {} };
const getters = {
  repeatingEventDateCache(state) { return state.repeatingEventDateCache; },
};

const datesFor = (event, start, end) => rrulestr(event.repeating_rule).between(start, end, true);

const mutations = {
  resetRepeatingEventDateCache(state) {
    state.repeatingEventDateCache = {};
  },
  loadRepeatingEventDateCache(state, repeatingEventList) {
    const [start, end] = recurrenceWindow();
    const cache = {};
    for (const [id, event] of Object.entries(repeatingEventList)) appendRuleDates(cache, id, datesFor(event, start, end));
    state.repeatingEventDateCache = cache;
  },
  addRepeatingEventToDateCache(state, event) {
    const [start, end] = recurrenceWindow();
    replaceRuleDates(state.repeatingEventDateCache, event.id, datesFor(event, start, end));
  },
};

export default { namespaced: false, state, getters, mutations };
