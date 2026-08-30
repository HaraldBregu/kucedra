const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const themeOrder = ["auto", "dark", "light"];
let restoringHistory = false;
let navigationBound = false;

function safeStorage(method, key, value) {
  try {
    if (method === "get") return window.sessionStorage.getItem(key);
    window.sessionStorage.setItem(key, value);
  } catch {
    return null;
  }
  return null;
}

function scrollKey(url = window.location.href) {
  const parsed = new URL(url, window.location.href);
  return `kucedra-scroll:${parsed.pathname}${parsed.search}`;
}

function saveScrollPosition() {
  safeStorage("set", scrollKey(), String(window.scrollY));
}

function restoreScrollPosition() {
  const saved = safeStorage("get", scrollKey());
  window.scrollTo({ top: saved === null ? 0 : Number(saved), behavior: "instant" });
}

function updateDocumentMetadata(shell) {
  if (!shell) return;
  document.title = shell.dataset.pageTitle || document.title;

  const description = document.querySelector('meta[name="description"]');
  const canonical = document.querySelector('link[rel="canonical"]');
  const openGraphTitle = document.querySelector('meta[property="og:title"]');
  const openGraphDescription = document.querySelector('meta[property="og:description"]');
  const openGraphUrl = document.querySelector('meta[property="og:url"]');
  const openGraphType = document.querySelector('meta[property="og:type"]');

  if (description) description.content = shell.dataset.pageDescription || "";
  if (canonical) canonical.href = shell.dataset.pageCanonical || window.location.href;
  if (openGraphTitle) openGraphTitle.content = document.title.replace(/ — Kucedra$/, "");
  if (openGraphDescription) openGraphDescription.content = shell.dataset.pageDescription || "";
  if (openGraphUrl) openGraphUrl.content = shell.dataset.pageCanonical || window.location.href;
  if (openGraphType) openGraphType.content = shell.dataset.pageKind === "article" ? "article" : "website";

  document.querySelectorAll(".primary-nav a").forEach((link) => {
    const current = new URL(link.href).pathname.replace(/\/+$/, "");
    const active = window.location.pathname.replace(/\/+$/, "");
    if (current === active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

function closeNavigation({ restoreFocus = false } = {}) {
  const toggle = document.querySelector(".nav-toggle");
  const navigation = document.querySelector(".primary-nav");
  if (!toggle || !navigation) return;
  const wasOpen = toggle.getAttribute("aria-expanded") === "true";
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", toggle.dataset.menuOpenLabel || "Open menu");
  navigation.classList.remove("is-open");
  document.body.classList.remove("nav-open");
  document.querySelector("#page-shell")?.removeAttribute("inert");
  document.querySelector(".skip-link")?.removeAttribute("inert");
  if (restoreFocus && wasOpen) toggle.focus();
}

function setupNavigationMenu() {
  const toggle = document.querySelector(".nav-toggle");
  const navigation = document.querySelector(".primary-nav");
  if (!toggle || !navigation || toggle.dataset.bound) return;
  toggle.dataset.bound = "true";

  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    if (!open) {
      closeNavigation();
      return;
    }
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", toggle.dataset.menuCloseLabel || "Close menu");
    navigation.classList.add("is-open");
    document.body.classList.add("nav-open");
    document.querySelector("#page-shell")?.setAttribute("inert", "");
    document.querySelector(".skip-link")?.setAttribute("inert", "");
    window.requestAnimationFrame(() => navigation.querySelector("a")?.focus());
  });

  navigation.addEventListener("click", (event) => {
    if (event.target.closest("a")) closeNavigation();
  });
}

function currentTheme() {
  return document.documentElement.dataset.theme || "auto";
}

function themeLabels(control) {
  return {
    auto: control.dataset.themeAutoLabel || "Auto",
    dark: control.dataset.themeDarkLabel || "Dark",
    light: control.dataset.themeLightLabel || "Light",
  };
}

function updateThemeControls() {
  const theme = currentTheme();
  document.querySelectorAll(".theme-toggle, [data-theme-selector]").forEach((control) => {
    const labels = themeLabels(control);

    if (control.matches(".theme-toggle")) {
      const titleValue = theme === "auto"
        ? control.dataset.themeAutomaticLabel || "automatic"
        : labels[theme].toLocaleLowerCase(document.documentElement.lang || undefined);
      const label = control.querySelector(".theme-label");
      if (label) label.textContent = labels[theme];
      control.title = `${control.dataset.themeTitleLabel || "Color theme:"} ${titleValue}`;
      control.setAttribute(
        "aria-label",
        `${control.dataset.themeCurrentLabel || "Change color theme. Current theme:"} ${labels[theme]}`,
      );
      return;
    }

    const current = control.querySelector("[data-theme-current]");
    const summary = control.querySelector("summary");
    if (current) current.textContent = labels[theme];
    if (summary) {
      summary.setAttribute(
        "aria-label",
        `${control.dataset.themeCurrentLabel || "Change color theme. Current theme:"} ${labels[theme]}`,
      );
    }
    control.querySelectorAll("[data-theme-option]").forEach((option) => {
      option.setAttribute("aria-pressed", String(option.dataset.themeOption === theme));
    });
  });
}

function setTheme(theme) {
  if (!themeOrder.includes(theme)) return;
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem("kucedra-theme", theme);
  } catch {
    // Theme persistence is optional when storage is unavailable.
  }
  updateThemeControls();
}

function setupThemeToggle() {
  document.querySelectorAll(".theme-toggle").forEach((button) => {
    if (button.dataset.bound) return;
    button.dataset.bound = "true";
    button.addEventListener("click", () => {
      const next = themeOrder[(themeOrder.indexOf(currentTheme()) + 1) % themeOrder.length];
      setTheme(next);
    });
  });
  updateThemeControls();
}

function setupThemeSelectors() {
  document.querySelectorAll("[data-theme-selector]").forEach((selector) => {
    if (selector.dataset.bound) return;
    selector.dataset.bound = "true";
    selector.addEventListener("click", (event) => {
      const option = event.target.closest("[data-theme-option]");
      if (!option) return;
      setTheme(option.dataset.themeOption);
      selector.open = false;
    });
  });
  updateThemeControls();
}

function setupFooterSelectors() {
  document.querySelectorAll(".footer-selector").forEach((selector) => {
    if (selector.dataset.exclusiveBound) return;
    selector.dataset.exclusiveBound = "true";
    selector.addEventListener("toggle", () => {
      if (!selector.open) return;
      selector.closest(".footer-preferences")?.querySelectorAll(".footer-selector[open]").forEach((other) => {
        if (other !== selector) other.open = false;
      });
    });
  });
}

function focusNewPage(shell) {
  const content = shell?.querySelector("#page-content");
  if (content) content.focus({ preventScroll: true });
}

function settleNavigation(shell) {
  shell?.classList.remove("is-leaving");
  shell?.removeAttribute("aria-busy");
  updateDocumentMetadata(shell);
  closeNavigation();

  if (restoringHistory) {
    restoreScrollPosition();
    restoringHistory = false;
  } else if (window.location.hash) {
    document.querySelector(window.location.hash)?.scrollIntoView();
  } else {
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  focusNewPage(shell);
  document.dispatchEvent(new CustomEvent("kucedra:page-ready"));
}

function bindNavigationEvents() {
  if (navigationBound) return;
  navigationBound = true;
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  window.addEventListener("pagehide", saveScrollPosition);
  window.addEventListener("popstate", () => {
    restoringHistory = true;
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeNavigation({ restoreFocus: true });
  });

  document.body.addEventListener("htmx:beforeRequest", (event) => {
    if (!event.detail.elt.closest("a")) return;
    saveScrollPosition();
    const shell = document.querySelector("#page-shell");
    shell?.setAttribute("aria-busy", "true");
    if (!reduceMotion.matches) shell?.classList.add("is-leaving");
  });

  document.body.addEventListener("htmx:afterSwap", (event) => {
    if (event.detail.target?.id !== "page-shell") return;
    settleNavigation(event.detail.target);
  });

  document.body.addEventListener("htmx:historyRestore", () => {
    const shell = document.querySelector("#page-shell");
    settleNavigation(shell);
  });

  document.body.addEventListener("htmx:responseError", () => {
    const shell = document.querySelector("#page-shell");
    shell?.classList.remove("is-leaving");
    shell?.removeAttribute("aria-busy");
  });
}

export function mountNavigation() {
  setupNavigationMenu();
  setupThemeToggle();
  setupThemeSelectors();
  setupFooterSelectors();
  bindNavigationEvents();
  updateDocumentMetadata(document.querySelector("#page-shell"));
}

export function mountReveals() {
  const elements = [...document.querySelectorAll("[data-reveal]:not(.is-visible)")];
  if (!elements.length) return;
  if (reduceMotion.matches || !("IntersectionObserver" in window)) {
    elements.forEach((element) => element.classList.add("is-visible"));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: "0px 0px -8%", threshold: 0.08 },
  );
  elements.forEach((element) => observer.observe(element));
}
