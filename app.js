(function () {
  const examples = window.EXAMPLES || [];
  const $ = function (id) { return document.getElementById(id); };
  const grid = $("grid");
  const filtersEl = $("filters");
  const stacksEl = $("stacks");
  const sortEl = $("sort");
  const countEl = $("count");
  const emptyEl = $("empty");
  const resetEl = $("reset");
  const playChipEl = $("play-chip");
  const toolbarEl = document.querySelector(".toolbar");
  const emptyResetEl = $("empty-reset");
  const qEl = $("q");
  const dialog = $("viewer");
  const viewerVideo = $("viewer-video");
  const toTop = $("to-top");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const stackOrder = [
    "Three.js", "Blender", "C++", "Python", "Unreal", "WebGPU", "WebGL", "GLSL",
    "Unity", "Godot", "Metal", "SVG", "Suno", "Remotion", "HyperFrames", "ARM",
    "Shadertoy", "WGSL", "Nock", "YMM4", "RPG Maker", "LilyPond", "FFmpeg", "OpenCV",
  ];

  const order = [
    "Games",
    "3D scenes",
    "Motion graphics",
    "UI animation",
    "Video editing",
    "Physics simulations",
    "Music & audio",
  ];
  const present = new Set(examples.map((item) => item.category));
  const categories = order.filter((name) => present.has(name));
  for (const name of present) {
    if (!categories.includes(name)) categories.push(name);
  }

  const sorts = [
    { id: "featured", key: "sortLikes" },
    { id: "views", key: "sortViews" },
    { id: "newest", key: "sortNewest" },
  ];

  // X status ids are snowflakes that carry the post time; other sources give it in `posted`.
  function postTime(item) {
    const match = /\/status\/(\d+)/.exec(item.post || "");
    if (match) return Number((BigInt(match[1]) >> 22n) + 1288834974657n);
    return Date.parse(item.posted || "") || 0;
  }

  function sourceOf(item) {
    return item.source || "x";
  }

  let filter = "All";
  let stack = "All";
  let query = "";
  let sort = "featured";
  let playOnly = false;
  let langFirst = localStorage.getItem("astra-lang-first") === "1";
  let visible = examples.slice();
  let openIndex = -1;
  let openId = null;
  let hoverToken = 0;
  let activeCard = null;
  let firstRender = true;
  const warmed = [];
  const i18n = window.I18N;
  let langId = initialLang();

  const revealer = "IntersectionObserver" in window && !reduceMotion
    ? new IntersectionObserver(function (entries) {
        let i = 0;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const card = entry.target;
          card.style.transitionDelay = (i++ * 60) + "ms";
          card.classList.add("in");
          revealer.unobserve(card);
          card.addEventListener("transitionend", function clear() {
            card.style.transitionDelay = "";
            card.classList.remove("reveal", "in");
            card.removeEventListener("transitionend", clear);
          });
        }
      }, { rootMargin: "0px 0px -40px 0px" })
    : null;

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
    return value.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }

  function platformLogo(source) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "logo logo-" + source);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", t("src_" + source));
    const title = document.createElementNS(SVG_NS, "title");
    title.textContent = t("src_" + source);
    const use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", "#logo-" + source);
    svg.append(title, use);
    return svg;
  }

  function icon(name) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", "#i-" + name);
    svg.appendChild(use);
    return svg;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function matches(item) {
    if (playOnly && item.liveKind !== "play") return false;
    if (filter !== "All" && item.category !== filter) return false;
    if (stack !== "All" && !(item.stack || []).includes(stack)) return false;
    if (!query) return true;
    const hay = fold([item.title, titleOf(item), item.handle, item.name, item.category, categoryName(item.category), (item.stack || []).join(" "), item.excerpt].join(" "));
    return hay.includes(query) || howHay(item).includes(query);
  }

  // Search also looks inside "How it was made": the steps, prompt, tools, notes and link
  // labels, in English and in the current language once its notes have loaded. Prompts can
  // run to thousands of characters, so each example's text is folded once and kept.
  const howHays = new Map();
  function howHay(item) {
    const key = langId + "|" + item.id;
    if (howHays.has(key)) return howHays.get(key);
    const how = (window.HOW || {})[item.id] || {};
    const local = (window.HOW_I18N || {})[langId] || {};
    const own = local[item.id] || {};
    const labels = local._l || {};
    const parts = [how.model, how.via, (how.tools || []).join(" "), (how.steps || []).join(" "), how.human, how.note];
    if (how.prompt) parts.push(how.prompt.t, how.prompt.note);
    parts.push((own.s || []).join(" "), own.h, own.n, own.pn);
    for (const link of how.links || []) parts.push(link.l, labels[link.l]);
    const hay = fold(parts.filter(Boolean).join(" "));
    howHays.set(key, hay);
    return hay;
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
      if (activeCard === card) video.play().catch(function () {});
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

  // The chip counts follow the Playable switch, so they always say how many cards a chip would show.
  function countPool() {
    return playOnly ? examples.filter((item) => item.liveKind === "play") : examples;
  }

  function renderChips(container, chips, current, onPick) {
    container.replaceChildren();
    for (const chip of chips) {
      const button = el("button");
      button.type = "button";
      button.append(chip.label);
      if (chip.n != null) button.appendChild(el("span", "n", String(chip.n)));
      if (chip.n === 0) button.classList.add("is-empty");
      button.setAttribute("aria-pressed", chip.id === current ? "true" : "false");
      button.addEventListener("click", function () { onPick(chip.id); });
      container.appendChild(button);
    }
    pinChip(container);
  }

  function renderFilters() {
    const pool = countPool();
    const chips = [{ id: "All", label: t("all"), n: pool.length }];
    for (const name of categories) {
      const n = pool.filter((item) => item.category === name).length;
      chips.push({ id: name, label: categoryName(name), n: n });
    }
    filtersEl.setAttribute("aria-label", t("categoriesLabel"));
    renderChips(filtersEl, chips, filter, function (id) {
      filter = id;
      renderFilters();
      renderGrid();
    });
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
    // The chips stay put when Playable is on; only their counts change.
    const shown = {};
    for (const item of countPool()) {
      for (const name of item.stack || []) shown[name] = (shown[name] || 0) + 1;
    }
    const chips = [{ id: "All", label: t("stackAll") }];
    for (const name of names) chips.push({ id: name, label: name, n: shown[name] || 0 });
    stacksEl.setAttribute("aria-label", t("stackLabel"));
    renderChips(stacksEl, chips, stack, function (id) {
      stack = id;
      renderStacks();
      renderGrid();
    });
  }

  /* ---------- View menu: sort and the Playable switch, collapsed to a summary ---------- */
  const viewMenu = $("view-menu");
  const viewSort = $("view-sort");
  const viewPanel = $("view-panel");
  const viewSummary = $("view-summary");
  const playToggle = $("play-toggle");
  const playableCount = examples.filter((item) => item.liveKind === "play").length;
  const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
  let viewPinned = false;
  let viewHovered = false;
  let viewLeaveTimer = 0;

  if (!playableCount) {
    playToggle.hidden = true;
    viewMenu.querySelector(".view-sep").hidden = true;
  }

  function syncViewMenu() {
    const open = viewPinned || viewHovered;
    viewMenu.classList.toggle("open", open);
    viewSummary.setAttribute("aria-expanded", open ? "true" : "false");
    viewPanel.inert = !open;
  }

  function closeViewMenu() {
    viewPinned = false;
    viewHovered = false;
    syncViewMenu();
  }

  function renderSort() {
    sortEl.setAttribute("aria-label", t("sortLabel"));
    sortEl.replaceChildren();
    for (const entry of sorts) {
      const button = el("button", "", t(entry.key));
      button.type = "button";
      button.setAttribute("aria-pressed", entry.id === sort ? "true" : "false");
      button.addEventListener("click", function () {
        sort = entry.id;
        renderSort();
        renderGrid();
      });
      sortEl.appendChild(button);
    }
    $("play-label").textContent = t("playable");
    $("play-count").textContent = playableCount;
    playToggle.setAttribute("aria-pressed", playOnly ? "true" : "false");
    toolbarEl.classList.toggle("is-playable", playOnly);
    const current = sorts.find(function (entry) { return entry.id === sort; });
    $("view-summary-text").textContent = t(current.key);
    viewSummary.setAttribute("aria-label", t("sortLabel") + ": " + $("view-summary-text").textContent);
  }

  function setPlayOnly(on) {
    playOnly = on;
    renderSort();
    renderFilters();
    renderStacks();
    renderGrid();
  }
  playToggle.addEventListener("click", function () { setPlayOnly(!playOnly); });
  viewSummary.addEventListener("click", function () {
    // A click on a menu that hover already opened pins it; a second click closes.
    if (viewPinned) closeViewMenu();
    else { viewPinned = true; syncViewMenu(); }
  });
  // Hover opens only the sort part, so Playable never shifts under the pointer.
  viewSort.addEventListener("mouseenter", function () {
    if (!canHover.matches) return;
    clearTimeout(viewLeaveTimer);
    viewHovered = true;
    syncViewMenu();
  });
  viewSort.addEventListener("mouseleave", function () {
    if (!canHover.matches) return;
    viewLeaveTimer = window.setTimeout(function () {
      viewHovered = false;
      syncViewMenu();
    }, 180);
  });
  viewSort.addEventListener("focusout", function (event) {
    if (event.relatedTarget && !viewSort.contains(event.relatedTarget)) closeViewMenu();
  });
  document.addEventListener("pointerdown", function (event) {
    if (viewPinned && !viewSort.contains(event.target)) closeViewMenu();
  });
  viewSort.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !viewMenu.classList.contains("open")) return;
    event.stopPropagation();
    closeViewMenu();
    viewSummary.focus();
  });
  syncViewMenu();

  /* ---------- Hero: stats that count up once, on first sight ---------- */
  let statsCounted = false;
  let statsRaf = 0;
  let statsStart = null;

  function renderStats() {
    const creators = new Set(examples.map((item) => item.handle)).size;
    const playable = examples.filter((item) => item.liveKind === "play").length;
    const views = examples.reduce((sum, item) => sum + (Number(item.views) || 0), 0);
    const whole = function (n) { return String(Math.round(n)); };
    const rows = [
      [t("statClips"), examples.length, whole],
      [t("statCreators"), creators, whole],
      [t("statDemos"), playable, whole],
      [t("statViews"), views, compact],
    ];
    const stats = $("stats");
    stats.replaceChildren();
    const cells = [];
    for (const row of rows) {
      const box = el("div", "stat");
      const dd = el("dd", "", row[2](statsCounted || reduceMotion ? row[1] : 0));
      box.append(el("dt", "", row[0]), dd);
      stats.appendChild(box);
      cells.push({ dd: dd, target: row[1], format: row[2] });
    }
    if (statsCounted || reduceMotion || !("IntersectionObserver" in window)) {
      statsCounted = true;
      for (const cell of cells) cell.dd.textContent = cell.format(cell.target);
      return;
    }
    // Count up the first time the hover card opens.
    const wrap = stats.parentElement;
    if (statsStart) {
      wrap.removeEventListener("mouseenter", statsStart);
      wrap.removeEventListener("focusin", statsStart);
    }
    const start = statsStart = function () {
      wrap.removeEventListener("mouseenter", start);
      wrap.removeEventListener("focusin", start);
      statsStart = null;
      if (statsCounted) return;
      statsCounted = true;
      const t0 = performance.now();
      const tick = function (now) {
        const p = Math.min(1, (now - t0) / 1600);
        const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
        for (const cell of cells) cell.dd.textContent = cell.format(cell.target * eased);
        if (p < 1) statsRaf = requestAnimationFrame(tick);
      };
      statsRaf = requestAnimationFrame(tick);
    };
    wrap.addEventListener("mouseenter", start);
    wrap.addEventListener("focusin", start);
  }

  /* ---------- Hero: rotating category in the second line ---------- */
  let rotTimer = 0;

  function renderHeroLine() {
    clearInterval(rotTimer);
    const line = $("hero-line");
    line.replaceChildren();
    const words = categories.map(categoryName);
    const rot = el("span", "rotator");
    rot.setAttribute("aria-hidden", "true");
    for (const part of String(t("heroLine")).split(/(\{n\}|\{rot\})/)) {
      if (part === "{n}") line.append(el("span", "hero-count", String(examples.length)));
      else if (part === "{rot}") line.append(rot, el("span", "sr", words.join(", ")));
      else if (part) line.append(part);
    }
    const measure = el("span", "measure");
    let current = el("span", "word", words[0]);
    rot.append(measure, current);
    // Sub-pixel width plus equal side space; offsetWidth would round down.
    const fit = function (word) {
      measure.textContent = word;
      const side = parseFloat(getComputedStyle(rot).fontSize) * 0.45;
      rot.style.width = (measure.getBoundingClientRect().width + side * 2) + "px";
    };
    fit(words[0]);
    if (reduceMotion || words.length < 2) return;
    let index = 0;
    rotTimer = window.setInterval(function () {
      if (!heroVisible || document.hidden) return;
      index = (index + 1) % words.length;
      const next = el("span", "word pre", words[index]);
      rot.appendChild(next);
      fit(words[index]);
      current.classList.add("out");
      // Flush the start position, then let it slide in. Not tied to
      // animation frames, which pause in background tabs.
      void next.offsetWidth;
      next.className = "word";
      const old = current;
      current = next;
      window.setTimeout(function () { old.remove(); }, 460);
    }, 2200);
  }

  /* ---------- Hero: a clip playing inside the title ---------- */
  const titleClip = $("title-clip");
  const localClips = examples.filter((item) => (item.preview || "").startsWith("clips/"));
  let clipIndex = 0;
  let clipVideo = null;
  let heroVisible = true;

  function clipItem() {
    return localClips[clipIndex % localClips.length];
  }

  function labelTitleClip() {
    if (!localClips.length) return;
    const title = titleOf(clipItem());
    titleClip.setAttribute("aria-label", fill(t("playClip"), { title: title }));
    titleClip.title = title;
  }

  function syncTitleClip() {
    if (!clipVideo) return;
    if (heroVisible && !dialog.open && !document.hidden) clipVideo.play().catch(function () {});
    else clipVideo.pause();
  }

  function setupTitleClip() {
    if (!localClips.length) {
      titleClip.hidden = true;
      return;
    }
    const first = clipItem();
    if (reduceMotion) {
      const img = el("img");
      img.alt = "";
      img.src = first.poster;
      titleClip.appendChild(img);
    } else {
      clipVideo = el("video");
      clipVideo.muted = true;
      clipVideo.defaultMuted = true;
      clipVideo.loop = true;
      clipVideo.playsInline = true;
      clipVideo.setAttribute("playsinline", "");
      clipVideo.setAttribute("aria-hidden", "true");
      clipVideo.poster = first.poster;
      clipVideo.src = first.preview;
      titleClip.appendChild(clipVideo);
      syncTitleClip();
      window.setInterval(function () {
        if (!heroVisible || dialog.open || document.hidden) return;
        clipIndex = (clipIndex + 1) % localClips.length;
        titleClip.classList.add("swapping");
        window.setTimeout(function () {
          const item = clipItem();
          clipVideo.poster = item.poster;
          clipVideo.src = item.preview;
          syncTitleClip();
          titleClip.classList.remove("swapping");
          labelTitleClip();
        }, 500);
      }, 4000);
    }
    titleClip.addEventListener("click", function () { openItem(clipItem().id); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        heroVisible = entries[0].isIntersecting;
        syncTitleClip();
      }).observe(document.querySelector(".hero"));
    }
    document.addEventListener("visibilitychange", syncTitleClip);
    labelTitleClip();
  }

  function pinChip(container) {
    const selected = container.querySelector('[aria-pressed="true"]');
    if (!selected) return;
    const box = container.getBoundingClientRect();
    const chip = selected.getBoundingClientRect();
    if (chip.left < box.left - 1) container.scrollLeft -= box.left - chip.left;
    else if (chip.right > box.right + 1) container.scrollLeft += chip.right - box.right;
  }

  function filtered() {
    return filter !== "All" || stack !== "All" || query !== "" || playOnly;
  }

  function resetFilters() {
    filter = "All";
    stack = "All";
    query = "";
    playOnly = false;
    qEl.value = "";
    renderSort();
    renderFilters();
    renderStacks();
    renderGrid();
  }

  function buildCard(item) {
    const card = el("button", "card");
    card.type = "button";
    card.dataset.id = item.id;
    card.dataset.preview = item.preview || "";
    card.dataset.fallback = item.fallback || "";

    const frame = el("div", "frame");
    const img = el("img");
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.src = item.poster;
    img.addEventListener("error", function () {
      if (img.dataset.fell === "1") return;
      if (!item.posterFallback || img.src === item.posterFallback) return;
      img.dataset.fell = "1";
      img.src = item.posterFallback;
    });

    const video = el("video");
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.preload = "none";
    video.setAttribute("aria-hidden", "true");

    const bar = el("span", "barline");
    video.addEventListener("timeupdate", function () {
      if (!video.duration) return;
      bar.style.transform = "scaleX(" + (video.currentTime / video.duration) + ")";
    });

    const pip = el("span", "pip");
    pip.appendChild(icon("play"));
    frame.append(img, video, bar, pip);
    // The pill names where the post is (X, YouTube, Xiaohongshu) with its logo, then the length.
    const pill = el("span", "time");
    pill.appendChild(platformLogo(sourceOf(item)));
    if (item.duration) pill.append(item.duration);
    frame.appendChild(pill);
    if (item.liveKind === "play") frame.appendChild(el("span", "demo", t("badge")));

    const meta = el("div", "meta");
    meta.appendChild(el("h2", "", titleOf(item)));
    const by = el("p", "by");
    by.append(el("b", "", "@" + item.handle), " · " + categoryName(item.category));
    meta.appendChild(by);

    const foot = el("div", "card-foot");
    const tags = el("div", "tags");
    for (const name of (item.stack || []).slice(0, 3)) tags.appendChild(el("span", "tag", name));
    foot.appendChild(tags);
    if (item.likes) {
      const likes = el("span", "likes");
      likes.append(icon("heart"), compact(item.likes));
      likes.setAttribute("aria-label", compact(item.likes) + " " + t("likes"));
      foot.appendChild(likes);
    }
    meta.appendChild(foot);
    card.append(frame, meta);

    card.addEventListener("pointerenter", function (event) {
      if (event.pointerType === "touch") return;
      playPreview(card, false);
    });
    card.addEventListener("pointerleave", function () {
      stopPreview(card);
    });
    card.addEventListener("focus", function () {
      if (card.matches(":focus-visible")) playPreview(card, false);
    });
    card.addEventListener("blur", function () {
      stopPreview(card);
    });
    card.addEventListener("click", function () {
      openItem(item.id);
    });
    return card;
  }

  function renderGrid() {
    visible = examples.filter(matches);
    if (sort === "views") {
      visible.sort(function (a, b) { return (Number(b.views) || 0) - (Number(a.views) || 0); });
    } else if (sort === "newest") {
      visible.sort(function (a, b) {
        return postTime(b) - postTime(a);
      });
    }
    // Posts written in the page's language move to the front; each group keeps the sort order.
    if (langFirst) {
      const ranked = visible.map(function (item, i) { return [langRank(item), i, item]; });
      ranked.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
      visible = ranked.map(function (entry) { return entry[2]; });
    }
    countEl.textContent = visible.length === examples.length
      ? fill(t("clips"), { n: examples.length })
      : fill(t("of"), { n: visible.length, total: examples.length });
    emptyEl.hidden = visible.length !== 0;
    resetEl.hidden = !filtered() || visible.length === 0;
    playChipEl.hidden = !playOnly;
    grid.replaceChildren();
    if (activeCard) {
      release(activeCard);
      activeCard = null;
    }
    warmed.length = 0;

    const frag = document.createDocumentFragment();
    for (const item of visible) {
      const card = buildCard(item);
      if (firstRender && revealer) {
        card.classList.add("reveal");
        revealer.observe(card);
      }
      frag.appendChild(card);
    }
    grid.appendChild(frag);
    firstRender = false;
  }

  function findCard(id) {
    return grid.querySelector('.card[data-id="' + CSS.escape(id) + '"]');
  }

  function setHash(id) {
    const url = location.pathname + location.search + (id ? "#" + encodeURIComponent(id) : "");
    history.replaceState(null, "", url);
  }

  function openItem(id) {
    let index = visible.findIndex((item) => item.id === id);
    if (index < 0) {
      if (!examples.some((item) => item.id === id)) return;
      resetFilters();
      index = visible.findIndex((item) => item.id === id);
    }
    openIndex = index;
    const item = visible[index];
    const card = findCard(id);
    if (card) stopPreview(card);

    openId = item.id;
    fillViewer(item);
    $("viewer-post").href = item.post;
    const live = $("viewer-live");
    if (item.live) {
      live.hidden = false;
      live.href = item.live;
    } else {
      live.hidden = true;
      live.removeAttribute("href");
    }

    clearEmbed();
    if (item.embed) {
      // Sites like YouTube only play inside their own player. The page sends no referrer
      // (X clips need that), but YouTube's player refuses to start without one.
      viewerVideo.hidden = true;
      viewerVideo.pause();
      viewerVideo.removeAttribute("src");
      viewerVideo.load();
      const frameEl = viewerVideo.parentElement;
      frameEl.classList.toggle("is-vertical", !!item.vertical);
      const iframe = el("iframe", "viewer-embed");
      iframe.src = item.embed + (item.embed.includes("?") ? "&" : "?") + "autoplay=1&rel=0&playsinline=1";
      iframe.title = titleOf(item);
      iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = "strict-origin-when-cross-origin";
      frameEl.appendChild(iframe);
      if (!dialog.open) dialog.showModal();
      syncTitleClip();
      setHash(item.id);
      return;
    }
    viewerVideo.hidden = false;
    viewerVideo.poster = item.poster;
    viewerVideo.dataset.fell = "";
    viewerVideo.onerror = function () {
      if (viewerVideo.dataset.fell === "1") return;
      if (!item.fallback || viewerVideo.src === item.fallback) return;
      viewerVideo.dataset.fell = "1";
      viewerVideo.src = item.fallback;
      viewerVideo.play().catch(function () {});
    };
    viewerVideo.src = item.full || item.preview || item.fallback;
    if (!dialog.open) dialog.showModal();
    syncTitleClip();
    setHash(item.id);
    viewerVideo.play().catch(function () {});
  }

  function clearEmbed() {
    const frameEl = viewerVideo.parentElement;
    frameEl.classList.remove("is-vertical");
    for (const old of frameEl.querySelectorAll("iframe")) old.remove();
  }

  function fillViewer(item) {
    $("viewer-title").textContent = titleOf(item);
    $("viewer-kicker").textContent = "@" + item.handle + (item.name && item.name !== item.handle ? " · " + item.name : "") + " · " + categoryName(item.category);

    const stats = $("viewer-stats");
    stats.replaceChildren();
    function stat(name, text, className) {
      const li = el("li", className || "");
      if (name) li.appendChild(icon(name));
      li.append(text);
      stats.appendChild(li);
    }
    if (item.duration) stat("clock", item.duration);
    if (item.likes) stat("heart", compact(item.likes) + " " + t("likes"));
    if (item.views) stat("eye", compact(item.views) + " " + t("views"));
    for (const name of item.stack || []) stat(null, name, "stack");

    $("viewer-excerpt").textContent = excerptOf(item);
    $("viewer-post").firstElementChild.textContent = sourceOf(item) === "x" ? t("post") : t("post_" + sourceOf(item));
    $("viewer-live").firstElementChild.textContent = item.liveKind === "source" ? t("source") : t("demo");
    $("viewer-prev").setAttribute("aria-label", t("prev"));
    $("viewer-next").setAttribute("aria-label", t("next"));
    $("viewer-close").setAttribute("aria-label", t("close"));
    $("viewer-prev").title = t("prev");
    $("viewer-next").title = t("next");
    $("viewer-count").textContent = (openIndex + 1) + " / " + visible.length;
    renderHow(item);
  }

  // "How it was made": what the creator said about the prompt, tools and steps.
  const HOW = window.HOW || {};

  // Steps, notes and the "by hand" line are written in English. Each other language
  // has its translations in how-i18n/<lang>.js, loaded the first time it is chosen.
  const howLoads = {};
  function loadHowLang(id) {
    if (id === "en" || howLoads[id]) return;
    howLoads[id] = true;
    const script = document.createElement("script");
    script.src = "how-i18n/" + id + ".js";
    script.onload = function () {
      for (const key of howHays.keys()) if (key.startsWith(id + "|")) howHays.delete(key);
      if (langId === id && query) renderGrid();
      if (langId !== id || !dialog.open || !openId) return;
      const item = examples.find(function (entry) { return entry.id === openId; });
      if (item) renderHow(item);
    };
    script.onerror = function () { howLoads[id] = false; };
    document.head.appendChild(script);
  }

  function howText(item, how) {
    const local = ((window.HOW_I18N || {})[langId] || {})[item.id] || {};
    return {
      steps: local.s && local.s.length === (how.steps || []).length ? local.s : how.steps || [],
      human: local.h || how.human,
      note: local.n || how.note,
      promptNote: local.pn || (how.prompt && how.prompt.note)
    };
  }
  const LINK_ICON = { code: "code", demo: "play", article: "doc", thread: "thread", video: "play", other: "link" };
  const LINK_ORDER = ["code", "demo", "article", "thread", "video", "other"];

  function hostOf(url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); } catch (e) { return ""; }
  }

  function duration(mins) {
    const unit = mins >= 2880 ? "day" : mins >= 120 ? "hour" : "minute";
    const value = unit === "day" ? Math.round(mins / 144) / 10 : unit === "hour" ? Math.round(mins / 6) / 10 : mins;
    try {
      return new Intl.NumberFormat(document.documentElement.lang, { style: "unit", unit: unit, unitDisplay: "short" }).format(value);
    } catch (e) {
      return value + (unit === "day" ? " d" : unit === "hour" ? " h" : " min");
    }
  }

  function renderHow(item) {
    const root = $("viewer-how");
    root.replaceChildren();
    const how = HOW[item.id] || { basis: "none" };
    const text = howText(item, how);

    const head = el("header", "how-head");
    const title = el("h3", "", t("howTitle"));
    title.id = "how-title";
    head.appendChild(title);
    const basis = how.basis || "none";
    if (basis !== "none") head.appendChild(el("span", "how-basis is-" + basis, t(basis === "author" ? "howAuthor" : "howPartial")));
    root.appendChild(head);

    const facts = [];
    // Every example is made with Astra, so the model is only worth a row when it names a level or mode.
    if (how.model && how.model !== "GPT-6.3 Astra") facts.push(["factModel", how.model]);
    if (how.via) facts.push(["factVia", how.via]);
    if (how.mins) facts.push(["factTime", duration(how.mins)]);
    if (how.prompts) facts.push(["factPrompts", how.prompts === 1 ? t("onePrompt") : fill(t("nPrompts"), { n: how.prompts })]);
    const tools = how.tools || [];
    const steps = text.steps;
    const links = (how.links || []).slice().sort(function (a, b) {
      return LINK_ORDER.indexOf(a.k) - LINK_ORDER.indexOf(b.k);
    });

    // A demo link that only repeats the "Open the demo" button doesn't count as something to show.
    const bare = function (url) { return String(url || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/+$/, "").toLowerCase(); };
    const newLinks = links.filter(function (link) { return bare(link.u) !== bare(item.live); });
    // With nothing from the creator, only source code or a demo justifies the section.
    const useful = basis === "none" ? newLinks.filter(function (link) { return link.k === "code" || link.k === "demo"; }) : newLinks;
    const empty = !facts.length && !tools.length && !steps.length && !(how.prompt && how.prompt.t) && !text.human && !text.note && !useful.length;
    // Nothing known about how it was made: leave the section out entirely.
    root.hidden = empty;
    if (empty) return;

    const main = el("div", "how-main");
    const side = el("div", "how-side");

    if (steps.length) {
      const block = el("div", "how-block");
      block.appendChild(el("h4", "how-label", t("howSteps")));
      const ol = el("ol", "how-steps");
      for (const text of steps) ol.appendChild(el("li", "", text));
      block.appendChild(ol);
      main.appendChild(block);
    }

    if (how.prompt && how.prompt.t) {
      const block = el("div", "how-block how-prompt");
      const bar = el("div", "how-prompt-bar");
      bar.appendChild(el("h4", "how-label", t("howPrompt")));
      if (how.prompt.part) bar.appendChild(el("span", "how-tag", t("promptPart")));
      const copy = el("button", "how-copy");
      copy.type = "button";
      copy.appendChild(icon("copy"));
      const copyText = el("span", "", t("copy"));
      copy.appendChild(copyText);
      copy.addEventListener("click", function () {
        const done = function () {
          copy.replaceChildren(icon("check"), el("span", "", t("copied")));
          window.setTimeout(function () { copy.replaceChildren(icon("copy"), el("span", "", t("copy"))); }, 1600);
        };
        if (navigator.clipboard) navigator.clipboard.writeText(how.prompt.t).then(done, function () {});
      });
      bar.appendChild(copy);
      block.appendChild(bar);
      const pre = el("pre", "how-prompt-text", how.prompt.t);
      if (how.prompt.lang) pre.lang = how.prompt.lang;
      block.appendChild(pre);
      if (how.prompt.t.length > 420) {
        pre.classList.add("is-clamped");
        const more = el("button", "how-more", t("promptMore"));
        more.type = "button";
        more.setAttribute("aria-expanded", "false");
        more.addEventListener("click", function () {
          const open = pre.classList.toggle("is-clamped") === false;
          more.textContent = t(open ? "promptLess" : "promptMore");
          more.setAttribute("aria-expanded", String(open));
        });
        block.appendChild(more);
      }
      if (text.promptNote) block.appendChild(el("p", "how-note", text.promptNote));
      main.appendChild(block);
    }

    if (facts.length || text.human) {
      const dl = el("dl", "how-facts");
      for (const fact of facts) {
        const row = el("div", "how-fact");
        row.appendChild(el("dt", "", t(fact[0])));
        row.appendChild(el("dd", "", fact[1]));
        dl.appendChild(row);
      }
      if (text.human) {
        const row = el("div", "how-fact is-wide");
        row.appendChild(el("dt", "", t("factHuman")));
        row.appendChild(el("dd", "", text.human));
        dl.appendChild(row);
      }
      side.appendChild(dl);
    }

    if (tools.length) {
      const block = el("div", "how-block");
      block.appendChild(el("h4", "how-label", t("howTools")));
      const ul = el("ul", "how-tools");
      for (const name of tools) ul.appendChild(el("li", "", name));
      block.appendChild(ul);
      side.appendChild(block);
    }

    if (links.length) {
      const block = el("div", "how-block");
      block.appendChild(el("h4", "how-label", t("howLinks")));
      const ul = el("ul", "how-links");
      for (const link of links) {
        const li = el("li", "");
        const a = el("a", "how-link is-" + link.k);
        a.href = link.u;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        const badge = el("span", "how-link-icon");
        badge.appendChild(icon(LINK_ICON[link.k] || "link"));
        a.appendChild(badge);
        const text = el("span", "how-link-text");
        text.appendChild(el("span", "how-link-kind", t("link_" + link.k)));
        const labels = ((window.HOW_I18N || {})[langId] || {})._l || {};
        text.appendChild(el("span", "how-link-label", labels[link.l] || link.l || hostOf(link.u)));
        a.appendChild(text);
        a.appendChild(icon("external"));
        li.appendChild(a);
        ul.appendChild(li);
      }
      block.appendChild(ul);
      side.appendChild(block);
    }

    if (text.note) main.appendChild(el("p", "how-note", text.note));
    if (!main.childNodes.length) root.classList.add("is-side-only");
    else root.classList.remove("is-side-only");
    const body = el("div", "how-body");
    if (main.childNodes.length) body.appendChild(main);
    if (side.childNodes.length) body.appendChild(side);
    root.appendChild(body);
  }

  function applyLanguage() {
    loadHowLang(langId);
    const meta = i18n.langs.find(function (item) { return item.id === langId; }) || i18n.langs[0];
    document.documentElement.lang = meta.html;
    document.title = t("pageTitle");
    document.querySelector(".footer-meta").textContent = t("kicker");
    document.querySelector(".deck").textContent = t("deck");
    $("footer-text").textContent = t("footer");
    $("empty-text").textContent = t("empty");
    $("lang-label").textContent = t("language");
    resetEl.textContent = t("reset");
    $("play-chip-label").textContent = t("playableOnly");
    playChipEl.setAttribute("aria-label", t("playableRemove"));
    playChipEl.title = t("playableRemove");
    emptyResetEl.textContent = t("reset");
    toTop.setAttribute("aria-label", t("toTop"));
    toTop.title = t("toTop");
    qEl.placeholder = t("search");
    qEl.setAttribute("aria-label", t("searchLabel"));
    $("search-label").textContent = t("searchLabel");
    renderLangMenu();
    renderStats();
    renderHeroLine();
    labelTitleClip();
    renderFilters();
    renderStacks();
    renderSort();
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

  $("viewer-close").addEventListener("click", function () {
    dialog.close();
  });
  $("viewer-prev").addEventListener("click", function () { step(-1); });
  $("viewer-next").addEventListener("click", function () { step(1); });
  dialog.addEventListener("close", function () {
    window.setTimeout(syncTitleClip, 0);
    const card = openId ? findCard(openId) : null;
    openId = null;
    clearEmbed();
    viewerVideo.pause();
    viewerVideo.removeAttribute("src");
    viewerVideo.load();
    setHash(null);
    if (card) card.focus({ preventScroll: false });
  });
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("cancel", function () {
    viewerVideo.pause();
  });

  resetEl.addEventListener("click", resetFilters);
  playChipEl.addEventListener("click", function () { setPlayOnly(false); });
  emptyResetEl.addEventListener("click", resetFilters);

  qEl.addEventListener("input", function () {
    query = fold(qEl.value.trim());
    renderGrid();
    if (!query) return;
    const sentinel = $("toolbar-sentinel");
    const top = sentinel.getBoundingClientRect().top;
    if (top > window.innerHeight * 0.5) {
      const root = getComputedStyle(document.documentElement);
      const navBottom = (parseFloat(root.getPropertyValue("--nav-docked-h")) || 0);
      window.scrollTo({ top: window.scrollY + top - navBottom, behavior: reduceMotion ? "auto" : "smooth" });
    }
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "/" && document.activeElement !== qEl && !dialog.open) {
      event.preventDefault();
      qEl.focus();
    }
    if (event.key === "Escape" && document.activeElement === qEl && qEl.value) {
      event.preventDefault();
      qEl.value = "";
      query = "";
      renderGrid();
    }
    if (!dialog.open) return;
    if (event.key === "ArrowRight") step(1);
    if (event.key === "ArrowLeft") step(-1);
  });

  // The sentinel sits where the filter bar starts and never sticks, so its
  // position doesn't change when the nav docks: no flicker at the threshold.
  const nav = document.querySelector(".nav");
  const sentinel = $("toolbar-sentinel");
  let ticking = false;
  function onScroll() {
    toTop.classList.toggle("show", window.scrollY > 900);
    // Dock when the filter bar touches the bottom of the floating pill.
    // Read the floating size from the tokens, not the element: the docked bar is
    // shorter, and measuring it would move the threshold and make it flicker.
    const root = getComputedStyle(document.documentElement);
    const floatingBottom = (parseFloat(root.getPropertyValue("--nav-top")) || 0) + (parseFloat(root.getPropertyValue("--nav-h")) || 0);
    nav.classList.toggle("docked", sentinel.getBoundingClientRect().top <= floatingBottom);
    ticking = false;
  }
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(onScroll);
  }, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  onScroll();
  toTop.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    document.querySelector(".brand").focus({ preventScroll: true });
  });

  /* ---------- Language menu: the page language, and its posts first ---------- */
  // `lang` on each example is the language its post is written in. Simplified and
  // Traditional Chinese count as one language, with the exact script ranked first.
  const langMenu = $("lang-menu");
  const langButton = $("lang-button");
  const langPanel = $("lang-panel");
  const langList = $("lang-list");
  const langFirstEl = $("lang-first");
  const isChinese = function (id) { return id === "zh-Hans" || id === "zh-Hant"; };
  function sameLanguage(postLang, id) {
    return postLang === id || (isChinese(postLang) && isChinese(id));
  }
  function langRank(item) {
    if (item.lang === langId) return 0;
    return sameLanguage(item.lang, langId) ? 1 : 2;
  }
  function langCount(id) {
    return examples.filter(function (item) { return sameLanguage(item.lang, id); }).length;
  }
  function langItems() {
    return Array.prototype.slice.call(langPanel.querySelectorAll("[role^='menuitem']:not([aria-disabled='true'])"));
  }

  function renderLangMenu() {
    const meta = i18n.langs.find(function (item) { return item.id === langId; }) || i18n.langs[0];
    $("lang-current").textContent = meta.label;
    langButton.setAttribute("aria-label", t("language") + ": " + meta.label);
    langList.replaceChildren();
    for (const entry of i18n.langs) {
      const item = el("button", "lang-option");
      item.type = "button";
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", entry.id === langId ? "true" : "false");
      item.lang = entry.html;
      item.dataset.id = entry.id;
      item.append(el("span", "lang-name", entry.label));
      const n = langCount(entry.id);
      if (n) {
        const count = el("span", "n", String(n));
        count.title = fill(t("langFirstHint"), { n: n });
        item.appendChild(count);
      }
      item.appendChild(icon("check"));
      item.addEventListener("click", function () {
        closeLangMenu(true);
        if (entry.id === langId) return;
        langId = entry.id;
        localStorage.setItem("astra-lang", langId);
        applyLanguage();
      });
      langList.appendChild(item);
    }
    const count = langCount(langId);
    langMenu.classList.toggle("is-first", langFirst && count > 0);
    $("lang-first-label").textContent = t("langFirst");
    $("lang-first-hint").textContent = count ? fill(t("langFirstHint"), { n: count }) : t("langFirstNone");
    langFirstEl.setAttribute("aria-checked", langFirst && count ? "true" : "false");
    langFirstEl.setAttribute("aria-disabled", count ? "false" : "true");
  }

  function openLangMenu(focusLast) {
    langMenu.classList.add("open");
    langButton.setAttribute("aria-expanded", "true");
    langPanel.inert = false;
    const items = langItems();
    const current = langList.querySelector("[aria-checked='true']");
    (focusLast ? items[items.length - 1] : current || items[0]).focus();
  }
  function closeLangMenu(refocus) {
    if (!langMenu.classList.contains("open")) return;
    langMenu.classList.remove("open");
    langButton.setAttribute("aria-expanded", "false");
    langPanel.inert = true;
    if (refocus) langButton.focus();
  }

  langButton.addEventListener("click", function () {
    if (langMenu.classList.contains("open")) closeLangMenu(false);
    else openLangMenu(false);
  });
  langButton.addEventListener("keydown", function (event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      openLangMenu(event.key === "ArrowUp");
    }
  });
  langPanel.addEventListener("keydown", function (event) {
    const items = langItems();
    const at = items.indexOf(document.activeElement);
    let next = -1;
    if (event.key === "ArrowDown") next = (at + 1) % items.length;
    else if (event.key === "ArrowUp") next = (at - 1 + items.length) % items.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeLangMenu(true);
      return;
    } else if (event.key === "Tab") {
      closeLangMenu(false);
      return;
    }
    if (next < 0) return;
    event.preventDefault();
    items[next].focus();
  });
  langMenu.addEventListener("focusout", function (event) {
    if (event.relatedTarget && !langMenu.contains(event.relatedTarget)) closeLangMenu(false);
  });
  document.addEventListener("pointerdown", function (event) {
    if (!langMenu.contains(event.target)) closeLangMenu(false);
  });
  langFirstEl.addEventListener("click", function () {
    if (langFirstEl.getAttribute("aria-disabled") === "true") return;
    langFirst = !langFirst;
    localStorage.setItem("astra-lang-first", langFirst ? "1" : "0");
    renderLangMenu();
    renderGrid();
  });

  setupTitleClip();
  applyLanguage();

  function openFromHash() {
    if (location.hash.length < 2) return;
    const id = decodeURIComponent(location.hash.slice(1));
    if (id !== openId && examples.some((item) => item.id === id)) openItem(id);
  }
  window.addEventListener("hashchange", openFromHash);
  openFromHash();
})();
