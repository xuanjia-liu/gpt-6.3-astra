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

  // X status ids are snowflakes, so a larger id means a later post.
  function postTime(item) {
    const match = /\/status\/(\d+)/.exec(item.post || "");
    return match ? BigInt(match[1]) : 0n;
  }

  let filter = "All";
  let stack = "All";
  let query = "";
  let sort = "featured";
  let playOnly = false;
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

  function renderChips(container, chips, current, onPick) {
    container.replaceChildren();
    for (const chip of chips) {
      const button = el("button");
      button.type = "button";
      button.append(chip.label);
      if (chip.n != null) button.appendChild(el("span", "n", String(chip.n)));
      button.setAttribute("aria-pressed", chip.id === current ? "true" : "false");
      button.addEventListener("click", function () { onPick(chip.id); });
      container.appendChild(button);
    }
    pinChip(container);
  }

  function renderFilters() {
    const chips = [{ id: "All", label: t("all"), n: examples.length }];
    for (const name of categories) {
      const n = examples.filter((item) => item.category === name).length;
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
    const chips = [{ id: "All", label: t("stackAll") }];
    for (const name of names) chips.push({ id: name, label: name, n: counts[name] });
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
    const current = sorts.find(function (entry) { return entry.id === sort; });
    $("view-summary-text").textContent = t(current.key);
    viewSummary.setAttribute("aria-label", t("sortLabel") + ": " + $("view-summary-text").textContent);
  }

  playToggle.addEventListener("click", function () {
    playOnly = !playOnly;
    renderSort();
    renderGrid();
  });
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
    if (item.duration) frame.appendChild(el("span", "time", item.duration));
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
        const ta = postTime(a);
        const tb = postTime(b);
        return ta === tb ? 0 : (tb > ta ? 1 : -1);
      });
    }
    countEl.textContent = visible.length === examples.length
      ? fill(t("clips"), { n: examples.length })
      : fill(t("of"), { n: visible.length, total: examples.length });
    emptyEl.hidden = visible.length !== 0;
    resetEl.hidden = !filtered() || visible.length === 0;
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
    $("viewer-post").firstElementChild.textContent = t("post");
    $("viewer-live").firstElementChild.textContent = item.liveKind === "source" ? t("source") : t("demo");
    $("viewer-prev").setAttribute("aria-label", t("prev"));
    $("viewer-next").setAttribute("aria-label", t("next"));
    $("viewer-close").setAttribute("aria-label", t("close"));
    $("viewer-prev").title = t("prev");
    $("viewer-next").title = t("next");
    $("viewer-count").textContent = (openIndex + 1) + " / " + visible.length;
  }

  function applyLanguage() {
    const meta = i18n.langs.find(function (item) { return item.id === langId; }) || i18n.langs[0];
    document.documentElement.lang = meta.html;
    document.title = t("pageTitle");
    document.querySelector(".kicker").textContent = t("kicker");
    document.querySelector(".footer-meta").textContent = t("kicker");
    document.querySelector(".deck").textContent = t("deck");
    $("footer-text").textContent = t("footer");
    $("empty-text").textContent = t("empty");
    $("lang-label").textContent = t("language");
    resetEl.textContent = t("reset");
    emptyResetEl.textContent = t("reset");
    toTop.setAttribute("aria-label", t("toTop"));
    toTop.title = t("toTop");
    qEl.placeholder = t("search");
    qEl.setAttribute("aria-label", t("searchLabel"));
    $("search-label").textContent = t("searchLabel");
    $("lang").setAttribute("aria-label", t("language"));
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

  const langSelect = $("lang");
  for (const entry of i18n.langs) {
    const option = el("option", "", entry.label);
    option.value = entry.id;
    langSelect.appendChild(option);
  }
  langSelect.value = langId;
  langSelect.addEventListener("change", function () {
    langId = langSelect.value;
    localStorage.setItem("astra-lang", langId);
    applyLanguage();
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
