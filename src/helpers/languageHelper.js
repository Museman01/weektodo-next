import { enUS, zhCN } from "date-fns/locale";
import { normalizeInterfaceLanguage } from "./interfaceLanguage.mjs";

export default {
  getLanguagePack(lang) {
    return normalizeInterfaceLanguage(lang) === "zh_cn" ? zhCN : enUS;
  },
};
