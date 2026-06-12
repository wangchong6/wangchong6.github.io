(function () {
  const THEME_KEY = "site-theme";
  const LANG_KEY = "site-lang";

  function applyTheme(theme) {
    const isDark = theme === "dark";
    document.body.classList.toggle("quarto-dark", isDark);
    document.body.classList.toggle("quarto-light", !isDark);
    document.documentElement.setAttribute("data-theme", theme);

    const toggle = document.getElementById("theme-toggle");
    if (toggle) {
      const lang = document.body.dataset.lang || localStorage.getItem(LANG_KEY) || "en";
      toggle.setAttribute("aria-pressed", String(isDark));
      toggle.title =
        lang === "zh"
          ? isDark
            ? "切换到白天模式"
            : "切换到夜晚模式"
          : isDark
            ? "Switch to day mode"
            : "Switch to night mode";
      toggle.setAttribute("aria-label", toggle.title);
    }
  }

  function applyLang(lang) {
    document.documentElement.lang = lang === "zh" ? "zh" : "en";
    document.body.dataset.lang = lang;
    document.title = "WANG Chong / 王冲";

    document.querySelectorAll("[data-i18n-en][data-i18n-zh]").forEach((el) => {
      const text = lang === "zh" ? el.dataset.i18nZh : el.dataset.i18nEn;
      if (text !== undefined) el.textContent = text;
    });

    document.querySelectorAll("[data-i18n-alt-en][data-i18n-alt-zh]").forEach((el) => {
      const alt = lang === "zh" ? el.dataset.i18nAltZh : el.dataset.i18nAltEn;
      if (alt !== undefined) el.alt = alt;
    });

    document.querySelectorAll(".site-lang-btn").forEach((btn) => {
      const active = btn.dataset.lang === lang;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const cvLink = document.querySelector(".site-cv-link");
    if (cvLink) {
      const cvLabel = lang === "zh" ? cvLink.dataset.i18nZh : cvLink.dataset.i18nEn;
      if (cvLabel) {
        cvLink.title = cvLabel;
        cvLink.setAttribute("aria-label", cvLabel);
      }
    }

    if (document.body.classList.contains("quarto-dark") || document.body.classList.contains("quarto-light")) {
      applyTheme(document.body.classList.contains("quarto-dark") ? "dark" : "light");
    }
  }

  function initThemeToggle() {
    const toggle = document.getElementById("theme-toggle");
    if (!toggle) return;

    if (!localStorage.getItem(THEME_KEY)) {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      applyTheme(prefersDark ? "dark" : "light");
    }

    toggle.addEventListener("click", () => {
      const next = document.body.classList.contains("quarto-dark") ? "light" : "dark";
      localStorage.setItem(THEME_KEY, next);
      applyTheme(next);
    });
  }

  function initLangToggle() {
    const saved = localStorage.getItem(LANG_KEY) || "en";
    applyLang(saved);

    document.querySelectorAll(".site-lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lang = btn.dataset.lang;
        if (!lang) return;
        localStorage.setItem(LANG_KEY, lang);
        applyLang(lang);
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme) {
      applyTheme(savedTheme);
    }
    initThemeToggle();
    initLangToggle();
  });
})();
