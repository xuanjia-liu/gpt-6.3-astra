(function () {
  const examples = window.EXAMPLES || [];
  const grid = document.getElementById("grid");
  const filtersEl = document.getElementById("filters");
  const stacksEl = document.getElementById("stacks");
  const countEl = document.getElementById("count");
  const emptyEl = document.getElementById("empty");
  const qEl = document.getElementById("q");
  const dialog = document.getElementById("viewer");
  const viewerVideo = document.getElementById("viewer-video");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const stackOrder = [
    "Three.js", "Blender", "C++", "Python", "Unreal", "WebGPU", "WebGL", "GLSL",
    "Unity", "Godot", "Metal", "SVG", "Suno", "Remotion", "HyperFrames", "ARM",
    "Shadertoy", "WGSL", "Nock", "YMM4", "RPG Maker", "LilyPond", "FFmpeg", "OpenCV",
  ];

  const order = [
    "Games",
    "3D scenes",
    "Motion graphics",
    "Video editing",
    "Physics simulations",
    "Music & audio",
    "UI animation",
  ];
  const present = new Set(examples.map((item) => item.category));
  const categories = order.filter((name) => present.has(name));
  for (const name of present) {
    if (!categories.includes(name)) categories.push(name);
  }

  let filter = "All";
  let stack = "All";
  let query = "";
  let visible = examples.slice();
  let openIndex = -1;
  let openId = null;
  let hoverToken = 0;
  let activeCard = null;
  const warmed = [];
  const i18n = window.I18N;
  let langId = initialLang();

  function initialLang() {
    const saved = localStorage.getItem("astra-lang");
    if (saved && i18n.strings[saved]) return saved;
    const list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || "en"];
    for (const entry of list) {
      const nav = String(entry || "").toLowerCase();
      if (nav.startsWith("ja")) return "ja";
      if (nav.startsWith("ko")) return "ko";
      if (nav.startsWith("zh")) {
        if (nav.includes("tw") || nav.includes("hk") || nav.includes("hant") || nav.includes("mo")) return "zh-Hant";
        return "zh-Hans";
      }
      const short = nav.split("-")[0];
      if (i18n.strings[short]) return short;
    }
    return "en";
  }

  function pack() {
    return i18n.strings[langId] || i18n.strings.en;
  }

  function t(key) {
    const value = pack()[key];
    return value == null ? i18n.strings.en[key] : value;
  }

  function fill(template, values) {
    return String(template).replace(/\{(\w+)\}/g, function (_, key) {
      return values[key];
    });
  }

  function categoryName(id) {
    const names = pack().categories || {};
    return names[id] || (i18n.strings.en.categories || {})[id] || id;
  }

  function titleOf(item) {
    if (langId === "en") return item.title;
    const map = i18n.titles[langId] || {};
    return map[item.id] || item.title;
  }

  function excerptOf(item) {
    if (item.id === "dimillian-afterlight") return t("afterlightBlurb");
    if (langId === "en") return item.blurb || item.excerpt || "";
    return "";
  }

  function compact(n) {
    const value = Number(n) || 0;
    if (value >= 1000000) {
      const shown = value / 1000000;
      return (shown >= 10 ? shown.toFixed(0) : shown.toFixed(1).replace(/\.0$/, "")) + "M";
    }
    if (value >= 1000) {
      const shown = value / 1000;
      return (shown >= 10 ? shown.toFixed(0) : shown.toFixed(1).replace(/\.0$/, "")) + "k";
    }
    return String(value);
  }

  function fold(value) {
    return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function matches(item) {
    if (filter === "Playable" && item.liveKind !== "play") return false;
    if (filter !== "All" && filter !== "Playable" && item.category !== filter) return false;
    if (stack !== "All" && !(item.stack || []).includes(stack)) return false;
    if (!query) return true;
    const hay = fold([item.title, titleOf(item), item.handle, item.name, item.category, categoryName(item.category), (item.stack || []).join(" "), item.excerpt].join(" "));
    return hay.includes(query);
  }

  function release(card) {
    const video = card.querySelector("video");
    video.pause();
    if (Number.isFinite(video.currentTime)) video.currentTime = 0;
    card.classList.remove("is-playing", "is-loading");
    const bar = card.querySelector(".barline");
    if (bar) bar.style.transform = "scaleX(0)";
  }

  function arm(card) {
    const video = card.querySelector("video");
    if (video.getAttribute("src")) return video;
    video.src = card.dataset.preview;
    video.addEventListener("error", function onError() {
      if (video.dataset.fell === "1") return;
      if (!card.dataset.fallback || video.src === card.dataset.fallback) return;
      video.dataset.fell = "1";
      video.src = card.dataset.fallback;
    });
    warmed.push(card);
    while (warmed.length > 4) {
      const old = warmed.shift();
      if (old === card || old === activeCard) {
        warmed.push(old);
        break;
      }
      const oldVideo = old.querySelector("video");
      oldVideo.removeAttribute("src");
      oldVideo.load();
      old.classList.remove("is-playing", "is-loading");
    }
    return video;
  }

  function playPreview(card, immediate) {
    if (reduceMotion || !card.dataset.preview) return;
    const token = ++hoverToken;
    const run = function () {
      if (token !== hoverToken) return;
      if (dialog.open) return;
      if (activeCard && activeCard !== card) release(activeCard);
      activeCard = card;
      const video = arm(card);
      card.classList.add("is-loading");
      video.muted = true;
      const pending = video.play();
      if (pending && pending.then) {
        pending.then(function () {
          if (token !== hoverToken || activeCard !== card) {
            video.pause();
            return;
          }
          card.classList.add("is-playing");
          card.classList.remove("is-loading");
        }).catch(function () {
          card.classList.remove("is-loading");
        });
      }
    };
    if (immediate) run();
    else window.setTimeout(run, 90);
  }

  function stopPreview(card) {
    hoverToken += 1;
    if (activeCard === card) {
      release(card);
      activeCard = null;
    }
  }

  function renderFilters() {
    const playable = examples.filter((item) => item.liveKind === "play").length;
    const chips = [{ id: "All", label: t("all") + " " + examples.length }];
    if (playable) chips.push({ id: "Playable", label: t("playable") + " " + playable });
    for (const name of categories) {
      const n = examples.filter((item) => item.category === name).length;
      chips.push({ id: name, label: categoryName(name) + " " + n });
    }
    filtersEl.setAttribute("aria-label", t("categoriesLabel"));
    filtersEl.replaceChildren();
    for (const chip of chips) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = chip.label;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", chip.id === filter ? "true" : "false");
      button.addEventListener("click", function () {
        filter = chip.id;
        renderFilters();
        renderGrid();
      });
      filtersEl.appendChild(button);
    }
    pinChip(filtersEl);
  }

  function renderStacks() {
    const counts = {};
    for (const item of examples) {
      for (const name of item.stack || []) counts[name] = (counts[name] || 0) + 1;
    }
    const names = Object.keys(counts).filter(function (name) { return counts[name] >= 2; });
    names.sort(function (a, b) {
      const ia = stackOrder.indexOf(a);
      const ib = stackOrder.indexOf(b);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      return counts[b] - counts[a];
    });
    const chips = [{ id: "All", label: t("all") }];
    for (const name of names) chips.push({ id: name, label: name + " " + counts[name] });
    stacksEl.setAttribute("aria-label", t("stackLabel"));
    stacksEl.replaceChildren();
    for (const chip of chips) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = chip.label;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", chip.id === stack ? "true" : "false");
      button.addEventListener("click", function () {
        stack = chip.id;
        renderStacks();
        renderGrid();
      });
      stacksEl.appendChild(button);
    }
    pinChip(stacksEl);
  }

  function pinChip(container) {
    const selected = container.querySelector('[aria-selected="true"]');
    if (!selected) return;
    const box = container.getBoundingClientRect();
    const chip = selected.getBoundingClientRect();
    if (chip.left < box.left - 1) container.scrollLeft -= box.left - chip.left;
    else if (chip.right > box.right + 1) container.scrollLeft += chip.right - box.right;
  }

  function renderGrid() {
    visible = examples.filter(matches);
    countEl.textContent = visible.length === examples.length
      ? fill(t("clips"), { n: examples.length })
      : fill(t("of"), { n: visible.length, total: examples.length });
    emptyEl.hidden = visible.length !== 0;
    grid.replaceChildren();
    if (activeCard) {
      release(activeCard);
      activeCard = null;
    }

    for (const item of visible) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "card";
      card.dataset.id = item.id;
      card.dataset.preview = item.preview || "";
      card.dataset.fallback = item.fallback || "";

      const frame = document.createElement("div");
      frame.className = "frame";

      const img = document.createElement("img");
      img.alt = "";
      img.src = item.poster;
      img.addEventListener("error", function () {
        if (img.dataset.fell === "1") return;
        if (!item.posterFallback || img.src === item.posterFallback) return;
        img.dataset.fell = "1";
        img.src = item.posterFallback;
      });

      const video = document.createElement("video");
      video.muted = true;
      video.defaultMuted = true;
      video.loop = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "");
      video.preload = "none";
      video.setAttribute("aria-hidden", "true");
      video.poster = item.poster;

      const bar = document.createElement("span");
      bar.className = "barline";
      video.addEventListener("timeupdate", function () {
        if (!video.duration) return;
        bar.style.transform = "scaleX(" + (video.currentTime / video.duration) + ")";
      });

      const time = document.createElement("span");
      time.className = "time";
      time.textContent = item.duration || "";

      frame.append(img, video, bar, time);
      if (item.liveKind === "play") {
        const demo = document.createElement("span");
        demo.className = "demo";
        demo.textContent = t("badge");
        frame.appendChild(demo);
      }

      const meta = document.createElement("div");
      meta.className = "meta";
      const title = document.createElement("h2");
      title.textContent = titleOf(item);
      const by = document.createElement("p");
      by.className = "by";
      by.textContent = "@" + item.handle + " · " + categoryName(item.category) + (item.likes ? " · " + compact(item.likes) : "");
      meta.append(title, by);
      if ((item.stack || []).length) {
        const tools = document.createElement("p");
        tools.className = "tools";
        tools.textContent = item.stack.join(" · ");
        meta.appendChild(tools);
      }
      card.append(frame, meta);

      card.addEventListener("pointerenter", function (event) {
        if (event.pointerType === "touch") return;
        playPreview(card, false);
      });
      card.addEventListener("pointerleave", function () {
        stopPreview(card);
      });
      card.addEventListener("click", function () {
        openItem(item.id);
      });

      grid.appendChild(card);
    }
  }

  function findCard(id) {
    return grid.querySelector('.card[data-id="' + CSS.escape(id) + '"]');
  }

  function openItem(id) {
    const index = visible.findIndex((item) => item.id === id);
    if (index < 0) return;
    openIndex = index;
    const item = visible[index];
    const card = findCard(id);
    if (card) stopPreview(card);

    openId = item.id;
    fillViewer(item);
    const post = document.getElementById("viewer-post");
    post.href = item.post;
    const live = document.getElementById("viewer-live");
    if (item.live) {
      live.hidden = false;
      live.href = item.live;
    } else {
      live.hidden = true;
      live.removeAttribute("href");
    }

    viewerVideo.poster = item.poster;
    viewerVideo.src = item.full || item.preview || item.fallback;
    viewerVideo.onerror = function () {
      if (viewerVideo.dataset.fell === "1") return;
      if (!item.fallback || viewerVideo.src === item.fallback) return;
      viewerVideo.dataset.fell = "1";
      viewerVideo.src = item.fallback;
      viewerVideo.play().catch(function () {});
    };
    viewerVideo.dataset.fell = "";
    if (!dialog.open) dialog.showModal();
    viewerVideo.play().catch(function () {});
  }

  function fillViewer(item) {
    document.getElementById("viewer-title").textContent = titleOf(item);
    document.getElementById("viewer-kicker").textContent =
      "@" + item.handle + " · " + categoryName(item.category) +
      ((item.stack || []).length ? " · " + item.stack.join(" · ") : "") +
      (item.duration ? " · " + item.duration : "") +
      (item.likes ? " · " + compact(item.likes) + " " + t("likes") : "") +
      (item.views ? " · " + compact(item.views) + " " + t("views") : "");
    document.getElementById("viewer-excerpt").textContent = excerptOf(item);
    document.getElementById("viewer-post").textContent = t("post");
    document.getElementById("viewer-live").textContent = item.liveKind === "source" ? t("source") : t("demo");
    document.getElementById("viewer-prev").textContent = t("prev");
    document.getElementById("viewer-next").textContent = t("next");
    document.getElementById("viewer-close").textContent = t("close");
  }

  function applyLanguage() {
    const meta = i18n.langs.find(function (item) { return item.id === langId; }) || i18n.langs[0];
    document.documentElement.lang = meta.html;
    document.title = t("pageTitle");
    document.querySelector(".kicker").textContent = t("kicker");
    document.querySelector(".deck").textContent = t("deck");
    document.querySelector(".colophon p").textContent = t("footer");
    document.getElementById("empty").textContent = t("empty");
    document.getElementById("lang-label").textContent = t("language");
    qEl.placeholder = t("search");
    qEl.setAttribute("aria-label", t("searchLabel"));
    document.getElementById("search-label").textContent = t("searchLabel");
    const select = document.getElementById("lang");
    select.setAttribute("aria-label", t("language"));
    renderFilters();
    renderStacks();
    renderGrid();
    if (dialog.open && openId) {
      const item = examples.find(function (entry) { return entry.id === openId; });
      if (item) fillViewer(item);
    }
  }

  function step(delta) {
    if (!visible.length) return;
    const next = (openIndex + delta + visible.length) % visible.length;
    openItem(visible[next].id);
  }

  document.getElementById("viewer-close").addEventListener("click", function () {
    dialog.close();
  });
  document.getElementById("viewer-prev").addEventListener("click", function () { step(-1); });
  document.getElementById("viewer-next").addEventListener("click", function () { step(1); });
  dialog.addEventListener("close", function () {
    openId = null;
    viewerVideo.pause();
    viewerVideo.removeAttribute("src");
    viewerVideo.load();
  });
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("cancel", function () {
    viewerVideo.pause();
  });

  qEl.addEventListener("input", function () {
    query = fold(qEl.value.trim());
    renderGrid();
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "/" && document.activeElement !== qEl && !dialog.open) {
      event.preventDefault();
      qEl.focus();
    }
    if (!dialog.open) return;
    if (event.key === "ArrowRight") step(1);
    if (event.key === "ArrowLeft") step(-1);
  });

  const langSelect = document.getElementById("lang");
  for (const entry of i18n.langs) {
    const option = document.createElement("option");
    option.value = entry.id;
    option.textContent = entry.label;
    langSelect.appendChild(option);
  }
  langSelect.value = langId;
  langSelect.addEventListener("change", function () {
    langId = langSelect.value;
    localStorage.setItem("astra-lang", langId);
    applyLanguage();
  });

  applyLanguage();
})();
