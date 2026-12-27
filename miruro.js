// Miruro for TizenBrew. No media URLs, server or account access.
(function () {
  "use strict";
  const origin = "https://www.miruro.cx",
    embed = "https://strm.cx";
  const one = (s, el = document) => el.querySelector(s),
    all = (s, el = document) => Array.from(el.querySelectorAll(s));
  const keys = {
    13: "Enter",
    27: "Back",
    8: "Back",
    10009: "Back",
    461: "Back",
    37: "Left",
    38: "Up",
    39: "Right",
    40: "Down",
    32: "Toggle",
    415: "Play",
    19: "Pause",
    10252: "Toggle",
    413: "Stop",
    417: "Forward",
    412: "Rewind",
    10233: "Next",
    10232: "Prev",
    403: "Red",
    404: "Green",
    405: "Yellow",
    406: "Blue",
  };
  const key = (e) => keys[e.keyCode] || (e.key || "").replace("Arrow", "");
  if (window !== top) {
    if (location.origin !== embed) return;
    let parentOrigin;
    function send(data) {
      if (parentOrigin) parent.postMessage({ miruroTV: data }, parentOrigin);
    }
    addEventListener("message", (e) => {
      if (
        e.source !== parent ||
        e.origin !== origin ||
        !e.data ||
        !e.data.tvCommand
      )
        return;
      parentOrigin = e.origin;
      const v = one("video"),
        c = e.data.tvCommand;
      if (!v) return;
      if (c === "Toggle" || c === "Play" || c === "Pause") {
        if (c === "Play" || (c === "Toggle" && v.paused))
          v.play().catch(() => send({ error: true }));
        else v.pause();
      }
      if (c === "seek" && isFinite(e.data.time))
        v.currentTime = Math.max(
          0,
          Math.min(v.duration || Infinity, e.data.time),
        );
      if (c === "cc") {
        const tracks = Array.from(v.textTracks).filter((t) =>
          /captions|subtitles/.test(t.kind),
        );
        let i = tracks.findIndex((t) => t.mode === "showing") + 1;
        tracks.forEach((t, j) => (t.mode = j === i ? "showing" : "disabled"));
        send({
          text: tracks.length
            ? tracks[i]
              ? tracks[i].label || tracks[i].language
              : "Subtitles off"
            : "No selectable subtitle tracks",
        });
      }
    });
    setInterval(() => {
      const v = one("video");
      if (v && parentOrigin)
        send({
          time: v.currentTime,
          total: v.duration,
          paused: v.paused,
          ended: v.ended,
          ready: v.readyState,
        });
    }, 450);
    addEventListener(
      "keydown",
      (e) => {
        if (parentOrigin && keys[e.keyCode]) {
          e.preventDefault();
          e.stopImmediatePropagation();
          send({ key: key(e) });
        }
      },
      true,
    );
    return;
  }
  if (location.origin !== origin || window.__miruroTV) return;
  window.__miruroTV = true;
  function get(k, d, store = localStorage) {
    try {
      return JSON.parse(store.getItem("mtv1." + k)) || d;
    } catch (_) {
      return d;
    }
  }
  function put(k, v, store = localStorage) {
    try {
      store.setItem("mtv1." + k, JSON.stringify(v));
    } catch (_) {}
  }
  let saved = get("saved", []),
    recent = get("recent", []),
    prefs = get("prefs", { audio: "sub", next: false }),
    stack = get("stack", [], sessionStorage);
  let path = location.pathname,
    watch = path.startsWith("/watch/"),
    info = path.startsWith("/info/"),
    search = path === "/search";
  let params = new URLSearchParams(location.search);
  let mode = watch ? "player" : info ? "detail" : search ? "results" : "home",
    rows = [],
    y = 0,
    x = 0,
    root,
    host,
    main,
    toastTimer,
    started = false,
    typed = "",
    previous,
    activeItem,
    focusRestore,
    loading = true;
  const esc = (s) =>
    String(s == null ? "" : s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const txt = (e) => (e ? e.textContent.trim() : "");
  const img = (e) => (e && (e.currentSrc || e.src)) || "";
  const id = (url) => url.split("?")[0].replace("/info/", "/watch/");
  const btn = (label, run, cls = "") => ({ label, run, cls });
  const genres = [
    "Action",
    "Adventure",
    "Comedy",
    "Drama",
    "Fantasy",
    "Horror",
    "Mystery",
    "Romance",
    "Sci-Fi",
    "Sports",
    "Supernatural",
    "Slice of Life",
    "Mecha",
    "Music",
    "Psychological",
  ];
  const savedItem = (a) => saved.some((t) => t.url === a.url);
  function notice(s) {
    let el = one("#toast", root);
    el.textContent = s;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2200);
  }
  function toggle(a) {
    if (savedItem(a)) saved = saved.filter((t) => t.url !== a.url);
    else saved = [a].concat(saved).slice(0, 300);
    put("saved", saved);
    notice(savedItem(a) ? "Added to My List" : "Removed from My List");
  }
  // The overlay can show suggestions while the underlying site is at /search.
  // Store the user's screen separately so Back always returns to the right row.
  let pageUrl = path + location.search;
  const pages = new Map(),
    searches = new Map();
  let routeTicket = 0,
    lookupTicket = 0,
    lookupTimer,
    waitTimer;
  function remember(map, key, value, limit = 18) {
    map.delete(key);
    map.set(key, value);
    if (map.size > limit) map.delete(map.keys().next().value);
    return value;
  }
  function state() {
    return {
      url: pageUrl,
      mode,
      x,
      y,
      typed,
      parent: previous,
      columns: columns.slice(),
      selected: rows[y] && rows[y][x] && rows[y][x].a && rows[y][x].a.url,
    };
  }
  function stopLookup() {
    clearTimeout(lookupTimer);
    lookupTicket++;
  }
  function switchSite(url) {
    if (location.pathname + location.search === url) return;
    const state = history.state;
    history.replaceState(state, "", url);
    dispatchEvent(new PopStateEvent("popstate", { state }));
  }
  function go(url, target, item) {
    if (!/^\/(watch\/|info\/|search\?|$)/.test(url)) return;
    stopLookup();
    put("stack", stack.slice(-25), sessionStorage);
    if (watch || url.startsWith("/watch/")) {
      put("restore", target || null, sessionStorage);
      put("item", item || null, sessionStorage);
      loading = true;
      if (!watch) main.classList.add("busy");
      location.replace(url);
      return;
    }
    loadScreen(url, target, item);
  }
  function openPage(url, item) {
    stack.push(state());
    go(url, null, item);
  }
  function back() {
    if (mode === "player" && panel) return closePanel();
    if (mode === "player" && !loading) record();
    if (previous) {
      const p = previous;
      previous = null;
      if (p.url === pageUrl && !loading && mode !== "keyboard")
        return restore(p);
      return go(p.url, p);
    }
    if (stack.length) {
      const p = stack.pop();
      return go(p.url, p);
    }
    if (mode !== "home" || loading) return home();
    if (y !== 0) return focus(0, 0);
    menu("Exit Miruro?", [
      [
        btn("Keep watching", back),
        btn("Exit", () => {
          try {
            window.tizen.application.getCurrentApplication().exit();
          } catch (_) {
            history.back();
          }
        }),
      ],
    ]);
  }
  function home() {
    stack = [];
    previous = null;
    go("/");
  }
  function loadScreen(url, target, item, initial = false) {
    const ticket = ++routeTicket,
      start = Date.now();
    clearTimeout(waitTimer);
    stopLookup();
    previous = null;
    pageUrl = url;
    const address = new URL(url, origin);
    path = address.pathname;
    params = address.searchParams;
    info = path.startsWith("/info/");
    search = path === "/search";
    mode = watch ? "player" : info ? "detail" : search ? "results" : "home";
    loading = true;
    if (!initial) {
      try {
        switchSite(url);
      } catch (_) {
        put("restore", target || null, sessionStorage);
        location.replace(url);
        return;
      }
    }
    const cache = search ? searches : pages;
    const done = () => {
      loading = false;
      main.classList.remove("busy");
      if (watch) {
        main.className = "player";
        player();
        return;
      }
      if (target) restore(target);
      else if (info) renderDetail();
      else if (search) results();
      else renderHome();
    };
    if (!watch && cache.has(url) && (!search || cache.get(url).length))
      return done();
    function check() {
      if (ticket !== routeTicket) return;
      const elapsed = Date.now() - start;
      if (elapsed > 180 && !initial) main.classList.add("busy");
      if (watch) {
        if (one("#player-container strmcx-embed")) return done();
      } else if (search) {
        const data = readResults(params, elapsed);
        if (data) {
          const q = params.get("query");
          const list = q ? rank(q, data) : data;
          remember(searches, url, list);
          done();
          // Some site layouts briefly clear the grid before the next batch arrives.
          // Accept late responses even after the initial empty state.
          if (!data.length) {
            const watchGrid = () => {
              if (
                routeTicket !== ticket ||
                mode !== "results" ||
                Date.now() - start > 45000
              )
                return;
              const late = readResults(params, Date.now() - start);
              if (late && late.length) {
                remember(searches, url, q ? rank(q, late) : late);
                results();
              } else waitTimer = setTimeout(watchGrid, 800);
            };
            waitTimer = setTimeout(watchGrid, 800);
          }
          return;
        }
      } else if (info) {
        const h = one("h1"),
          link = one('a[href^="/watch/"]');
        if (
          h &&
          one('[class*="_titleText_"]', h) &&
          link &&
          id(link.pathname) === id(path)
        ) {
          const list = catalog();
          if (list.length || elapsed > 1300) {
            remember(pages, url, detailData(h, list));
            return done();
          }
        }
      } else if (
        one(".swiper-slide-active") ||
        (!one("h1 [class*='_titleText_']") && !one("h1") && elapsed > 4500) ||
        /Miruro/i.test(txt(one("h1")))
      ) {
        const list = catalog();
        if (
          list.length &&
          ((list.some((a) => a.latest) && one(".swiper-slide-active")) ||
            elapsed > 3800)
        ) {
          pages.set("/", homeData(list));
          return done();
        }
      }
      if (elapsed > 24000) {
        main.classList.remove("busy");
        loading = false;
        const old = mode;
        menu(
          "Still waiting for Miruro",
          [
            [
              btn("Retry", () => {
                put("restore", target || null, sessionStorage);
                location.replace(url);
              }),
              btn("Back", () => {
                previous = null;
                mode = old;
                back();
              }),
              btn("Show site", () => {
                host.remove();
                root = null;
              }),
            ],
          ],
          "The page hasn’t finished loading. Check the TV connection or try again.",
        );
        previous = null;
        return;
      }
      waitTimer = setTimeout(check, elapsed < 2000 ? 95 : 350);
    }
    if (initial) check();
    else waitTimer = setTimeout(check, 50);
  }
  function details(a) {
    openPage(a.url.replace("/watch/", "/info/"), a);
  }
  function play(a, n, audio) {
    openPage(
      a.url +
        "?ep=" +
        encodeURIComponent(n || 1) +
        "&audio=" +
        (audio || prefs.audio),
      a,
    );
  }
  function card(a, continueWatching = false) {
    return {
      a,
      label: a.title,
      run: () => (continueWatching ? play(a, a.ep, a.audio) : details(a)),
      resume: continueWatching,
    };
  }
  function grid(items, n = 6) {
    let out = [];
    for (let i = 0; i < items.length; i += n) out.push(items.slice(i, i + n));
    return out;
  }
  function nav() {
    return [
      btn("Home", home),
      btn("Search", keyboard),
      btn("Browse", browse),
      btn("My List", library),
      btn("Settings", settings),
    ];
  }
  function logo() {
    let im = one('img[alt="MIRUROtv"]'),
      url = im && getComputedStyle(im).content.match(/url\(["']?([^"')]+)/);
    return url && url[1].startsWith(origin + "/assets/")
      ? '<img class="logo" src="' + esc(url[1]) + '">'
      : "<strong>MIRURO</strong>";
  }
  function tile(it, r, c) {
    const a = it.a,
      attr = ' data-r="' + r + '" data-c="' + c + '"';
    if (!a)
      return (
        "<button" +
        attr +
        ' class="' +
        (it.cls || "") +
        '">' +
        esc(it.label) +
        "</button>"
      );
    let prog =
      it.resume && a.total
        ? '<i style="width:' +
          Math.min(100, (100 * a.time) / a.total) +
          '%"></i>'
        : "";
    return (
      "<button" +
      attr +
      ' class="tile"><div class="art">' +
      (a.cover ? '<img src="' + esc(a.cover) + '">' : "") +
      (it.resume || a.latest
        ? "<small>EP " + esc(it.resume ? a.ep : a.latest) + "</small>"
        : "") +
      prog +
      "</div><b>" +
      esc(it.label) +
      "</b>" +
      (mode === "keyboard" && a.meta
        ? "<span>" + esc(a.meta.split("•").slice(0, 2).join(" · ")) + "</span>"
        : "") +
      "</button>"
    );
  }
  function row(items, heading = "", cls = "") {
    if (!items.length) return "";
    const r = rows.push(items) - 1;
    return (
      '<section class="' +
      cls +
      '">' +
      (heading ? "<h2>" + esc(heading) + "</h2>" : "") +
      '<div class="track">' +
      items.map((it, c) => tile(it, r, c)).join("") +
      "</div></section>"
    );
  }
  function header() {
    return (
      "<header>" +
      logo() +
      row(nav(), "", "nav") +
      '<aside id="selectedTitle"></aside><time>' +
      new Date().toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      }) +
      "</time></header>"
    );
  }
  // Keep horizontal and vertical movement independent of the background art.
  let previewTimer;
  function homePreview(item, section) {
    const shelves = one(".shelves", root),
      preview = one("#preview", root);
    if (!shelves || !preview) return;
    const offset = section.parentNode === shelves ? section.offsetTop : 0;
    if (shelves._shift !== offset) {
      shelves._shift = offset;
      shelves.style.transform = "translate3d(0," + -offset + "px,0)";
    }
    clearTimeout(previewTimer);
    if (!item.a) {
      preview.classList.remove("visible");
      return;
    }
    const a = item.a,
      src = a.banner || a.cover;
    const heading = txt(one("h2", section));
    const parts = [heading.toUpperCase()];
    if (a.latest && !item.resume) parts.push("EP " + a.latest);
    if (a.meta) parts.push(a.meta);
    const subtitle = item.resume
      ? "Episode " + a.ep + "   ·   " + fmt(a.time) + " / " + fmt(a.total)
      : "";
    const title =
      '<div class="summary"><label>' +
      esc(parts.join("   •   ")) +
      "</label><h1>" +
      esc(a.title) +
      "</h1>" +
      (subtitle ? "<p>" + esc(subtitle) + "</p>" : "") +
      '<div class="hints"><kbd>OK</kbd> ' +
      (item.resume ? "Resume" : "Details") +
      "<em></em> " +
      (savedItem(a) ? "In My List" : "Save to My List") +
      "</div></div>";
    previewTimer = setTimeout(
      () => {
        if (mode !== "home" || loading) return;
        preview.innerHTML =
          '<div class="scene">' +
          (src ? '<img decoding="async" src="' + esc(src) + '">' : "") +
          title +
          "</div>";
        preview.classList.add("visible");
      },
      reduceMotion ? 0 : 110,
    );
  }
  let nextTicket = 0;
  function moreResults() {
    const list = searches.get(pageUrl);
    if (!list) return;
    const ticket = ++nextTicket,
      start = Date.now(),
      base = pageUrl;
    const key = list.length,
      current = new Set(list.map((a) => a.url));
    let lastTrigger = 0;
    const button = one(".more", root);
    if (!button || button.disabled) return;
    button.disabled = true;
    button.textContent = "Loading…";
    function next() {
      if (
        ticket !== nextTicket ||
        base !== pageUrl ||
        mode !== "results" ||
        !button.isConnected
      )
        return;
      const elapsed = Date.now() - start;
      const sentinel = one("#load-more");
      const data = readResults(params, elapsed);
      if (data && data.length) {
        const matches = data.filter((t) => !current.has(t.url));
        if (matches.length) {
          list.push(...matches);
          if (button === lastButton) {
            results();
            focus(1 + Math.floor(key / 6), key % 6);
          } else {
            const r = y,
              c = x;
            results();
            focus(r, c);
          }
          return;
        }
      }
      if (sentinel && Date.now() - lastTrigger > 950) {
        sentinel.scrollIntoView({ block: "end", behavior: "instant" });
        lastTrigger = Date.now();
      }
      if (
        elapsed > 11000 ||
        (!sentinel && elapsed > 1800 && data && data.length)
      ) {
        button.textContent = sentinel ? "Try loading more" : "End of results";
        button.disabled = !sentinel;
        return;
      }
      setTimeout(next, 250);
    }
    next();
  }

  let columns = [],
    lastButton;
  function focus(r, c) {
    if (!rows.length) return;
    y = Math.min(Math.max(r, 0), rows.length - 1);
    x = Math.min(Math.max(c, 0), rows[y].length - 1);
    const b = one('[data-r="' + y + '"][data-c="' + x + '"]', root);
    if (!b || b === lastButton) return;
    const item = rows[y][x],
      t = b.parentNode,
      sec = t.parentNode;
    columns[y] = x;
    if (lastButton) lastButton.classList.remove("focus");
    lastButton = b;
    b.classList.add("focus");
    if (mode === "keyboard") {
      if (y < keyRows) {
        keyRow = y;
        keyCol = x;
      }
      const selected = one("#matchName", root);
      if (selected) selected.textContent = item.a ? item.a.title : "";
      return;
    }
    const episodeLabel = one("#episodeLabel", root);
    if (episodeLabel)
      episodeLabel.textContent = item.episodeTitle || "Episodes";
    const selection = one("#selectedTitle", root);
    if (selection) {
      const hasTitle = !!item.a && (mode !== "home" || !one("#preview", root));
      selection.textContent = hasTitle ? item.a.title : "";
      selection.classList.toggle("visible", hasTitle);
      selection.parentNode.classList.toggle("showTitle", hasTitle);
    }
    // Keep the next card visible at the right edge of a long row.
    const width = t.clientWidth,
      left = b.offsetLeft,
      right = left + b.offsetWidth;
    let shift = t._shift || 0;
    if (item.a || right > shift + width || left < shift || x === 0) {
      const max = Math.max(
        0,
        t.lastElementChild.offsetLeft + t.lastElementChild.offsetWidth - width,
      );
      shift = Math.max(0, Math.min(max, left - width * 0.32));
      t._shift = shift;
      t.style.transform = "translate3d(" + -shift + "px,0,0)";
    }
    if (mode === "home" && one("#preview", root)) {
      homePreview(item, sec);
      return;
    }
    const sc = one(".scroll", root);
    if (!sc) return;
    if (!sc.contains(b) || sec.parentNode.classList.contains("copy")) {
      sc._target = 0;
      sc.dataset.ready = "true";
      if (sc.scrollTo && !reduceMotion)
        sc.scrollTo({ top: 0, behavior: "smooth" });
      else sc.scrollTop = 0;
      return;
    }
    const margin = innerWidth * 0.016;
    let dest = sc._target || 0;
    const top = sec.offsetTop,
      bottom = top + sec.offsetHeight;
    if (top < dest + margin) dest = Math.max(0, top - margin);
    else if (bottom > dest + sc.clientHeight - margin)
      dest = Math.min(top - margin, bottom + margin - sc.clientHeight);
    if (sec === sc.firstElementChild || (y === 1 && mode !== "player"))
      dest = 0;
    dest = Math.max(0, dest);
    if (sc._target !== dest) {
      sc._target = dest;
      if (sc.scrollTo && sc.dataset.ready && mode !== "player" && !reduceMotion)
        sc.scrollTo({ top: dest, behavior: "smooth" });
      else sc.scrollTop = dest;
    }
    sc.dataset.ready = "true";
  }
  const reduceMotion =
    window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function show(html, r = 0, c = 0) {
    columns = [];
    lastButton = null;
    clearTimeout(previewTimer);
    main.dataset.screen = mode;
    main.innerHTML = html;
    focus(r, c);
  }
  function menu(title, lines, subtitle = "", kind = "menu") {
    if (!previous) previous = state();
    mode = kind;
    rows = [];
    show(
      '<div class="sheet"><h1>' +
        esc(title) +
        "</h1><p>" +
        esc(subtitle) +
        "</p>" +
        lines.map((l) => row(l)).join("") +
        "</div>",
    );
  }
  function restore(p) {
    typed = p.typed || "";
    previous = null;
    if (p.mode === "library") library();
    else if (p.mode === "keyboard" || p.mode === "browse") {
      previous = p.parent || {
        mode: info ? "detail" : search ? "results" : "home",
        url: pageUrl,
        x: 1,
        y: 0,
      };
      if (p.mode === "keyboard") keyboard(p);
      else browse();
    } else if (info) renderDetail();
    else if (search) results();
    else renderHome();
    columns = (p.columns || []).slice();
    if (p.mode === "keyboard" && p.y >= keyRows) return;
    let r = p.y,
      c = p.x;
    if (p.selected) {
      const line = rows.findIndex((l) =>
        l.some((it) => it.a && it.a.url === p.selected),
      );
      if (line >= 0) {
        r = line;
        c = rows[r].findIndex((it) => it.a && it.a.url === p.selected);
      }
    }
    focus(r, c);
  }
  const norm = (s) =>
    String(s || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  const queryUrl = (q) =>
    "/search?query=" + encodeURIComponent(norm(q)) + "&sort=-popularity";
  function readResults(query, elapsed) {
    const h = one("h1"),
      q = norm(query.get("query"));
    if (
      !h ||
      (!/^search/i.test(txt(h)) &&
        !one("[data-layout][data-size]", h.parentNode))
    )
      return;
    if (q) {
      const heading = norm(txt(h));
      const quoted = heading.match(/["“](.*)["”]$/);
      if (quoted ? quoted[1] !== q : !heading.includes(q)) return;
    }
    const area = h.parentNode,
      grid =
        one("[data-layout][data-size]", area) || one('[class*="_grid_"]', area);
    const matches = catalog(grid || area);
    if (matches.length) return matches;
    // Miruro shows placeholders during requests and leaves an empty grid on no matches.
    if (grid && !grid.childElementCount && elapsed > 850) return [];
  }
  function localList() {
    const home = pages.get("/");
    return recent.concat(saved, home ? home.list : []);
  }
  function rank(query, live) {
    const q = norm(query),
      matches = new Map();
    const score = (title) => {
      const name = norm(title);
      if (name === q) return 0;
      if (name.startsWith(q)) return 1;
      if (name.includes(" " + q)) return 2;
      if (name.includes(q)) return 3;
      return 4;
    };
    for (const a of live.concat(localList())) {
      if (
        matches.has(a.url) ||
        (!live.includes(a) && q && !norm(a.title).includes(q))
      )
        continue;
      matches.set(a.url, a);
    }
    return Array.from(matches.values()).sort((a, b) => {
      const l = score(a.title),
        r = score(b.title);
      return l - r || (l === 2 ? a.title.length - b.title.length : 0);
    });
  }
  let keyRows = 0,
    keyRow = 0,
    keyCol = 0,
    restoreMatch = null,
    physical = false;
  function keyboard(target) {
    stopLookup();
    if (mode !== "keyboard" && !previous) previous = state();
    if (!target && mode === "results" && params.has("query"))
      typed = params.get("query");
    mode = "keyboard";
    physical = false;
    keyRow = 0;
    keyCol = 0;
    restoreMatch = target && target.selected;
    rows = [];
    const keyLines = grid(
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
        .split("")
        .map((l) => btn(l, () => type(l))),
      6,
    );
    keyLines.push([
      btn("Space", () => type(" ")),
      btn("Delete", () => type("del")),
      btn("Clear", () => type("clear")),
    ]);
    keyLines.push([btn("View all results   →", submit, "primary")]);
    keyRows = keyLines.length;
    const html =
      '<div class="finder"><div class="findHead">' +
      logo() +
      '<h1>Search</h1><span>Back to return</span></div><div class="pad"><div id="query"></div>' +
      keyLines
        .map((line, i) =>
          row(line, "", i === 6 ? "edits" : i === 7 ? "allResults" : "letters"),
        )
        .join("") +
      '</div><div class="picks"><div class="matchHeading"><h2 id="matchTitle"></h2><span id="matchState"></span></div><div id="matches"></div><div id="matchName"></div></div></div>';
    show(html);
    updateSearch();
  }
  function type(k) {
    typed =
      k === "clear"
        ? ""
        : k === "del"
          ? typed.slice(0, -1)
          : (typed + k).slice(0, 64);
    restoreMatch = null;
    if (y >= keyRows) focus(keyRow, keyCol);
    updateSearch();
  }
  function paintMatches(items, label, status) {
    if (mode !== "keyboard") return;
    const selected =
      restoreMatch ||
      (y >= keyRows && rows[y] && rows[y][x] && rows[y][x].a.url);
    const lastRow = y,
      lastCol = x;
    one("#matchTitle", root).textContent = label;
    one("#matchState", root).textContent = status;
    rows.length = keyRows;
    one("#matches", root).innerHTML = items.length
      ? grid(
          items.slice(0, 8).map((a) => card(a)),
          4,
        )
          .map((l) => row(l))
          .join("")
      : status === "Searching…"
        ? '<div class="ghosts">' + Array(9).join("<i></i>") + "</div>"
        : '<div class="empty">' +
          esc(
            status
              ? status === "Type one more letter"
                ? "Keep typing to search Miruro."
                : "Select View all results to retry."
              : "Try fewer words or check the spelling.",
          ) +
          "</div>";
    if (selected && items.length) {
      const i = items.slice(0, 8).findIndex((a) => a.url === selected);
      if (i !== -1) {
        restoreMatch = null;
        focus(keyRows + Math.floor(i / 4), i % 4);
      } else if (lastRow >= keyRows) focus(lastRow, lastCol);
    } else if (y >= keyRows) focus(keyRow, keyCol);
  }
  function updateSearch() {
    stopLookup();
    const ticket = lookupTicket,
      q = norm(typed),
      url = queryUrl(q);
    const field = one("#query", root);
    field.textContent = typed || "Search for a title";
    field.classList.toggle("filled", !!typed);
    field.scrollLeft = field.scrollWidth;
    if (!q) {
      const ideas = rank("", []);
      return paintMatches(
        ideas.length ? ideas : catalog(),
        "Explore Miruro",
        "",
      );
    }
    const cached = searches.get(url);
    if (cached && cached.length) return paintMatches(cached, "Top matches", "");
    const local = rank(q, []);
    paintMatches(
      local,
      q.length === 1 ? "Suggestions" : "Top matches",
      q.length === 1 ? "Type one more letter" : "Searching…",
    );
    if (q.length < 2) return;
    lookupTimer = setTimeout(() => {
      if (ticket !== lookupTicket || mode !== "keyboard") return;
      try {
        switchSite(url);
      } catch (_) {
        paintMatches(local, "Suggestions", "Search unavailable");
        return;
      }
      const started = Date.now(),
        query = new URL(url, origin).searchParams;
      function poll() {
        if (ticket !== lookupTicket || mode !== "keyboard" || norm(typed) !== q)
          return;
        const elapsed = Date.now() - started,
          data = readResults(query, elapsed);
        if (data) {
          const list = rank(q, data);
          if (list.length) remember(searches, url, list);
          paintMatches(list, list.length ? "Top matches" : "No matches", "");
          if (list.length) return;
        } else if (elapsed > 9000) {
          one("#matchState", root).textContent = "Still searching…";
        }
        if (elapsed < 30000)
          lookupTimer = setTimeout(
            poll,
            data ? 1500 : elapsed < 2000 ? 140 : 550,
          );
        else if (!data)
          paintMatches(local, "Suggestions", "Connection is slow");
      }
      lookupTimer = setTimeout(poll, 100);
    }, 330);
  }
  function submit() {
    if (!norm(typed)) return notice("Enter a title first");
    openPage(queryUrl(typed));
  }
  function keyboardMove(k) {
    if (y < keyRows) {
      if (k === "Right" && x === rows[y].length - 1 && rows[keyRows]) {
        focus(keyRows + (y >= 3 && rows[keyRows + 1] ? 1 : 0), 0);
        return;
      }
      if (k === "Down" && y === keyRows - 1 && rows[keyRows]) {
        focus(keyRows, 0);
        return;
      }
      if (k === "Up" || k === "Down") {
        const line = Math.max(
          0,
          Math.min(keyRows - 1, y + (k === "Down" ? 1 : -1)),
        );
        focus(
          line,
          Math.floor(((x + 0.5) * rows[line].length) / rows[y].length),
        );
        return;
      }
    } else {
      if (k === "Left" && x === 0) {
        focus(keyRow, keyCol);
        return;
      }
      if (k === "Up" && y === keyRows) return;
      if (k === "Down" && y === rows.length - 1) {
        focus(keyRows - 1, 0);
        return;
      }
    }
    if (k === "Left" || k === "Right") focus(y, x + (k === "Right" ? 1 : -1));
    else focus(y + (k === "Down" ? 1 : -1), x);
  }
  function find(q) {
    openPage("/search?" + (q ? q + "&" : "") + "sort=-popularity");
  }
  function browse() {
    menu(
      "Browse",
      [
        [
          btn("Most popular", () => find("")),
          btn("Highest rated", () => openPage("/search?sort=-score")),
          btn("Movies", () => find("format=MOVIE")),
        ],
      ].concat(
        grid(
          genres.map((g) =>
            btn(g, () => find("genre=" + encodeURIComponent(g))),
          ),
          5,
        ),
      ),
      "Explore by genre",
      "browse",
    );
  }
  function settings() {
    menu(
      "Settings",
      [
        [
          btn("Preferred audio   ·   " + prefs.audio.toUpperCase(), () => {
            prefs.audio = prefs.audio === "sub" ? "dub" : "sub";
            put("prefs", prefs);
            settings();
          }),
          btn("Auto next   ·   " + (prefs.next ? "On" : "Off"), () => {
            prefs.next = !prefs.next;
            put("prefs", prefs);
            settings();
            focus(0, 1);
          }),
        ],
        [
          btn("Clear viewing history", () =>
            menu("Clear viewing history?", [
              [
                btn("Cancel", back),
                btn("Clear", () => {
                  recent = [];
                  put("recent", []);
                  back();
                }),
              ],
            ]),
          ),
          btn("Back", back),
        ],
      ],
      "Audio depends on episode availability. Use green on a title to save it.",
    );
  }
  function library() {
    stopLookup();
    previous = null;
    mode = "library";
    rows = [];
    show(
      header() +
        '<div class="scroll"><h1>My List</h1>' +
        row(
          recent.map((a) => card(a, true)),
          "Continue watching",
        ) +
        grid(saved.map((a) => card(a)))
          .map((l, i) => row(l, i ? "" : "Saved titles"))
          .join("") +
        (!saved.length
          ? "<p>Choose + My List on a title to save it here.</p>"
          : "") +
        "</div>",
      saved.length || recent.length ? 1 : 0,
      saved.length || recent.length ? 0 : 3,
    );
  }

  function catalog(scope = document) {
    const list = [],
      seen = new Set();
    all('a[href^="/watch/"]', scope).forEach((el) => {
      let url = id(el.pathname),
        images = all("img", el),
        poster =
          images.find((i) => img(i).includes("/cover/")) ||
          images[images.length - 1];
      if (
        !poster ||
        seen.has(url) ||
        el.className.includes("seasonCard") ||
        el.getAttribute("role") === "option"
      )
        return;
      const title = el.title || poster.alt.replace(/^Play /, "");
      if (!title) return;
      seen.add(url);
      list.push({
        url,
        title,
        cover: img(poster),
        latest: new URL(el.href).searchParams.get("ep"),
        side: !!el.title,
        meta: all(
          '[class*="_cardDetail_"],[class*="_sideListCardDetail_"]',
          el.closest('[class*="_styledCardItem_"]') || el,
        )
          .slice(0, 2)
          .map(txt)
          .join("   ·   "),
        banner: images.length > 1 ? img(images[0]) : "",
      });
    });
    return list;
  }
  function hero(a, actions) {
    return (
      '<div class="hero">' +
      (a.banner ? '<img src="' + esc(a.banner) + '">' : "") +
      '<div class="copy"><label>' +
      esc(a.meta) +
      "</label><h1>" +
      esc(a.title) +
      "</h1><p>" +
      esc(a.desc) +
      "</p>" +
      row(actions) +
      "</div></div>"
    );
  }
  function homeData(list) {
    const a = one('a[href^="/info/"]'),
      slide = one(".swiper-slide-active");
    if (a && slide) {
      const t = {
        title:
          txt(one('[class*="_title_"]', slide)) ||
          a.title.replace(/^Details /, ""),
        url: id(a.pathname),
        banner: img(one("img", slide)),
        desc: txt(one('[class*="_description_"]', slide)),
        meta: ["SPOTLIGHT"]
          .concat(
            all('[class*="_fact_"]', slide)
              .map(txt)
              .filter((v) => !/^\d+$/.test(v)),
          )
          .join("    •    "),
      };
      return { spot: t, list };
    }
    return { list };
  }
  function renderHome() {
    const { spot: t, list } = pages.get("/");
    mode = "home";
    rows = [];
    let html = header() + '<div class="scroll">';
    if (t) {
      const last = recent.find((it) => it.url === t.url);
      html +=
        '<div class="stage">' +
        hero(t, [
          btn(
            last ? "▶   Resume  ·  EP " + last.ep : "▶   Watch now",
            () => play(t, last && last.ep, last && last.audio),
            "primary",
          ),
          btn("Details", () => details(t)),
          btn(savedItem(t) ? "✓  My List" : "+  My List", () => {
            toggle(t);
            one(".copy .focus", root).textContent = savedItem(t)
              ? "✓  My List"
              : "+  My List";
          }),
        ]) +
        '<div id="preview"></div></div><div class="shelfWindow"><div class="shelves">';
    }
    let side = list.filter((a) => a.side),
      latest = list.filter((a) => !a.side);
    html +=
      row(
        recent.map((a) => card(a, true)),
        "Continue watching",
      ) +
      row(
        latest.map((a) => card(a)),
        "Latest episodes",
      ) +
      row(
        side.slice(0, 5).map((a) => card(a)),
        "Featured series",
      ) +
      row(
        side.slice(5, 10).map((a) => card(a)),
        "Top movies",
      ) +
      row(
        side.slice(10).map((a) => card(a)),
        "More to explore",
      ) +
      row(
        genres.map((g) => btn(g, () => find("genre=" + encodeURIComponent(g)))),
        "Genres",
      );
    show(html + (t ? "</div></div>" : "") + "</div>", 1);
  }
  function results() {
    mode = "results";
    rows = [];
    let list = searches.get(pageUrl) || [];
    let q =
      params.get("query") ||
      params.get("genres") ||
      params.get("genre") ||
      params.get("format") ||
      (params.get("sort") === "-score" ? "Highest rated" : "Most popular");
    if (params.has("query")) typed = q;
    let title = params.get("query") ? "Results for “" + q + "”" : q;
    show(
      header() +
        '<div class="scroll"><h1>' +
        esc(title) +
        "</h1>" +
        grid(list.map((a) => card(a)))
          .map((l) => row(l))
          .join("") +
        (!list.length
          ? "<p>No matches. Try fewer words or check the spelling.</p>" +
            row([btn("Edit search", keyboard, "primary")])
          : list.length >= 15
            ? row([btn("Load more", moreResults, "more")])
            : "") +
        "</div>",
      1,
      0,
    );
  }
  function detailData(h, list) {
    const a = {
      url: id(path),
      title: txt(one('[class*="_titleText_"]', h)) || txt(h.firstElementChild),
      cover: img(one('img[alt="Cover"]')),
      banner: img(one('img[alt="Banner"]')),
      meta: all("h1 > div:last-child > *").map(txt).join("   •   "),
      desc: txt(one('[class*="_description_"]')).slice(0, 1500),
    };
    const seasons = all('a[class*="seasonCard"][href^="/watch/"]').map((e) => ({
      label: e.title.replace(/^Watch /, ""),
      url: id(e.pathname),
    }));
    return { a, list, seasons };
  }
  function renderDetail() {
    mode = "detail";
    rows = [];
    const { a, list, seasons } = pages.get(pageUrl);
    activeItem = a;
    let last = recent.find((t) => t.url === a.url);
    let buttons = [
      btn(
        last ? "▶   Resume  ·  EP " + last.ep : "▶   Watch now",
        () => play(a, last && last.ep, last && last.audio),
        "primary",
      ),
      btn("Episodes", () => {
        put("episodes", true, sessionStorage);
        play(a, last && last.ep, last && last.audio);
      }),
      btn(savedItem(a) ? "✓  My List" : "+  My List", () => {
        toggle(a);
        one(".copy .focus", root).textContent = savedItem(a)
          ? "✓  My List"
          : "+  My List";
      }),
      btn("Synopsis", () =>
        menu(
          "Synopsis",
          [[btn("Back", back)]],
          a.desc || "No description available.",
        ),
      ),
    ];
    show(
      header() +
        '<div class="scroll">' +
        hero(a, buttons) +
        row(
          seasons.map((t) => btn(t.label, () => details(t))),
          "Seasons",
        ) +
        row(
          list.filter((t) => t.url !== a.url).map((t) => card(t)),
          "You may also like",
        ) +
        "</div>",
      1,
    );
  }
  let advanced = false,
    panel = false,
    frame,
    status = {},
    ep,
    audio,
    hideTimer,
    lastStore = 0,
    initialized = false,
    wantsPlay = false,
    playFallback,
    basicMode = false,
    waitingSeek = 0;
  function command(tvCommand, time) {
    if (frame) frame.postMessage({ tvCommand, time }, embed);
  }
  function shortcut(code, name) {
    const ev = new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      key: name,
      code: name === " " ? "Space" : name,
      keyCode: code,
      which: code,
    });
    document.body.dispatchEvent(ev);
  }
  function fmt(n) {
    n = Math.max(0, Math.floor(n || 0));
    return Math.floor(n / 60) + ":" + ("0" + (n % 60)).slice(-2);
  }
  function hud() {
    if (panel) return;
    const p = one("#hud", root);
    p.hidden = false;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => (p.hidden = true), 3600);
    updateHUD();
  }
  function updateHUD() {
    const bar = one("#bar", root);
    if (!bar) return;
    bar.style.width =
      (status.total ? (100 * status.time) / status.total : 0) + "%";
    one("#clock", root).textContent = status.total
      ? (status.paused ? "Paused   ·   " : "") +
        fmt(status.time) +
        "  /  " +
        fmt(status.total)
      : wantsPlay && !basicMode
        ? "Starting episode…"
        : "OK to play";
  }
  function record() {
    if (!activeItem || !status.total || status.time < 2) return;
    const t = Object.assign({}, activeItem, {
      ep,
      audio,
      time: status.time,
      total: status.total,
    });
    recent = [t].concat(recent.filter((a) => a.url !== t.url)).slice(0, 50);
    put("recent", recent);
  }
  function change(n, lang = audio) {
    if (!n) return;
    put("playNext", true, sessionStorage);
    record();
    go(
      path + "?ep=" + encodeURIComponent(n) + "&audio=" + lang,
      null,
      activeItem,
    );
  }
  function episodeNodes() {
    return all("button[data-episode-number]").filter(
      (el) => !el.disabled && el.getAttribute("aria-disabled") !== "true",
    );
  }
  function step(dir) {
    let nodes = episodeNodes(),
      i = nodes.findIndex((el) => el.dataset.episodeNumber === ep),
      el = nodes[i + dir];
    if (i >= 0 && !el) {
      const ranges = all('select[class*="interval"] option'),
        end =
          ranges.length &&
          Number(
            txt(ranges[ranges.length - 1])
              .split("-")
              .pop(),
          );
      if (+ep + dir >= 1 && +ep + dir <= end) {
        change(+ep + dir);
        return;
      }
    }
    if (i < 0 || !el) {
      notice("No more episodes in this range");
      return;
    }
    change(el.dataset.episodeNumber);
  }
  function closePanel() {
    panel = false;
    rows = [];
    one("#panel", root).innerHTML = "";
    hud();
  }
  function controls(episodes = false) {
    panel = true;
    rows = [];
    one("#hud", root).hidden = true;
    let nodes = episodeNodes(),
      index = nodes.findIndex((e) => e.dataset.episodeNumber === ep);
    const buttons = [
      btn("‹  Previous", () => step(-1)),
      btn("Next  ›", () => step(1)),
      btn(audio === "sub" ? "Try dub" : "Try sub", () =>
        change(ep, audio === "sub" ? "dub" : "sub"),
      ),
      btn("Captions", () => command("cc")),
      btn("Auto next  ·  " + (prefs.next ? "On" : "Off"), () => {
        prefs.next = !prefs.next;
        put("prefs", prefs);
        controls();
        focus(0, 4);
      }),
    ];
    const select = one('select[class*="interval"]');
    const ranges =
      select && select.options.length > 1
        ? Array.from(select.options).map((opt, i) =>
            btn(
              txt(opt),
              () => {
                select.selectedIndex = i;
                select.dispatchEvent(new Event("change", { bubbles: true }));
                setTimeout(() => {
                  controls();
                  focus(2, 0);
                }, 160);
              },
              opt.selected ? "current" : "",
            ),
          )
        : [];
    const offset = ranges.length ? 2 : 1;
    let lines = grid(
      nodes.map((el) =>
        Object.assign(
          btn(
            el.dataset.episodeNumber,
            () => change(el.dataset.episodeNumber),
            el.dataset.episodeNumber === ep ? "current" : "",
          ),
          { episodeTitle: el.title },
        ),
      ),
      10,
    );
    one("#panel", root).innerHTML =
      '<div class="tray"><label>' +
      esc(activeItem.title) +
      "</label>" +
      row(buttons) +
      row(ranges) +
      '<h2 id="episodeLabel">Episodes</h2><div class="scroll">' +
      lines.map((l) => row(l)).join("") +
      "</div></div>";
    focus(
      episodes && index >= 0 ? offset + Math.floor(index / 10) : 0,
      episodes && index >= 0 ? index % 10 : 1,
    );
  }
  function player() {
    loading = false;
    ep = new URLSearchParams(location.search).get("ep") || "1";
    audio = new URLSearchParams(location.search).get("audio") || "sub";
    activeItem = get("item", {}, sessionStorage);
    activeItem.url = path;
    activeItem.title = txt(one("h1")) || activeItem.title || "Miruro";
    activeItem.cover =
      activeItem.cover ||
      img(one('a[href^="/info/"] img')) ||
      activeItem.banner;
    const style = document.createElement("style");
    style.textContent =
      "html,body{overflow:hidden!important;background:black!important} body *:has(#player-container){transform:none!important;filter:none!important;contain:none!important;position:static!important} #player-container,#player-container>div:first-child,#player-container [data-theater-mode],#player-container strmcx-embed{position:fixed!important;top:0!important;left:0!important;bottom:0!important;right:0!important;width:100vw!important;height:100vh!important;max-height:none!important;max-width:none!important;z-index:2147483600!important;margin:0!important;padding:0!important;border-radius:0!important;background:#000} #player-container [role=toolbar]{display:none!important}";
    document.head.appendChild(style);
    main.innerHTML =
      '<div id="hud"><label>EPISODE ' +
      esc(ep) +
      "   •   " +
      esc(audio.toUpperCase()) +
      "</label><h2>" +
      esc(activeItem.title) +
      '</h2><div id="line"><i id="bar"></i></div><span id="clock"></span>OK   Play / pause　　 ‹  ›   Seek　　 ↓   Episodes & audio</div><div id="panel"></div>';
    hud();
    const open = get("episodes", false, sessionStorage);
    put("episodes", false, sessionStorage);
    wantsPlay = get("playNext", false, sessionStorage);
    put("playNext", false, sessionStorage);
    if (open) controls(true);
    setTimeout(() => {
      if (!initialized) notice("Basic controls only • Player data unavailable");
    }, 12000);
    setInterval(() => {
      let el = one("strmcx-embed"),
        f = el && el.shadowRoot && one("iframe", el.shadowRoot);
      if (f && frame !== f.contentWindow) {
        frame = f.contentWindow;
        initialized = false;
      }
      command("hello");
      if (panel && !rows[1] && episodeNodes().length) controls(true);
    }, 400);
    addEventListener("message", (e) => {
      if (
        e.origin !== embed ||
        !frame ||
        e.source !== frame ||
        !e.data ||
        !e.data.miruroTV
      )
        return;
      let data = e.data.miruroTV;
      if (data.key) return handle(data.key);
      if (data.text) return notice(data.text);
      if (data.error) return notice("Press OK to play");
      if (typeof data.time !== "number") return;
      status = data;
      updateHUD();
      if (!initialized && status.ready >= 1) {
        initialized = true;
        clearTimeout(playFallback);
        basicMode = false;
        const last = recent.find(
          (t) => t.url === path && t.ep === ep && t.audio === audio,
        );
        if (last && last.time > 5 && last.time < status.total - 20) {
          command("seek", last.time);
          notice("Resuming at " + fmt(last.time));
        }
        if (wantsPlay && !panel) command("Play");
        if (open && panel) command("Pause");
      }
      if (status.ended && prefs.next && !panel && !advanced) {
        advanced = true;
        step(1);
      }
      if (Date.now() - lastStore > 4000) {
        record();
        lastStore = Date.now();
      }
    });
    addEventListener("pagehide", record);
  }
  function transport(k) {
    if (k === "Down" || k === "Up") {
      controls(k === "Down");
      return;
    }
    if (k === "Next" || k === "Prev") {
      step(k === "Next" ? 1 : -1);
      return;
    }
    if (k === "Stop") {
      back();
      return;
    }
    if (["Toggle", "Enter", "Pause", "Play"].includes(k)) {
      if (initialized) command(k === "Enter" ? "Toggle" : k);
      else if (basicMode) shortcut(32, " ");
      else {
        // Hold early OK presses until the media is ready. Only fall back to the
        // site's keyboard shortcut if the player frame never reports status.
        wantsPlay = k === "Play" || (k !== "Pause" && !wantsPlay);
        clearTimeout(playFallback);
        if (wantsPlay)
          playFallback = setTimeout(() => {
            if (
              !initialized &&
              status.ready === undefined &&
              wantsPlay &&
              !panel
            ) {
              basicMode = true;
              shortcut(32, " ");
            }
          }, 3600);
      }
    } else if (["Right", "Left", "Forward", "Rewind"].includes(k)) {
      let dir = k === "Right" || k === "Forward" ? 1 : -1;
      if (initialized) {
        waitingSeek = Math.max(
          0,
          Math.min(
            status.total || Infinity,
            (status.time || 0) +
              dir * (k === "Forward" || k === "Rewind" ? 30 : 10),
          ),
        );
        status.time = waitingSeek;
        command("seek", waitingSeek);
      } else shortcut(dir > 0 ? 39 : 37, dir > 0 ? "ArrowRight" : "ArrowLeft");
    }
    hud();
  }

  function handle(k) {
    if (k === "Back") return back();
    if (loading) return;
    if (mode === "keyboard") {
      if (k === "Play" || (physical && k === "Enter" && y < keyRows))
        return submit();
      if (["Right", "Left", "Up", "Down"].includes(k)) {
        physical = false;
        return keyboardMove(k);
      }
    }
    if (
      mode === "player" &&
      (!panel ||
        ["Toggle", "Play", "Pause", "Stop", "Next", "Prev"].includes(k))
    )
      return transport(k);
    const it = rows[y] && rows[y][x];
    if (!it) return;
    if (k === "Enter") return it.run();
    if (k === "Left" || k === "Right") focus(y, x + (k === "Right" ? 1 : -1));
    if (k === "Up" || k === "Down") {
      const r = y + (k === "Down" ? 1 : -1);
      if (!rows[r]) return;
      const keep = mode === "home" || mode === "detail" || r === 0 || y === 0;
      focus(r, keep ? columns[r] || 0 : x);
    }
    if (mode === "player") return;
    if (k === "Green" && it.a) {
      toggle(it.a);
      if (mode === "home") homePreview(it, lastButton.parentNode.parentNode);
      if (mode === "library") {
        let r = y,
          c = x;
        library();
        focus(r, c);
      }
    }
    if (k === "Yellow") keyboard();
    if (k === "Blue") library();
    if (k === "Red") home();
  }
  addEventListener(
    "keydown",
    (e) => {
      if (!e.isTrusted || !root) return;
      let k = key(e);
      if (mode === "keyboard" && e.key === "Backspace") {
        e.preventDefault();
        e.stopImmediatePropagation();
        type("del");
        physical = true;
        return;
      }
      if (
        mode === "keyboard" &&
        /^[a-z0-9 '.:!?&+-]$/i.test(e.key) &&
        !e.metaKey &&
        !e.ctrlKey &&
        e.keyCode !== 13
      ) {
        physical = true;
        type(e.key);
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
      if (
        !keys[e.keyCode] &&
        !["Up", "Down", "Left", "Right", "Enter"].includes(k)
      )
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat || ["Left", "Right", "Up", "Down"].includes(k)) handle(k);
    },
    true,
  );
  const css = `
:host{all:initial;position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;color:#faf9ff;font:500 1.35vw/1.35 Geist,Arial,sans-serif;--l:#bdb3ff;--bg:#0a0a0e}
*{box-sizing:border-box}main{background:var(--bg);height:100vh;overflow:hidden}main.player{background:transparent;pointer-events:none}
header,.track{display:flex;align-items:center}header{padding:0 4.5vw;justify-content:space-between}
.logo{max-height:4vw;object-fit:contain}strong{letter-spacing:-.12vw;font-size:2.3vw}
time,p,#clock{color:#c4c3ce}section,.track,.scroll{position:relative}.scroll{overflow:hidden;padding:0 4.5vw 3vw}
section{padding:.55vw 0 1vw}button{font:inherit;font-weight:600;flex:none;border:0;color:inherit;margin-right:1.1vw;white-space:nowrap;cursor:pointer}
button.focus{background:var(--l);color:#100e20;transform:scale(1.035)}
.nav{padding:0}.nav button{background:none;color:#b8b7c1;margin:0 .2vw;font-size:1.26vw}.nav .focus{color:#111;background:white}
.primary,.current{background:#eeeaff;color:#15121d}
h1,h2,p{margin:0}h1{font-size:3vw;line-height:1.09;letter-spacing:-.1vw;margin:1vw 0 1.4vw}h2{font-size:1.72vw;letter-spacing:-.04vw;margin:.65vw 0 1.05vw}p{line-height:1.48}
.hero{height:27vw;position:relative;margin:0 -4.5vw;display:flex;align-items:center;padding:0 4.5vw}.hero>img{position:absolute;right:0;top:0;width:82%;height:100%;object-fit:cover}
.hero:after{content:"";position:absolute;top:0;left:0;right:0;bottom:0;}
.copy{z-index:1;width:55vw}.copy h1,.copy p,.sheet p{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden}.copy h1{-webkit-line-clamp:2;font-size:3.5vw;margin:.7vw 0}.copy p{width:46vw;-webkit-line-clamp:3;font-size:1.28vw;margin-bottom:1.2vw;color:#e2e0e8}
label{font-size:1.13vw;letter-spacing:.11vw;color:var(--l);font-weight:750;white-space:pre}
.tile{background:none!important;color:white!important;width:14.25vw;padding:0;text-align:left;box-shadow:none!important;min-width:0}
.art{position:relative;overflow:hidden}
.art img{width:100%;height:100%;object-fit:cover}.tile b{display:block;overflow:hidden;text-overflow:ellipsis;margin-top:.72vw;font-size:1.22vw}
small{position:absolute;left:.55vw;bottom:.55vw;padding:.24vw .55vw;border-radius:.4vw;background:#101015ed;font-size:1vw}
i{display:block;height:.36vw;background:var(--l)}.art i{position:absolute;bottom:0}
.sheet p{margin-bottom:2vw;-webkit-line-clamp:12}.sheet button{min-width:6.5vw}#query{overflow:hidden}
#toast{position:absolute;top:4vw;left:50%;transform:translateX(-50%);padding:1vw 2vw;background:#f8f8fc;color:#131119;border-radius:2vw}
#hud,.tray{position:absolute;bottom:0;width:100%;padding:6vw 5vw 3vw;background:linear-gradient(transparent,#09090de8 40%,#08080b)}#hud h2,.tray label{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;display:block}
#line{background:#555560;margin:1vw 0}#clock{float:right}.tray h2{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tray{background:#0d0c12f5;padding-top:2vw}.tray .scroll{padding:.4vw;height:16vw}.tray .scroll button{width:7.7vw}.tray label{margin-bottom:1vw}
:host{-webkit-font-smoothing:antialiased}
main:not(.player){background:linear-gradient(160deg,#171622 0%,#0a0a0e 46%)}
header{background:linear-gradient(180deg,#101016 0%,#101016f8 100%);height:5.9vw;position:relative;z-index:2}
.logo{width:9.1vw}time{font-size:1.2vw;min-width:9.1vw;text-align:right;font-variant-numeric:tabular-nums}
.nav .track{transition:opacity .14s}.nav button{border-radius:2vw;padding:.68vw 1.48vw;color:#d0cfd7}.nav .focus{color:#100f15}
#selectedTitle{font-size:1.45vw;font-weight:650;position:absolute;left:19vw;right:19vw;pointer-events:none;opacity:0;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;transition:opacity .16s}
#selectedTitle.visible{opacity:1}

.scroll{height:calc(100vh - 5.9vw);padding-bottom:4vw;scrollbar-width:none;overflow-anchor:none}
.hero{height:26vw}.hero>img{height:100%;width:82%;object-position:center 38%}
.hero:after{background:linear-gradient(90deg,#101016 18%,rgba(16,16,22,.76) 36%,rgba(16,16,22,.04) 80%),linear-gradient(0deg,#0a0a0e,transparent 48%),linear-gradient(180deg,#101016,transparent 22%)}
.copy p{font-size:1.3vw;line-height:1.42;color:#e0dfe8;width:44vw;margin-bottom:.9vw}
.copy h1{font-size:3.25vw;max-width:51vw;letter-spacing:-.12vw;margin:.6vw 0}
.copy label{color:#cec6ff;letter-spacing:.13vw}
button{border-radius:.66vw;padding:.78vw 1.52vw;background:#2b2a35;transition:background-color .12s,transform .16s ease-out,color .12s}
button.focus{box-shadow:0 0 0 .15vw #0a0a0e,0 0 0 .31vw #fff}
.track{transition:transform .21s cubic-bezier(.2,.72,.28,1)}
h2{font-weight:650;font-size:1.68vw;margin:.6vw 0 1vw}
.tile{width:14.25vw;transition:transform .17s cubic-bezier(.2,.72,.28,1);position:relative}
.tile.focus{z-index:1;transform:scale(1.052)}
.art{height:18.2vw;border-radius:.62vw;background:#24232e}
.art:after{content:"";position:absolute;top:0;left:0;right:0;bottom:0;border-radius:inherit;box-shadow:inset 0 0 0 1px #ffffff17}
.focus .art{box-shadow:0 0 0 .18vw #0b0911,0 0 0 .42vw #d3cdff}
.tile b{font-size:1.2vw;font-weight:550;color:#c9c8d0}
.tile.focus b{color:white;font-weight:680}
small{background:#0b0b10ec;padding:.22vw .55vw;font-size:.96vw}
[data-screen="home"] .scroll,[data-screen="detail"] .scroll{background:#0a0a0e}
[data-screen="detail"] .hero{height:29vw}
[data-screen="detail"] .copy p{-webkit-line-clamp:4}
.sheet{padding:6vw 6vw}.sheet p{color:#d3d2dc}
.finder{padding:0 4.5vw;height:100%;background:radial-gradient(ellipse at left top,#211f33,transparent 64%)}
.findHead{display:flex;align-items:center;height:7.1vw}
.findHead h1{font-size:1.75vw;font-weight:550;letter-spacing:-.04vw;border-left:1px solid #555366;margin:0 0 0 1.75vw;padding-left:1.75vw}
.findHead span{margin-left:auto;font-size:1.14vw;color:#adabbc}
.pad{width:31.8vw;float:left}
#query{background:#090910b8;box-shadow:inset 0 0 0 .1vw #48445b;white-space:pre;padding:1.05vw 1.18vw;margin:0 0 1.65vw;font-size:1.72vw;line-height:1.4;height:4.55vw;color:#9391a3;border-radius:.65vw}
#query.filled{color:#fff}
#query.filled:after{content:"";display:inline-block;vertical-align:middle;width:.15vw;height:1.8vw;background:var(--l);margin-left:.22vw}
.pad section{padding:0 0 .77vw}
.pad button{padding:0;height:4.04vw;width:4.65vw;margin-right:.78vw;background:#24232f;font-size:1.55vw;font-weight:550}
.pad .edits button{font-size:1.23vw;width:10.08vw;background:#353445}
.pad .allResults button{width:31.8vw;font-size:1.31vw;background:#efeef8;height:4vw}
.pad button.focus{background:var(--l);color:#110f1f}
.picks{margin-left:35.7vw}
.matchHeading{display:flex;justify-content:space-between;align-items:center;height:4vw;margin-bottom:.55vw}
.matchHeading h2{font-size:1.68vw;margin:0}
#matchState{color:#b6b4c8;font-size:1.17vw}
.picks .tile{width:12.94vw;margin-right:1.17vw}
.picks .art,.ghosts i{height:15.35vw}
.picks section{padding:0;margin:0 0 1.25vw}
.picks .tile b{font-size:1.14vw;margin-top:.52vw}
.picks .tile span{display:block;color:#a2a0b6;font-size:1vw;height:1.28vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#matchName{font-size:1.16vw;color:#dbd6ff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ghosts{display:flex;flex-wrap:wrap}
.ghosts i{width:12.94vw;background:#21212c;border-radius:.65vw;margin:0 1.17vw 4.5vw 0}
.ghosts i:nth-child(4n){margin-right:0}
.empty{font-size:1.3vw;color:#c1bece}
main.busy:after{content:"";position:absolute;left:0;top:0;width:38%;height:.27vw;background:linear-gradient(90deg,transparent,#d8d4ff,transparent);animation:seek 1.12s linear infinite;z-index:5}
@keyframes seek{from{transform:translateX(-100%)}to{transform:translateX(265%)}}
@keyframes arrive{from{opacity:.4;transform:translateY(.52vw)}to{opacity:1;transform:translateY(0)}}
.finder,.sheet,.scroll>.hero .copy,.tray,#matches section{animation:arrive .17s ease-out}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
header.showTitle .nav{opacity:0}
header .nav{transition:opacity .14s}
[data-screen="home"] .hero{height:24vw}
[data-screen="home"] .copy h1{font-size:3.1vw}
[data-screen="home"] .copy p{-webkit-line-clamp:2}
.shelves{position:relative;transition:transform .24s cubic-bezier(.2,.76,.26,1)}
.shelves section{height:26.35vw;padding-top:.35vw}
.shelfWindow{position:relative;overflow:hidden;margin:0 -4.5vw;padding:0 4.5vw;height:26.35vw}
.stage{position:relative}
#preview{position:absolute;top:0;left:-4.5vw;right:-4.5vw;bottom:0;opacity:0;pointer-events:none;transition:opacity .17s;z-index:1;background:#101016;overflow:hidden}
#preview.visible{opacity:1}
.scene,.scene:after,.scene img{position:absolute;top:0;right:0;height:100%;width:100%}
.scene:after{content:"";background:linear-gradient(90deg,#101016 34%,#101016d9 42%,#10101600 77%),linear-gradient(0deg,#0a0a0e,transparent 46%,transparent 80%,#101016)}
.scene img{width:66%;object-fit:cover;object-position:center 33%;animation:fadeIn .22s ease-out}
@keyframes fadeIn{from{opacity:.45}to{opacity:1}}
.summary{position:relative;z-index:1;width:62vw;padding-left:4.5vw;height:100%;display:flex;flex-direction:column;align-items:flex-start;justify-content:center}
.summary h1{font-size:3.45vw;line-height:1.1;letter-spacing:-.13vw;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;margin:.95vw 0 1.5vw;text-shadow:0 .15vw 1vw #0005}
.summary label{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;max-width:100%}
.summary p{margin:-.65vw 0 1vw}
.hints{font-size:1.23vw;color:#d8d7e3;display:flex;align-items:center}
kbd{font:inherit;font-weight:700;font-size:1vw;color:#15131e;background:#f9f9fc;border-radius:.35vw;padding:.14vw .4vw;margin-right:.52vw}
em{border-radius:50%;background:#60d299;width:.88vw;height:.88vw;margin:0 .52vw 0 1.8vw}
#query{scrollbar-width:none}
@media(prefers-reduced-motion:reduce){.scene img,.shelves,#preview,header .nav{animation:none;transition:none}}

`;
  setInterval(() => {
    let t = root && one("time", root);
    if (t)
      t.textContent = new Date().toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
  }, 30000);
  function boot() {
    if (started || !document.documentElement) return;
    started = true;
    host = document.createElement("miruro-tv");
    document.documentElement.appendChild(host);
    root = host.attachShadow({ mode: "open" });
    root.innerHTML =
      "<style>" +
      css +
      '</style><main><div class="sheet"><strong>MIRURO</strong><p>Loading…</p></div></main><div id="toast" hidden></div>';
    main = one("main", root);
    main.classList.add("busy");
    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) {
        physical = false;
        focus(+b.dataset.r, +b.dataset.c);
        handle("Enter");
      }
    });
    focusRestore = get("restore", null, sessionStorage);
    put("restore", null, sessionStorage);
    loadScreen(pageUrl, focusRestore, null, true);
  }
  if (document.documentElement) boot();
  else document.addEventListener("DOMContentLoaded", boot, { once: true });
})();
