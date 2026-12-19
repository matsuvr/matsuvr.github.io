(function () {
  "use strict";

  const root = document.documentElement;
  const currentLang = root.getAttribute("data-lang") || "ja";
  const currentPage = root.getAttribute("data-page") || "index.html";

  /* Persist chosen language */
  try {
    localStorage.setItem("lalila_manual_lang", currentLang);
  } catch (_) {}

  /* ===== Language Switcher ===== */
  const langSelect = document.getElementById("lang-select");
  if (langSelect) {
    langSelect.value = currentLang;
    langSelect.addEventListener("change", function () {
      const target = langSelect.value;
      try {
        localStorage.setItem("lalila_manual_lang", target);
      } catch (_) {}
      const hash = window.location.hash || "";
      window.location.href = "../" + encodeURIComponent(target) + "/" + currentPage + hash;
    });
  }

  /* ===== Mobile Drawer Navigation ===== */
  const menuBtn = document.getElementById("menu-toggle");
  const drawer = document.getElementById("drawer-nav");
  const backdrop = document.getElementById("drawer-backdrop");

  function setDrawer(open) {
    if (!drawer) return;
    drawer.classList.toggle("open", open);
    if (backdrop) backdrop.classList.toggle("open", open);
    if (menuBtn) menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }

  if (menuBtn) {
    menuBtn.addEventListener("click", function () {
      setDrawer(!drawer.classList.contains("open"));
    });
  }
  if (backdrop) {
    backdrop.addEventListener("click", function () {
      setDrawer(false);
    });
  }

  /* Chapter accordion toggles in sidebar */
  document.querySelectorAll(".drawer-toggle-sub").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const li = btn.closest(".drawer-chapter");
      if (!li) return;
      const open = li.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  });

  /* Close drawer when clicking a section link on mobile */
  if (drawer) {
    drawer.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        if (window.innerWidth <= 960) setDrawer(false);
      });
    });
  }

  /* ===== Search Bar & Client-Side Full-Text Search ===== */
  const searchBtn = document.getElementById("search-toggle");
  const searchBar = document.getElementById("search-bar");
  const searchField = document.getElementById("search-field");
  const searchClear = document.getElementById("search-clear-btn");
  const searchClose = document.getElementById("search-close-btn");
  const searchPanel = document.getElementById("search-results-panel");
  let searchIndex = null;
  let searchLoading = false;

  function normalizeText(s) {
    return (s || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\u064b-\u065f\u0670]/g, "");
  }

  function escapeHtml(s) {
    return (s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function loadIndex() {
    if (searchIndex || searchLoading) return Promise.resolve(searchIndex);
    searchLoading = true;
    return fetch("search-index.json")
      .then(function (r) { return r.json(); })
      .then(function (data) {
        searchIndex = data;
        searchLoading = false;
        return data;
      })
      .catch(function () {
        searchLoading = false;
        return [];
      });
  }

  function highlightSnippet(text, terms) {
    const clean = text || "";
    const lower = normalizeText(clean);
    let firstPos = -1;
    for (let i = 0; i < terms.length; i++) {
      const idx = lower.indexOf(terms[i]);
      if (idx !== -1 && (firstPos === -1 || idx < firstPos)) firstPos = idx;
    }
    const start = Math.max(0, firstPos - 40);
    const end = Math.min(clean.length, start + 180);
    let snippet = (start > 0 ? "…" : "") + clean.slice(start, end) + (end < clean.length ? "…" : "");
    let escaped = escapeHtml(snippet);
    terms.forEach(function (term) {
      if (!term) return;
      const safe = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      try {
        escaped = escaped.replace(new RegExp("(" + safe + ")", "gi"), "<mark>$1</mark>");
      } catch (_) {}
    });
    return escaped;
  }

  function runSearch(rawQuery) {
    if (!searchPanel) return;
    const q = normalizeText(rawQuery).trim();
    if (!q) {
      searchPanel.innerHTML = "";
      searchPanel.classList.remove("has-results");
      return;
    }
    const terms = q.split(/\s+/).filter(Boolean);
    loadIndex().then(function (items) {
      if (!items) return;
      const scored = [];
      items.forEach(function (item) {
        const titleNorm = normalizeText(item.title);
        const bodyNorm = normalizeText(item.text);
        let score = 0;
        let allMatch = true;
        for (let i = 0; i < terms.length; i++) {
          const t = terms[i];
          const inTitle = titleNorm.indexOf(t) !== -1;
          const inBody = bodyNorm.indexOf(t) !== -1;
          if (!inTitle && !inBody) {
            allMatch = false;
            break;
          }
          if (inTitle) score += 10;
          if (inBody) score += 2;
        }
        if (allMatch) scored.push({ item: item, score: score });
      });
      scored.sort(function (a, b) { return b.score - a.score; });

      const noResultText = searchPanel.getAttribute("data-no-results") || "No results";
      const countFmt = searchPanel.getAttribute("data-count-fmt") || "{n}";
      const top = scored.slice(0, 20);
      let html = '<div class="search-status">' +
        escapeHtml(countFmt.replace("{n}", String(scored.length))) + "</div>";
      if (top.length === 0) {
        html += '<div class="search-result-item">' + escapeHtml(noResultText) + "</div>";
      } else {
        top.forEach(function (entry) {
          const it = entry.item;
          const href = it.page + (it.anchor ? "#" + it.anchor : "");
          html += '<a class="search-result-item" href="' + escapeHtml(href) + '">';
          if (it.chapter) {
            html += '<div class="search-result-chapter">' + escapeHtml(it.chapter) + "</div>";
          }
          html += '<div class="search-result-title">' + escapeHtml(it.title) + "</div>";
          html += '<div class="search-result-snippet">' + highlightSnippet(it.text, terms) + "</div>";
          html += "</a>";
        });
      }
      searchPanel.innerHTML = html;
      searchPanel.classList.add("has-results");
    });
  }

  function setSearchOpen(open) {
    if (!searchBar) return;
    searchBar.classList.toggle("open", open);
    if (searchBtn) searchBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open && searchField) {
      loadIndex();
      searchField.focus();
      searchField.select();
    }
  }

  if (searchBtn) {
    searchBtn.addEventListener("click", function () {
      setSearchOpen(!searchBar.classList.contains("open"));
    });
  }
  if (searchClose) {
    searchClose.addEventListener("click", function () {
      setSearchOpen(false);
    });
  }
  if (searchClear && searchField) {
    searchClear.addEventListener("click", function () {
      searchField.value = "";
      runSearch("");
      searchField.focus();
    });
  }
  if (searchField) {
    searchField.addEventListener("input", function () {
      runSearch(searchField.value);
    });
  }

  /* ===== Annotated Figure Cross-Highlighting ===== */
  function setCalloutActive(group, num, active) {
    document
      .querySelectorAll('[data-callout-group="' + group + '"][data-callout="' + num + '"]')
      .forEach(function (el) {
        el.classList.toggle("active", active);
      });
  }

  document.querySelectorAll("[data-callout-group][data-callout]").forEach(function (el) {
    const group = el.getAttribute("data-callout-group");
    const num = el.getAttribute("data-callout");
    el.addEventListener("mouseenter", function () {
      setCalloutActive(group, num, true);
    });
    el.addEventListener("mouseleave", function () {
      setCalloutActive(group, num, false);
    });
    if (el.classList.contains("callout-pin")) {
      el.addEventListener("click", function (ev) {
        ev.stopPropagation();
        const target = document.getElementById("part-" + group + "-" + num);
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          setCalloutActive(group, num, true);
          setTimeout(function () { setCalloutActive(group, num, false); }, 1800);
        }
      });
    }
  });

  /* ===== Click-to-Zoom Lightbox ===== */
  const lightbox = document.getElementById("lightbox");
  const lightboxStage = document.getElementById("lightbox-stage");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove("open");
    if (lightboxStage) lightboxStage.innerHTML = "";
  }

  document.querySelectorAll(".figure-stage").forEach(function (stage) {
    stage.addEventListener("click", function () {
      if (!lightbox || !lightboxStage) return;
      const img = stage.querySelector("img");
      if (!img) return;
      lightboxStage.innerHTML = "";
      const cloneImg = document.createElement("img");
      cloneImg.src = img.src;
      cloneImg.alt = img.alt;
      lightboxStage.appendChild(cloneImg);
      const svg = stage.querySelector("svg.callout-overlay");
      if (svg) {
        lightboxStage.appendChild(svg.cloneNode(true));
      }
      const cap = stage.closest("figure") && stage.closest("figure").querySelector(".fig-caption-text");
      if (lightboxCaption) {
        lightboxCaption.textContent = cap ? cap.textContent : img.alt;
      }
      lightbox.classList.add("open");
    });
  });

  if (lightboxClose) lightboxClose.addEventListener("click", closeLightbox);
  if (lightbox) {
    lightbox.addEventListener("click", function (ev) {
      if (ev.target === lightbox) closeLightbox();
    });
  }

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      closeLightbox();
      setSearchOpen(false);
      setDrawer(false);
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") {
      ev.preventDefault();
      setSearchOpen(true);
    }
  });
})();
