import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import enCommon from "./locales/en/common.json";
import hiCommon from "./locales/hi/common.json";
import enMenu from "./locales/en/menu.json";
import hiMenu from "./locales/hi/menu.json";
import enScanner from "./locales/en/scanner.json";
import hiScanner from "./locales/hi/scanner.json";
import enReporting from "./locales/en/reporting.json";
import hiReporting from "./locales/hi/reporting.json";
import enReports from "./locales/en/reports.json";
import hiReports from "./locales/hi/reports.json";
import enDashboard from "./locales/en/dashboard.json";
import hiDashboard from "./locales/hi/dashboard.json";
import enMasters from "./locales/en/masters.json";
import hiMasters from "./locales/hi/masters.json";
import enAuth from "./locales/en/auth.json";
import hiAuth from "./locales/hi/auth.json";
import enErrors from "./locales/en/errors.json";
import hiErrors from "./locales/hi/errors.json";

export const APP_LANGUAGE_STORAGE_KEY = "appLanguage";

const getInitialLanguage = () => {
  try {
    const saved = localStorage.getItem(APP_LANGUAGE_STORAGE_KEY);
    if (saved === "hi" || saved === "en") return saved;
  } catch {}
  return "en";
};

const resources = {
  en: {
    common: enCommon,
    menu: enMenu,
    scanner: enScanner,
    reporting: enReporting,
    reports: enReports,
    dashboard: enDashboard,
    masters: enMasters,
    auth: enAuth,
    errors: enErrors,
  },
  hi: {
    common: hiCommon,
    menu: hiMenu,
    scanner: hiScanner,
    reporting: hiReporting,
    reports: hiReports,
    dashboard: hiDashboard,
    masters: hiMasters,
    auth: hiAuth,
    errors: hiErrors,
  },
};

i18n.use(initReactI18next).init({
  resources,
  lng: getInitialLanguage(),
  fallbackLng: "en",
  ns: ["common", "menu", "scanner", "reporting", "reports", "dashboard", "masters", "auth", "errors"],
  defaultNS: "common",
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

const syncHtmlLangAttr = (lng) => {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("lang", lng === "hi" ? "hi" : "en");
  }
  try {
    localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, lng === "hi" ? "hi" : "en");
  } catch {}
};

syncHtmlLangAttr(i18n.language);
i18n.on("languageChanged", syncHtmlLangAttr);

export const toggleAppLanguage = () => {
  const next = i18n.language === "hi" ? "en" : "hi";
  i18n.changeLanguage(next);
  return next;
};

export default i18n;
