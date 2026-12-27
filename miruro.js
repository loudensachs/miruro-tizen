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
  const key = (e) => keys[e.keyCode] || e.key.replace("Arrow", "");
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
  const path = location.pathname,
    watch = path.startsWith("/watch/"),
    info = path.startsWith("/info/"),
    search = path === "/search";
  const params = new URLSearchParams(location.search);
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
  function state() {
    return { url: path + location.search, mode, x, y, typed };
  }
  function go(url, restore, item) {
    if (!/^\/(watch\/|info\/|search\?|$)/.test(url)) return;
    put("stack", stack.slice(-25), sessionStorage);
    put("restore", restore || null, sessionStorage);
    put("item", item || null, sessionStorage);
    location.replace(url);
  }
  function openPage(url, item) {
    stack.push(state());
    go(url, null, item);
  }
  function back() {
    if (mode === "player" && panel) {
      closePanel();
      return;
    }
    if (mode === "player" && !loading) record();
    if (previous) {
      const p = previous;
      previous = null;
      restore(p);
      return;
    }
    if (stack.length) {
      let p = stack.pop();
      go(p.url, p);
      return;
    }
    if (mode !== "home") {
      go("/");
      return;
    }
    if (y !== 0) {
      focus(0, 0);
      return;
    }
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
    put("stack", [], sessionStorage);
    previous = null;
    if (path !== "/") go("/");
    else renderHome();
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
      "</b></button>"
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
      "<time>" +
      new Date().toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      }) +
      "</time></header>"
    );
  }
  function focus(r, c) {
    if (!rows.length) return;
    y = Math.min(Math.max(r, 0), rows.length - 1);
    x = Math.min(Math.max(c, 0), rows[y].length - 1);
    let b = one('[data-r="' + y + '"][data-c="' + x + '"]', root);
    if (!b) return;
    const selection = one("#selection", root);
    if (selection) {
      const item = rows[y][x];
      selection.textContent = item.a ? item.a.title : "";
    }
    let episodeLabel = one("#episodeLabel", root);
    if (episodeLabel)
      episodeLabel.textContent = rows[y][x].episodeTitle || "Episodes";
    let old = one(".focus", root);
    if (old) old.classList.remove("focus");
    b.classList.add("focus");
    let t = b.parentNode,
      sec = t.parentNode;
    t.style.transform =
      "translateX(-" +
      Math.max(0, b.offsetLeft + b.offsetWidth - t.clientWidth) +
      "px)";
    let sc = one(".scroll", root);
    if (sc) {
      if (!sc.contains(b)) sc.scrollTop = 0;
      else if (
        sec.offsetTop + sec.offsetHeight > sc.scrollTop + sc.clientHeight ||
        sec.offsetTop < sc.scrollTop
      )
        sc.scrollTop = Math.max(
          0,
          sec.offsetTop +
            sec.offsetHeight -
            sc.clientHeight +
            innerWidth * 0.022,
        );
      if (y === 1 && (mode === "home" || mode === "detail")) sc.scrollTop = 0;
    }
  }
  function show(html, r = 0, c = 0) {
    main.innerHTML =
      html +
      (html.startsWith("<header>") ? '<aside id="selection"></aside>' : "");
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
    if (p.mode === "library") library();
    else if (p.mode === "keyboard" || p.mode === "browse") {
      if (info) renderDetail();
      else if (search) results();
      else renderHome();
      if (p.mode === "keyboard") keyboard();
      else browse();
    } else if (info) renderDetail();
    else if (search) results();
    else renderHome();
    focus(p.y, p.x);
  }
  function keyboard() {
    const chars = grid(
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
        .split("")
        .map((l) => btn(l, () => type(l))),
      9,
    );
    menu(
      "Search",
      chars.concat([
        [
          btn("Space", () => type(" ")),
          btn("⌫ Delete", () => type("del")),
          btn("Clear", () => type("clear")),
          btn("Search  →", submit, "primary"),
        ],
      ]),
      typed || "Enter a title",
      "keyboard",
    );
    one("p", root).id = "query";
  }
  function type(k) {
    typed =
      k === "clear"
        ? ""
        : k === "del"
          ? typed.slice(0, -1)
          : (typed + k).slice(0, 64);
    one("#query", root).textContent = typed || "Enter a title";
  }
  function submit() {
    if (typed.trim()) find("query=" + encodeURIComponent(typed.trim()));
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

  function catalog() {
    const list = [],
      seen = new Set();
    all('a[href^="/watch/"]').forEach((el) => {
      let url = id(el.pathname),
        images = all("img", el),
        poster =
          images.find((i) => img(i).includes("/cover/")) ||
          images[images.length - 1];
      if (!poster || seen.has(url) || el.className.includes("seasonCard"))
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
  function renderHome() {
    const a = one('a[href^="/info/"]'),
      slide = one(".swiper-slide-active"),
      list = catalog();
    if (!list.length && !a) return;
    mode = "home";
    rows = [];
    let html = header() + '<div class="scroll">';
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
      html += hero(t, [
        btn("▶   Watch now", () => play(t, 1), "primary"),
        btn("Details", () => details(t)),
      ]);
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
    show(html + "</div>", 1);
  }
  function results() {
    mode = "results";
    rows = [];
    let list = catalog();
    let q =
      params.get("query") ||
      params.get("genres") ||
      params.get("genre") ||
      params.get("format") ||
      (params.get("sort") === "-score" ? "Highest rated" : "Most popular");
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
          ? "<p>No titles found. Try a different search.</p>"
          : "") +
        "</div>",
      list.length ? 1 : 0,
      list.length ? 0 : 1,
    );
  }
  function renderDetail() {
    mode = "detail";
    rows = [];
    const h = one("h1"),
      a = {
        url: id(path),
        title:
          txt(one('[class*="_titleText_"]', h)) || txt(h.firstElementChild),
        cover: img(one('img[alt="Cover"]')),
        banner: img(one('img[alt="Banner"]')),
        meta: all("h1 > div:last-child > *").map(txt).join("   •   "),
        desc: txt(one('[class*="_description_"]')).slice(0, 1500),
      };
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
        renderDetail();
        focus(1, 2);
      }),
      btn("Synopsis", () =>
        menu(
          "Synopsis",
          [[btn("Back", back)]],
          a.desc || "No description available.",
        ),
      ),
    ];
    const seasons = all('a[class*="seasonCard"][href^="/watch/"]').map((e) =>
      btn(e.title.replace(/^Watch /, ""), () =>
        details({ url: id(e.pathname) }),
      ),
    );
    show(
      header() +
        '<div class="scroll">' +
        hero(a, buttons) +
        row(seasons, "Seasons") +
        row(
          catalog()
            .filter((t) => t.url !== a.url)
            .map((t) => card(t)),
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
      wantsPlay = k !== "Pause";
      if (initialized) command(k === "Enter" ? "Toggle" : k);
      else shortcut(32, " ");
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
    if (mode === "keyboard" && k === "Play") return submit();
    if (
      mode === "player" &&
      (!panel ||
        ["Toggle", "Play", "Pause", "Stop", "Next", "Prev"].includes(k))
    )
      return transport(k);
    const it = rows[y] && rows[y][x];
    if (!it) return;
    if (k === "Enter") it.run();
    if (k === "Left" || k === "Right") focus(y, x + (k === "Right" ? 1 : -1));
    if (k === "Up" || k === "Down") focus(y + (k === "Down" ? 1 : -1), x);
    if (mode === "player") return;
    if (k === "Green" && it.a) {
      toggle(it.a);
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
      if (
        mode === "keyboard" &&
        /^[a-z0-9 ]$/i.test(e.key) &&
        e.keyCode !== 13
      ) {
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
:host{all:initial;position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;color:#faf9ff;font:500 1.35vw/1.35 Geist,Arial,sans-serif;--l:#bdb5ff;--bg:#0c0c0f}
*{box-sizing:border-box}main{background:var(--bg);height:100vh;overflow:hidden}main.player{background:transparent;pointer-events:none}
header,.track{display:flex;align-items:center}header{height:6.3vw;padding:0 4.5vw;justify-content:space-between;background:#0c0c0f}
.logo{width:10vw;max-height:4vw;object-fit:contain}strong{letter-spacing:-.12vw;font-size:2.3vw}
#selection:not(:empty){position:absolute;top:6.3vw;right:3vw;max-width:75vw;padding:.5vw 1vw;background:#15141fea;border-radius:.65vw;font-size:1.18vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}time,p,#clock{color:#c4c3ce}section,.track,.scroll{position:relative}.scroll{height:calc(100vh - 6.3vw);overflow:hidden;padding:0 4.5vw 3vw}
.track{transition:transform .17s ease-out}section{padding:.55vw 0 1vw}button{font:inherit;font-weight:600;flex:none;border:0;background:#26262e;color:inherit;padding:.86vw 1.65vw;border-radius:.8vw;margin-right:1.1vw;white-space:nowrap;transition:background .12s,transform .12s;cursor:pointer}
button.focus{background:var(--l);color:#100e20;box-shadow:0 0 0 .17vw #0c0c0f,0 0 0 .36vw white;transform:scale(1.035)}
.nav{padding:0}.nav button{background:none;color:#b8b7c1;margin:0 .2vw;font-size:1.26vw}.nav .focus{color:#111;background:white}
.primary,.current{background:#eeeaff;color:#15121d}
h1,h2,p{margin:0}h1{font-size:3vw;line-height:1.09;letter-spacing:-.1vw;margin:1vw 0 1.4vw}h2{font-size:1.72vw;letter-spacing:-.04vw;margin:.65vw 0 1.05vw}p{line-height:1.48}
.hero{height:27vw;position:relative;margin:0 -4.5vw;display:flex;align-items:center;padding:0 4.5vw}.hero>img{position:absolute;right:0;top:0;width:82%;height:100%;object-fit:cover}
.hero:after{content:"";position:absolute;top:0;left:0;right:0;bottom:0;background:linear-gradient(90deg,#0c0c0f 18%,rgba(12,12,15,.82) 36%,transparent 82%),linear-gradient(0deg,#0c0c0f,transparent 45%)}
.copy{z-index:1;width:55vw}.copy h1,.copy p,.sheet p{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden}.copy h1{-webkit-line-clamp:2;font-size:3.5vw;margin:.7vw 0}.copy p{width:46vw;-webkit-line-clamp:3;font-size:1.28vw;margin-bottom:1.2vw;color:#e2e0e8}
label{font-size:1.13vw;letter-spacing:.11vw;color:var(--l);font-weight:750;white-space:pre}
.tile{background:none!important;color:white!important;width:14.25vw;padding:0;text-align:left;box-shadow:none!important;min-width:0}
.art{position:relative;border-radius:.75vw;overflow:hidden;height:19.3vw;background:linear-gradient(120deg,#37344c,#171720)}
.art img{width:100%;height:100%;object-fit:cover}.focus .art{box-shadow:0 0 0 .3vw var(--l)}.tile b{display:block;overflow:hidden;text-overflow:ellipsis;margin-top:.72vw;font-size:1.22vw}
small{position:absolute;left:.55vw;bottom:.55vw;padding:.24vw .55vw;border-radius:.4vw;background:#101015ed;font-size:1vw}
i{display:block;height:.36vw;background:var(--l)}.art i{position:absolute;bottom:0}
.sheet{padding:6vw 9vw}.sheet p{margin-bottom:2vw;-webkit-line-clamp:12}.sheet button{min-width:6.5vw}#query{background:#1c1b22;border-radius:.7vw;padding:1vw 1.4vw;font-size:1.9vw;white-space:nowrap;overflow:hidden}
#toast{position:absolute;top:4vw;left:50%;transform:translateX(-50%);padding:1vw 2vw;background:#f8f8fc;color:#131119;border-radius:2vw}
#hud,.tray{position:absolute;bottom:0;width:100%;padding:6vw 5vw 3vw;background:linear-gradient(transparent,#09090de8 40%,#08080b)}#hud h2,.tray label{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;display:block}
#line{background:#555560;margin:1vw 0}#clock{float:right}.tray h2{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tray{background:#0d0c12f5;padding-top:2vw}.tray .scroll{padding:.4vw;height:16vw}.tray .scroll button{width:7.7vw}.tray label{margin-bottom:1vw}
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
    root.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) {
        focus(+b.dataset.r, +b.dataset.c);
        handle("Enter");
      }
    });
    focusRestore = get("restore", null, sessionStorage);
    put("restore", null, sessionStorage);
    const start = Date.now();
    const timer = setInterval(() => {
      let elapsed = Date.now() - start;
      const ready = watch
        ? one("#player-container strmcx-embed")
        : info
          ? one('h1 [class*="_titleText_"]') &&
            (catalog().length || elapsed > 4700)
          : search
            ? catalog().length || elapsed > 9500
            : catalog().length &&
              ((catalog().some((a) => a.latest) &&
                one(".swiper-slide-active")) ||
                elapsed > 4600);
      if (ready) {
        clearInterval(timer);
        loading = false;
        if (watch) {
          main.className = "player";
          player();
          return;
        }
        if (focusRestore) restore(focusRestore);
        else if (info) renderDetail();
        else if (search) results();
        else renderHome();
      } else if (elapsed > 18000) {
        clearInterval(timer);
        loading = false;
        menu(
          "Miruro could not load",
          [
            [
              btn("Retry", () => location.reload()),
              btn("Home", home),
              btn("Show site", () => {
                host.remove();
                root = null;
              }),
            ],
          ],
          "Check the TV connection and browser compatibility.",
        );
      }
    }, 250);
  }
  if (document.documentElement) boot();
  else document.addEventListener("DOMContentLoaded", boot, { once: true });
})();
