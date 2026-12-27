// Miruro for TizenBrew. Uses the site's own player. No media URLs or account access.
(function () {
  "use strict";
  const BUILD = "1.3.2";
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
  const sources = [embed, "https://megaplay.buzz"];
  if (window.__miruroSeen) return;
  window.__miruroSeen = true;
  // A TV has no tabs, so an ad popup replaces the app and leaves no way back.
  // Refuse popups and jumps to other sites, and return if one still gets through.
  let blockedJumps = 0;
  (function guard() {
    const local = /^(localhost|127\.|\[::1\])/.test(location.host),
      web = /^https?:$/.test(location.protocol),
      home = (host) => /(^|\.)miruro\.[a-z]+$/.test(host);
    if (window === top && web && !local && !home(location.hostname)) {
      location.replace(origin + "/#mtv-return");
      return;
    }
    const refuse = () => {
      blockedJumps++;
      return null;
    };
    const outside = (url) => {
      try {
        const u = new URL(url, location.href);
        return /^https?:$/.test(u.protocol) && !home(u.hostname);
      } catch (_) {
        return false;
      }
    };
    try {
      window.open = refuse;
    } catch (_) {}
    try {
      // Ad scripts also borrow a clean open() from a throwaway blank frame.
      const d = Object.getOwnPropertyDescriptor(
        HTMLIFrameElement.prototype,
        "contentWindow",
      );
      Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
        configurable: true,
        enumerable: d.enumerable,
        get() {
          const w = d.get.call(this);
          try {
            if (w && w.location.href === "about:blank") w.open = refuse;
          } catch (_) {}
          return w;
        },
      });
    } catch (_) {}
    addEventListener(
      "click",
      (e) => {
        const a = e.composedPath().find((n) => n.tagName === "A" && n.href);
        if (!a || !outside(a.href)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        refuse();
      },
      true,
    );
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      // Links that are not in the page never reach the listener above.
      return this.href && outside(this.href) ? void refuse() : click.call(this);
    };
    if (window === top && window.navigation && navigation.addEventListener)
      navigation.addEventListener("navigate", (e) => {
        if (!e.cancelable || !outside(e.destination.url)) return;
        e.preventDefault();
        refuse();
      });
  })();
  // Some hosts ask a "not a robot" question that needs typing, which a TV remote
  // cannot do. This only provides keys: the viewer reads the question, picks each
  // digit and submits. Nothing here works out or fills in an answer.
  let assistKey = null;
  (function assist() {
    const trusted = [origin].concat(sources).includes(location.origin);
    let pad,
      field,
      question = "",
      cells = [],
      at = 0,
      closed = null;
    const tell = (active) => {
      if (window !== top)
        top.postMessage(
          { miruroCheck: active ? location.host || "unknown" : "" },
          origin,
        );
    };
    // Our own full-screen layer hides Miruro's page, so visibility there proves nothing.
    const shown = (el) => {
      const r = el.getBoundingClientRect();
      return (
        r.width > 8 &&
        r.height > 8 &&
        (location.origin === origin ||
          getComputedStyle(el).visibility !== "hidden")
      );
    };
    function findField() {
      for (const el of all("input")) {
        if (!/^(text|number|tel|)$/.test(el.getAttribute("type") || ""))
          continue;
        if (el.disabled || el.readOnly || !shown(el)) continue;
        for (
          let box = el.parentElement, n = 0;
          box && n < 8;
          box = box.parentElement, n++
        ) {
          const text = box.textContent;
          if (text.length > 4000) break;
          if (/not a robot|are you (a )?human/i.test(text)) {
            question = (box.innerText || text)
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 260);
            return el;
          }
        }
      }
      return null;
    }
    function setValue(value) {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      ).set.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
      one("#typed", pad.shadowRoot).textContent = value || "–";
    }
    function submit() {
      const form = field.form;
      let button =
        form && one('button:not([type="button"]),input[type="submit"]', form);
      for (
        let box = field.parentElement, n = 0;
        !button && box && n < 6;
        box = box.parentElement, n++
      )
        button = one(
          'button,input[type="submit"],input[type="button"],[role="button"]',
          box,
        );
      if (button) button.click();
      else if (form) form.requestSubmit ? form.requestSubmit() : form.submit();
    }
    function move(next) {
      at = Math.max(0, Math.min(cells.length - 1, next));
      cells.forEach((c, i) => c.classList.toggle("on", i === at));
    }
    function close() {
      if (!pad) return;
      pad.remove();
      pad = field = null;
      tell(false);
    }
    const labels = [
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "Delete",
      "0",
      "Submit",
      trusted ? "Hide keypad" : "Leave this page",
    ];
    function open(el) {
      field = el;
      pad = document.createElement("miruro-keys");
      const r = pad.attachShadow({ mode: "open" });
      r.innerHTML =
        '<style>:host{all:initial;position:fixed;top:0;right:0;bottom:0;width:27vw;z-index:2147483647;background:#101014;color:#f7f7fb;font:500 1.3vw/1.4 Arial,sans-serif;padding:3vw 2vw;box-sizing:border-box}h2{font-size:1.7vw;margin:0 0 .8vw}p{margin:0 0 1vw;color:#c8c6d5;overflow-wrap:anywhere}#typed{font-size:2.4vw;background:#25252c;border-radius:.6vw;padding:.5vw 1vw;margin-bottom:1.2vw}div.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:.7vw}button{font:600 1.4vw Arial,sans-serif;color:inherit;background:#25252c;border:0;border-radius:.6vw;padding:1vw 0}button:last-child{grid-column:1/4}button.on{background:#f7f6ff;color:#100f19;box-shadow:0 0 0 .3vw #b7b0fe}</style><h2>Robot check</h2><p id="ask"></p><p id="who"></p><div id="typed">–</div><div class="grid"></div>';
      one("#ask", r).textContent = question;
      one("#who", r).textContent =
        "Asked by " +
        (location.host || "an unknown page") +
        (trusted
          ? ". Read the question, then enter your answer."
          : ". This is not Miruro or its player, so it may be an ad.");
      const g = one(".grid", r);
      cells = labels.map((name) => {
        const b = document.createElement("button");
        b.textContent = name;
        g.appendChild(b);
        return b;
      });
      cells.forEach((b, i) =>
        b.addEventListener("click", () => {
          move(i);
          press("Enter");
        }),
      );
      document.documentElement.appendChild(pad);
      move(trusted ? 4 : 12);
      tell(true);
    }
    function press(k) {
      if (k === "Left") move(at - 1);
      else if (k === "Right") move(at + 1);
      else if (k === "Up") move(at === 12 ? 10 : at - 3);
      else if (k === "Down") move(at + 3);
      else if (k === "Back") leave();
      else if (k === "Enter") {
        const name = labels[at];
        if (name === "Delete") setValue(field.value.slice(0, -1));
        else if (name === "Submit") submit();
        else if (at === 12) leave();
        else setValue(field.value + name);
      }
    }
    function leave() {
      if (window === top && !trusted) return location.replace(origin + "/");
      closed = field;
      close();
    }
    assistKey = (k) => {
      if (!pad) return false;
      press(k);
      return true;
    };
    addEventListener(
      "keydown",
      (e) => {
        if (!pad || !e.isTrusted) return;
        const k = key(e);
        if (!["Left", "Right", "Up", "Down", "Enter", "Back"].includes(k))
          return;
        e.preventDefault();
        e.stopImmediatePropagation();
        press(k);
      },
      true,
    );
    if (window !== top)
      addEventListener("message", (e) => {
        if (
          e.source === top &&
          e.origin === origin &&
          e.data &&
          e.data.miruroCheckKey
        )
          assistKey(String(e.data.miruroCheckKey));
      });
    setInterval(() => {
      if (pad) {
        if (!field.isConnected || !shown(field)) close();
        return;
      }
      const el = findField();
      if (el && el !== closed) open(el);
    }, 900);
  })();
  if (window !== top) {
    if (!sources.includes(location.origin) || window.__miruroBridge) return;
    window.__miruroBridge = true;
    const born = Date.now(),
      trace = [];
    let connected = false,
      attempt = 0,
      engine = "",
      want = false,
      blocked = false,
      staleSrc = "",
      staleUntil = 0,
      lastTry = 0,
      lastSent = 0,
      lastError = "",
      fatal = false,
      codecs = [],
      raw = false,
      plays = 0,
      presented = -1,
      watched = null,
      display;
    const send = (payload) => {
      payload.attempt = attempt;
      parent.postMessage({ miruroTV: payload }, origin);
    };
    // Kept short and free of URLs so the diagnostics screen is safe to photograph.
    const clean = (s) =>
      String(s == null ? "" : s)
        .replace(/(https?|blob):\S+/g, "<url>")
        .slice(0, 110);
    function log(s) {
      const last = trace[trace.length - 1];
      if (last && last.s === s) last.n++;
      else trace.push({ t: Date.now() - born, s, n: 1 });
      if (trace.length > 60) trace.shift();
    }
    const isVideo = (v) => v && v.tagName === "VIDEO";
    const video = () => one("video"),
      player = () => one("media-player");
    const provider = () => {
      const pl = player();
      return pl && pl.provider ? pl.provider.type : "";
    };
    const nativeHls = () => {
      const v = video() || document.createElement("video");
      return v.canPlayType("application/vnd.apple.mpegurl");
    };
    const stale = () => {
      const v = video();
      return !!(
        staleSrc &&
        v &&
        v.currentSrc === staleSrc &&
        Date.now() < staleUntil
      );
    };
    function markStale() {
      const v = video();
      staleSrc = (v && v.currentSrc) || "";
      staleUntil = Date.now() + 9000;
    }
    // Media events do not bubble, but a capturing listener still sees them.
    for (const name of [
      "loadstart",
      "loadedmetadata",
      "loadeddata",
      "canplay",
      "playing",
      "pause",
      "waiting",
      "stalled",
      "emptied",
      "seeked",
      "ended",
      "encrypted",
    ])
      document.addEventListener(
        name,
        (e) => {
          if (!isVideo(e.target)) return;
          log(name + " rs" + e.target.readyState);
          if (name === "playing") fatal = false;
          if (/loadedmetadata|loadeddata|canplay/.test(name)) kick(true);
          if (/playing|pause|ended|seeked|canplay/.test(name)) report(true);
        },
        true,
      );
    document.addEventListener(
      "error",
      (e) => {
        if (!isVideo(e.target) || !e.target.error) return;
        lastError = clean(
          "media " + e.target.error.code + " " + (e.target.error.message || ""),
        );
        log("ERROR " + lastError);
        report(true);
      },
      true,
    );
    document.addEventListener(
      "hls-error",
      (e) => {
        const d = e.detail || {};
        const text = clean(
          "hls " +
            (d.fatal ? "FATAL " : "") +
            (d.details || d.type || "") +
            (d.response && d.response.code ? " http" + d.response.code : "") +
            (d.error && d.error.message ? " " + d.error.message : ""),
        );
        if (d.fatal || !lastError) lastError = text;
        if (d.fatal) fatal = true;
        log(text);
      },
      true,
    );
    document.addEventListener(
      "provider-change",
      () => setTimeout(() => log("provider " + (provider() || "none")), 0),
      true,
    );
    try {
      const add = MediaSource.prototype.addSourceBuffer;
      MediaSource.prototype.addSourceBuffer = function (type) {
        const short = clean(type).replace(/;?\s*codecs=/, " ");
        try {
          const buffer = add.call(this, type);
          codecs = codecs.concat(short).slice(-2);
          log("buffer " + short);
          buffer.addEventListener("error", () => log("APPEND ERROR " + short));
          return buffer;
        } catch (e) {
          lastError = "buffer " + short + " " + e.name;
          fatal = true;
          log("BUFFER REFUSED " + short + " " + e.name);
          throw e;
        }
      };
    } catch (_) {}
    function skin() {
      if (!display) {
        display = document.createElement("style");
        // Leave the player's captions, subtitle renderer and skip controls intact.
        display.textContent =
          "html,body{background:#000!important}main,strmcx-player,media-player,media-provider,video{background:transparent!important;border-radius:0!important;box-shadow:none!important}media-player,media-provider,video{filter:none!important;transform:none!important}video{object-fit:contain!important}media-controls,.vds-gestures,.vds-controls,.vds-scrim,.vds-buffering-indicator,.strmcx-idle-play,.strmcx-speed-indicator,.vds-announcer,.strmcx-status{display:none!important}html.mtv-started .strmcx-idle-poster,html.mtv-started media-poster{display:none!important}";
      }
      const home = document.head || document.documentElement;
      if (!display.isConnected && home) home.appendChild(display);
      display.disabled = raw;
    }
    function applyEngine() {
      const pl = player();
      if (!pl || !engine || !("preferNativeHLS" in pl)) return;
      const native = engine === "native" && !!nativeHls();
      if (pl.preferNativeHLS === native) return;
      markStale();
      log("engine -> " + (native ? "native" : "web"));
      pl.preferNativeHLS = native;
    }
    // Playing is a goal, not a one-off command. Never wait for buffered data first:
    // a TV decoder may only start loading once play() has been called.
    function kick(now) {
      const v = video();
      if (!want || blocked || !v || !v.paused || v.ended || stale()) return;
      if (!now && Date.now() - lastTry < 1500) return;
      if (now && Date.now() - lastTry < 120) return;
      lastTry = Date.now();
      plays++;
      log("play() rs" + v.readyState);
      let result;
      try {
        result = v.play();
      } catch (e) {
        return log("play threw " + e.name);
      }
      if (result && result.then)
        result.then(
          () => log("play ok"),
          (e) => {
            log("play " + e.name);
            if (e.name === "NotAllowedError" && want) {
              blocked = true;
              send({ blocked: true });
            } else if (e.name !== "AbortError")
              lastError = clean("play " + e.name + " " + e.message);
          },
        );
    }
    // Counts pictures handed to the screen, which decoding alone does not prove.
    function watchFrames() {
      const v = video();
      if (!v || v === watched || !v.requestVideoFrameCallback) return;
      watched = v;
      presented = 0;
      const next = () => {
        if (v !== watched) return;
        presented++;
        v.requestVideoFrameCallback(next);
      };
      v.requestVideoFrameCallback(next);
    }
    function report(force) {
      if (!connected) return;
      watchFrames();
      skin();
      applyEngine();
      kick(false);
      const v = video(),
        now = Date.now();
      if (!force && now - lastSent < (v && !v.paused ? 460 : 900)) return;
      lastSent = now;
      const base = {
        found: !!v,
        provider: provider(),
        lastError,
        fatal,
        codecs,
        plays,
        nativeAvailable: !!nativeHls(),
        jumps: blockedJumps,
        trace: trace.slice(-26),
      };
      if (!v) return send(base);
      const pl = player();
      let frames = -1,
        dropped = 0,
        buffered = 0;
      try {
        const q = v.getVideoPlaybackQuality && v.getVideoPlaybackQuality();
        frames = q ? q.totalVideoFrames : v.webkitDecodedFrameCount;
        dropped = q ? q.droppedVideoFrames : 0;
        for (let n = 0; n < v.buffered.length; n++)
          if (v.buffered.start(n) <= v.currentTime + 0.5)
            buffered = v.buffered.end(n);
      } catch (_) {}
      if (!v.paused && v.currentTime > 0)
        document.documentElement.classList.add("mtv-started");
      send(
        Object.assign(base, {
          time: v.currentTime,
          total: isFinite(v.duration) ? v.duration : 0,
          duration: String(v.duration),
          paused: v.paused,
          ended: v.ended,
          ready: v.readyState,
          network: v.networkState,
          buffering: v.readyState < 3 && !v.paused,
          stale: stale(),
          buffered,
          frames,
          presented,
          dropped,
          width: v.videoWidth,
          height: v.videoHeight,
          box: v.clientWidth + "x" + v.clientHeight,
          volume: v.volume,
          sound:
            typeof v.webkitAudioDecodedByteCount === "number"
              ? v.webkitAudioDecodedByteCount
              : -1,
          muted: v.muted || !v.volume,
          mediaError: v.error ? v.error.code : 0,
          levels:
            pl && pl.qualities ? Array.from(pl.qualities, (q) => q.height) : [],
          cc: !!one("media-caption-button:not([aria-disabled=true])"),
        }),
      );
    }
    addEventListener("message", (e) => {
      if (
        e.source !== parent ||
        e.origin !== origin ||
        !e.data ||
        !e.data.tvCommand
      )
        return;
      const msg = e.data,
        c = msg.tvCommand;
      if (c === "hello") {
        if (msg.attempt !== attempt) {
          attempt = msg.attempt;
          lastError = "";
          fatal = false;
          blocked = false;
          lastTry = 0;
          log("attempt " + attempt + " " + msg.engine);
        }
        engine = msg.engine;
        want = !!msg.want;
        connected = true;
        skin();
        applyEngine();
        send({ bridge: true });
        report(true);
        return;
      }
      if (!connected || msg.attempt !== attempt) return;
      const v = video(),
        pl = player();
      if (c === "Play") {
        want = true;
        blocked = false;
        kick(true);
      } else if (c === "Pause") {
        want = false;
        if (v) v.pause();
      } else if (c === "leave") {
        // The parent is about to load another source into this same frame.
        want = false;
        markStale();
        if (v) v.pause();
        return;
      } else if (c === "raw") {
        raw = !raw;
        skin();
      } else if (!v) {
        return;
      } else if (c === "seek" && Number.isFinite(msg.time)) {
        v.currentTime = Math.min(v.duration || Infinity, Math.max(0, msg.time));
      } else if (c === "cc") {
        const toggle = one("media-caption-button:not([aria-disabled=true])");
        if (toggle) toggle.click();
        else {
          const tracks = Array.from(v.textTracks).filter((t) =>
            /subtitles|captions/.test(t.kind),
          );
          if (!tracks.length)
            return send({ text: "No switchable captions on this server" });
          const idx = tracks.findIndex((t) => t.mode === "showing") + 1;
          tracks.forEach(
            (t, i) => (t.mode = i === idx ? "showing" : "disabled"),
          );
          send({
            text: tracks[idx]
              ? tracks[idx].label || "Captions on"
              : "Captions off",
          });
        }
      } else if (c === "quality" && pl && pl.qualities) {
        if (msg.time === -1) pl.qualities.autoSelect();
        else if (pl.qualities[msg.time]) pl.qualities[msg.time].selected = true;
      } else if (c === "sound") {
        v.muted = false;
        if (v.volume === 0) v.volume = 1;
      }
      report(true);
    });
    setInterval(() => report(false), 450);
    addEventListener(
      "keydown",
      (e) => {
        if (!connected || !e.isTrusted || !keys[e.keyCode]) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        // The parent focuses this frame when playback needs a real button press.
        if (blocked && ["Enter", "Play", "Toggle"].includes(key(e))) {
          blocked = false;
          want = true;
          kick(true);
          return send({ gesture: true });
        }
        if (!e.repeat || [37, 38, 39, 40].includes(e.keyCode))
          send({ key: key(e) });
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
  if (location.hash === "#mtv-return") {
    // An ad pulled us away. Go back to the episode, but not in an endless loop.
    const last = get("inPlayer", "", sessionStorage),
      times = get("returns", [], sessionStorage).filter(
        (t) => Date.now() - t < 120000,
      );
    history.replaceState(history.state, "", location.pathname);
    if (/^\/watch\//.test(last) && times.length < 3) {
      put("returns", times.concat(Date.now()), sessionStorage);
      location.replace(last);
      return;
    }
  }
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
    put("inPlayer", null, sessionStorage);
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
        if (
          one("#player-container strmcx-embed,#player-container iframe") ||
          trigger("Server")
        )
          return done();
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
                document.documentElement.classList.remove("mtv-browse");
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
      btn("Home", home, mode === "home" ? "activeTab" : ""),
      btn("Search", keyboard, "findLink"),
      btn("Browse", browse),
      btn("My List", library, mode === "library" ? "activeTab" : ""),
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
        (it.cls === "findLink"
          ? icon("search") + "Search anime"
          : it.label === "Details"
            ? icon("info") + "Details"
            : it.label.startsWith("▶")
              ? icon("play") + esc(it.label.slice(1).trim())
              : esc(it.label)) +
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
      (a.cover
        ? '<img decoding="async" ' +
          (mode === "home" && (r > 2 || c > 7) ? "data-photo" : "src") +
          '="' +
          esc(a.cover) +
          '"' +
          (mode !== "keyboard" && mode !== "home" ? ' loading="lazy"' : "") +
          ">"
        : "") +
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
      (heading
        ? "<h2>" +
          esc(heading) +
          (mode === "home" ? "<span>1 / " + items.length + "</span>" : "") +
          "</h2>"
        : "") +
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
  let previewTimer, homeLayout;
  function measureHome() {
    const shelves = one(".shelves", main),
      preview = one("#preview", main);
    if (!shelves || !preview) return null;
    const layout = { shelves, preview, width: innerWidth };
    for (const button of all("[data-r][data-c]", main)) {
      const r = +button.dataset.r,
        c = +button.dataset.c,
        it = rows[r][c];
      const track = button.parentNode,
        section = track.parentNode;
      if (!track._geom || track._geom.viewport !== innerWidth) {
        const last = track.lastElementChild;
        track._geom = {
          viewport: innerWidth,
          width: track.clientWidth,
          end: last.offsetLeft + last.offsetWidth,
        };
        section._top = section.parentNode === shelves ? section.offsetTop : 0;
        section._count = one("h2 span", section);
        section._heading = txt(one("h2", section)).split("1 /")[0].trim();
        section._photos = Array.from(track.children, (child) =>
          one("img[data-photo]", child),
        );
      }
      it.node = button;
      button._box = {
        geom: track._geom,
        left: button.offsetLeft,
        width: button.offsetWidth,
      };
    }
    return layout;
  }
  function homePreview(item, section) {
    const { shelves, preview } = homeLayout;
    const offset = section._top;
    if (section._count) {
      assign(section._count, x + 1 + " / " + rows[y].length);
      const photos = section._photos;
      for (
        let i = Math.max(0, x - 3);
        i < Math.min(photos.length, x + 8);
        i++
      ) {
        const photo = photos[i];
        if (photo) {
          photo.src = photo.dataset.photo;
          photo.removeAttribute("data-photo");
          photos[i] = null;
        }
      }
    }
    if (shelves._shift !== offset) {
      shelves._shift = offset;
      shelves.style.transform = "translate3d(0," + -offset + "px,0)";
    }
    clearTimeout(previewTimer);
    if (!item.a) {
      preview.classList.remove("visible");
      return;
    }
    const previewIndex = x;
    previewTimer = setTimeout(
      () => {
        if (mode !== "home" || loading || previewIndex !== x) return;
        const a = item.a,
          src = a.banner || a.cover;
        const heading = section._heading;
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
        preview.innerHTML =
          '<div class="scene">' +
          (src ? '<img decoding="async" src="' + esc(src) + '">' : "") +
          title +
          "</div>";
        preview.classList.add("visible");
      },
      reduceMotion ? 0 : 145,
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
    const it = rows[y][x];
    const b =
      it.node && it.node.isConnected
        ? it.node
        : (it.node = one('[data-r="' + y + '"][data-c="' + x + '"]', root));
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
    if (homeLayout && innerWidth !== homeLayout.width)
      homeLayout = measureHome();
    const episodeLabel = mode === "player" && one("#episodeLabel", root);
    if (episodeLabel)
      episodeLabel.textContent = item.episodeTitle || "Episodes";
    const selection = !homeLayout && one("#selectedTitle", root);
    if (selection) {
      const hasTitle = !!item.a && (mode !== "home" || !one("#preview", root));
      selection.textContent = hasTitle ? item.a.title : "";
      selection.classList.toggle("visible", hasTitle);
      selection.parentNode.classList.toggle("showTitle", hasTitle);
    }
    // Keep the next card visible at the right edge of a long row.
    // Poster widths stay fixed across focus changes. Reuse the measured row geometry.
    let geom = t._geom;
    if (!geom || geom.viewport !== innerWidth) {
      geom = t._geom = {
        viewport: innerWidth,
        width: t.clientWidth,
        end: t.lastElementChild.offsetLeft + t.lastElementChild.offsetWidth,
      };
    }
    if (!b._box || b._box.geom !== geom)
      b._box = { geom, left: b.offsetLeft, width: b.offsetWidth };
    const width = geom.width,
      left = b._box.left,
      right = left + b._box.width;
    let shift = t._shift || 0;
    if (item.a || right > shift + width || left < shift || x === 0) {
      const max = Math.max(0, geom.end - width);
      shift = Math.max(0, Math.min(max, left - width * 0.32));
      if (shift !== (t._shift || 0)) {
        t._shift = shift;
        t.style.transform = shift ? "translate3d(" + -shift + "px,0,0)" : "";
      }
    }
    if (homeLayout) {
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
    homeLayout = mode === "home" ? measureHome() : null;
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
      '<div class="copy"' +
      (/^#[a-f0-9]{6}$/i.test(a.accent)
        ? ' style="--accent:' + a.accent + '"'
        : "") +
      "><label>" +
      (a.facts || a.meta.split("•"))
        .map((t) => "<span>" + esc(t.trim()) + "</span>")
        .join("") +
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
        accent: (one('[class*="_title_"]', slide) || slide).style
          .getPropertyValue("--home-carousel-title-color")
          .trim(),
        facts: all('[class*="_fact_"]', slide).map((el) =>
          el.getAttribute("aria-label")
            ? txt(el) + " episodes"
            : /^\d+$/.test(txt(el))
              ? "★ " + txt(el) + "%"
              : txt(el),
        ),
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
    frameOrigin,
    status = {},
    ep,
    audio,
    hideTimer,
    lastStore = 0,
    initialized = false,
    wantsPlay = false,
    basicMode = false,
    connected = false,
    frameTime = 0,
    seekTimer,
    seekTo = null,
    resumeAt = 0,
    lastProgress = 0,
    lastSign = 0,
    signature = "",
    advances = 0,
    stalled = false,
    nudged = false,
    blocked = false,
    checkFrom = "",
    checkFrame = null,
    switching = false,
    errorSince = 0,
    previousTime = 0,
    loadedMenu = "",
    lastIcon = "",
    attempt = 0,
    attempts = [],
    tried = [],
    manualServer = false,
    siteError = "",
    siteEvents = 0,
    helloCount = 0,
    frameCount = 0,
    foreignFrame = "",
    engine = "web";
  // The site renders these menus as <select> on some browsers and as custom
  // comboboxes on others, including Samsung TVs. Support both.
  const trigger = (label) =>
    one('select[aria-label="' + label + '"]') ||
    one('[role="combobox"][aria-label="' + label + '"]');
  const isSelect = (el) => !!el && el.tagName === "SELECT";
  const leaves = (el) =>
    all("*", el)
      .filter((n) => !n.children.length && !n.closest("svg"))
      .map(txt)
      .filter(Boolean);
  const tidy = (parts) => parts.filter((s) => !/^dl$/i.test(s)).join(" · ");
  const pickers = { Language: [], Server: [] };
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let pickerQueue = Promise.resolve();
  function currentName(label) {
    const el = trigger(label);
    if (!el) return "";
    if (isSelect(el))
      return el.selectedIndex >= 0
        ? tidy(txt(el.options[el.selectedIndex]).split(/\s*·\s*/))
        : "";
    const known = pickers[label].find((o) => o.current),
      name = leaves(el)[0] || txt(el);
    return known && known.name.split(" · ")[0] === name ? known.name : name;
  }
  const serverName = () => currentName("Server") || "Default";
  function listFor(el) {
    if (el.getAttribute("aria-expanded") !== "true") return null;
    return (
      document.getElementById(
        el.getAttribute("aria-controls") || el.id + "-list",
      ) || document.getElementById(el.id + "-list")
    );
  }
  async function openList(el) {
    if (el.getAttribute("aria-expanded") !== "true") tap(el);
    for (let i = 0; i < 30; i++) {
      const list = listFor(el);
      if (list && one('[role="option"]', list))
        return all('[role="option"]', list);
      await pause(50);
    }
    return null;
  }
  const usable = (el) =>
    !el.disabled && el.getAttribute("aria-disabled") !== "true";
  // React listens inside <body>. Stopping there hides our click from page-wide
  // listeners that treat any click as a cue to open an ad.
  function tap(el) {
    const stop = (e) => e.stopPropagation();
    document.body.addEventListener("click", stop, { once: true });
    el.click();
    document.body.removeEventListener("click", stop);
  }
  function queuePicker(job) {
    pickerQueue = pickerQueue.then(job).catch(() => null);
    return pickerQueue;
  }
  function readPicker(label) {
    return queuePicker(async () => {
      const el = trigger(label);
      if (!el) return (pickers[label] = []);
      if (isSelect(el))
        return (pickers[label] = Array.from(el.options)
          .map((o, index) => ({
            index,
            name: tidy(txt(o).split(/\s*·\s*/)),
            current: el.selectedIndex === index,
            on: !o.disabled,
          }))
          .filter((o) => o.on));
      const options = await openList(el);
      if (!options) return pickers[label];
      pickers[label] = options
        .map((o, index) => ({
          index,
          name: tidy(leaves(o)) || txt(o),
          current: o.getAttribute("aria-selected") === "true",
          on: usable(o),
        }))
        .filter((o) => o.on);
      if (el.getAttribute("aria-expanded") === "true") tap(el);
      return pickers[label];
    });
  }
  function choose(label, option) {
    return queuePicker(async () => {
      const el = trigger(label);
      if (!el) return false;
      if (isSelect(el)) {
        if (!el.options[option.index]) return false;
        el.selectedIndex = option.index;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        const options = await openList(el);
        const hit =
          options &&
          (options.find(
            (o, i) => i === option.index && tidy(leaves(o)) === option.name,
          ) ||
            options.find((o) => tidy(leaves(o)) === option.name));
        if (!hit || !usable(hit)) {
          if (el.getAttribute("aria-expanded") === "true") tap(el);
          return false;
        }
        tap(hit);
      }
      pickers[label].forEach((o) => (o.current = o.index === option.index));
      return true;
    });
  }
  let reading = false;
  async function refreshPickers() {
    reading = true;
    await readPicker("Language");
    await readPicker("Server");
    reading = false;
    if (panel === "sources" && menuSignature() !== loadedMenu) {
      const r = y,
        c = x,
        first = !loadedMenu.includes("|");
      controls();
      if (!first) focus(Math.min(r, rows.length - 1), c);
    }
  }
  // Two ways to reach the player: our bridge inside its frame, and the public
  // methods of the site's own <strmcx-embed> element when the bridge is absent.
  const siteEmbed = () => {
    const el = one("#player-container strmcx-embed");
    return el && typeof el.play === "function" ? el : null;
  };
  function command(tvCommand, time) {
    if (frame && frameOrigin && (connected || tvCommand === "hello")) {
      frame.postMessage(
        { tvCommand, time, engine, attempt, want: wantsPlay },
        frameOrigin,
      );
      return;
    }
    const site = basicMode && siteEmbed();
    if (!site) return;
    try {
      if (tvCommand === "Play") site.play();
      else if (tvCommand === "Pause" || tvCommand === "leave") site.pause();
      else if (tvCommand === "seek") site.seek(time);
      else if (tvCommand === "cc") site.toggleCaptions();
      else if (tvCommand === "sound") site.setMuted(false);
    } catch (_) {}
  }
  function setWant(on) {
    wantsPlay = on;
    lastProgress = lastSign = Date.now();
    command(on ? "Play" : "Pause");
    if (on && blocked) focusPlayer();
  }
  function focusPlayer() {
    if (activeFrame)
      try {
        activeFrame.focus();
      } catch (_) {}
  }
  function fmt(n) {
    n = Math.max(0, Math.floor(n || 0));
    return (
      (n >= 3600
        ? Math.floor(n / 3600) +
          ":" +
          ("0" + Math.floor((n % 3600) / 60)).slice(-2)
        : Math.floor(n / 60)) +
      ":" +
      ("0" + (n % 60)).slice(-2)
    );
  }
  const icons = {
    search: '<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7v.5"/>',
    play: '<path fill="currentColor" stroke="none" d="M6 3.5v17l14-8.5z"/>',
    pause: '<path stroke-width="4" d="M7 4v16M17 4v16"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/>',
    settings:
      '<path d="M3 7h4m5 0h9M3 17h10m5 0h3"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
    sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9q3 3 0 6M19 6q6 6 0 12"/>',
    mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6l-6 6"/>',
    prev: '<path d="M10 5l-7 7 7 7M21 5l-7 7 7 7"/>',
    next: '<path d="M3 5l7 7-7 7m11-14l7 7-7 7"/>',
  };
  function icon(name) {
    return (
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      icons[name] +
      "</svg>"
    );
  }
  const assign = (el, value) => {
    if (el && el.textContent !== value) el.textContent = value;
  };
  function hud() {
    if (panel || checkFrom) return;
    const h = one("#hud", root);
    if (!h) return;
    h.hidden = false;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (seekTo === null && (playing || !wantsPlay)) h.hidden = true;
    }, 3900);
    updateHUD();
  }
  function trackName() {
    const el = one('button[data-episode-number="' + CSS.escape(ep) + '"]');
    return el && el.title ? el.title.replace(/^EP\s*[\d.]+\s*:?\s*/i, "") : "";
  }
  function stateCode() {
    const s = status;
    return (
      BUILD +
      (engine === "native" ? " tv" : " web") +
      " r" +
      (s.ready === undefined ? "?" : s.ready) +
      (s.paused === false ? " run" : " idle") +
      " t" +
      (s.time || 0).toFixed(1) +
      " b" +
      Math.round(s.buffered || 0) +
      " f" +
      (s.frames === undefined ? "?" : s.frames) +
      "/" +
      (s.presented === undefined ? "?" : s.presented) +
      (s.lastError ? " E" : "")
    );
  }
  function updateHUD() {
    if (panel || one("#hud", root).hidden) return;
    const at = seekTo !== null ? seekTo : status.time || 0,
      total = status.total || 0,
      ratio = total ? Math.max(0, Math.min(1, at / total)) : 0;
    const bar = one("#bar", root);
    bar.style.transform = "scaleX(" + ratio + ")";
    one("#buffer", root).style.transform =
      "scaleX(" +
      (total ? Math.min(1, (status.buffered || 0) / total) : 0) +
      ")";
    const thumb = one("#thumb", root);
    thumb.style.left = 100 * ratio + "%";
    const bubble = one("#target", root);
    bubble.hidden = seekTo === null;
    if (!bubble.hidden) {
      assign(bubble, fmt(seekTo));
      bubble.style.left = Math.max(4, Math.min(96, ratio * 100)) + "%";
    }
    assign(
      one("#clock", root),
      fmt(at) + "  /  " + (total ? fmt(total) : "–:––"),
    );
    const paused = status.paused !== false;
    const transportIcon = paused ? "play" : "pause";
    if (transportIcon !== lastIcon) {
      one("#playGlyph", root).innerHTML = icon(transportIcon);
      lastIcon = transportIcon;
    }
    assign(
      one("#playState", root),
      seekTo !== null
        ? "Seeking"
        : stalled
          ? "Playback stalled"
          : blocked
            ? "Press OK to start"
            : switching
              ? "Changing server…"
              : !playing && wantsPlay
                ? "Starting…"
                : status.buffering
                  ? "Buffering…"
                  : paused
                    ? "Play"
                    : "Pause",
    );
    assign(
      one("#mediaInfo", root),
      [
        serverName(),
        audio.toUpperCase(),
        status.height ? status.height + "p" : "",
        status.muted ? "Muted" : "",
        // Readable in a photo of a stuck screen, without opening any menu.
        !playing && wantsPlay && Date.now() - frameTime > 5000
          ? stateCode()
          : "",
      ]
        .filter(Boolean)
        .join("   ·   "),
    );
    const title = trackName();
    assign(one("#episodeTitle", root), "E" + ep + (title ? "   " + title : ""));
  }
  function record() {
    if (
      !activeItem ||
      !status.total ||
      status.time < 2 ||
      stalled ||
      Math.abs(status.time - previousTime) < 1
    )
      return;
    previousTime = status.time;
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
    record();
    put("playNext", true, sessionStorage);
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
    const nodes = episodeNodes(),
      i = nodes.findIndex((el) => el.dataset.episodeNumber === ep);
    if (i >= 0 && nodes[i + dir])
      return change(nodes[i + dir].dataset.episodeNumber);
    const ranges = all('select[class*="interval"] option'),
      end =
        ranges.length &&
        Number(
          txt(ranges[ranges.length - 1])
            .split("-")
            .pop(),
        );
    if (+ep + dir >= 1 && +ep + dir <= end) return change(+ep + dir);
    notice("No available episode in that direction");
  }
  function closePanel() {
    panel = false;
    rows = [];
    one("#panel", root).innerHTML = "";
    hud();
  }
  function resetPlayback() {
    frameTime = lastProgress = lastSign = Date.now();
    stalled = nudged = blocked = false;
    signature = "";
    advances = errorSince = 0;
    initialized = playing = connected = basicMode = false;
    asked = false;
    status = {};
    previousTime = 0;
    nextHello = 0;
    clearTimeout(seekTimer);
    seekTo = null;
  }
  const engineLabel = (name) =>
    name === "native" ? "TV decoder" : "Web player";
  function engineOrder() {
    const first =
      prefs.mode === "web" || prefs.mode === "native"
        ? prefs.mode
        : prefs.works || "web";
    return first === "web" ? ["web", "native"] : ["native", "web"];
  }
  function note(result) {
    const last = attempts[attempts.length - 1];
    if (!last || last.done) return;
    last.result = result;
    last.server = serverName();
    last.done = true;
    last.took = Math.round((Date.now() - last.at) / 1000);
    last.provider = status.provider || "";
    put("attempts", attempts.slice(-8), sessionStorage);
  }
  // Every start gets a number. The frame echoes it, so a late reply from an
  // earlier start can never be mistaken for the current one.
  function begin(next) {
    note("replaced");
    attempt++;
    engine = next;
    resetPlayback();
    attempts = attempts
      .concat({
        at: Date.now(),
        server: serverName(),
        audio,
        ep,
        engine,
        result: "running",
      })
      .slice(-8);
    if (panel === "diagnostics") diagnostics();
  }
  async function fail(reason) {
    if (stalled || switching || loading) return;
    note(reason);
    if (status.time > 5) resumeAt = status.time;
    const order = engineOrder(),
      used = attempts.filter((a) => a.run === runId).map((a) => a.engine),
      next = order.find((name) => !used.includes(name));
    if (next && (next === "web" || status.nativeAvailable) && connected) {
      notice(reason + "   ·   Trying " + engineLabel(next).toLowerCase());
      start(next);
      return;
    }
    if (!manualServer && tried.length < 2) {
      switching = true;
      const list = await readPicker("Server");
      const current = list && list.find((o) => o.current);
      if (current && !tried.includes(current.name)) tried.push(current.name);
      const option = list && list.find((o) => !tried.includes(o.name));
      switching = false;
      if (option) {
        notice(reason + "   ·   Trying server " + option.name);
        return selectSource("Server", option, true);
      }
    }
    stalled = true;
    wantsPlay = false;
    command("Pause");
    showDiagnostics();
    one("#toast", root).hidden = true;
    refreshPickers();
  }
  let lastCheck = "",
    asked = false,
    playingSince = 0,
    runId = 0,
    playing = false;
  function start(name) {
    begin(name);
    attempts[attempts.length - 1].run = runId;
  }
  function startRun() {
    runId++;
    siteError = "";
    start(engineOrder()[0]);
  }
  async function selectSource(label, option, automatic) {
    if (switching) return;
    if (option.current && !automatic) return closePanel();
    if (!automatic) {
      record();
      if (label === "Server") manualServer = true;
      else {
        manualServer = false;
        tried = [];
      }
    }
    if (status.time > 5) resumeAt = status.time;
    switching = true;
    command("leave");
    if (panel) closePanel();
    if (!automatic)
      notice(
        (label === "Language" ? "Audio   ·   " : "Server   ·   ") + option.name,
      );
    const ok = await choose(label, option);
    if (label === "Language" && ok) {
      audio = /dub/i.test(option.name) ? "dub" : "sub";
      pickers.Server = [];
    }
    switching = false;
    wantsPlay = true;
    startRun();
    if (!ok) notice("Miruro did not accept that choice");
  }
  function sourceButtons(label) {
    return pickers[label].map((o) =>
      btn(
        (o.current ? "✓  " : "") + o.name,
        () => selectSource(label, o),
        o.current ? "current" : "",
      ),
    );
  }
  function mediaSummary() {
    if (basicMode) return "Site player API   ·   no picture data";
    if (blocked) return "Waiting for a button press";
    if (!connected) return "Connecting to player…";
    if (!status.found) return "Waiting for video…";
    return [
      status.provider === "video"
        ? "TV decoder"
        : status.provider === "hls"
          ? "Web player"
          : "Site player",
      status.height ? status.width + " × " + status.height : "",
      status.frames >= 0 ? status.frames + " frames" : "",
      status.muted
        ? "Muted"
        : status.sound > 0
          ? "Audio decoded"
          : status.sound === 0
            ? "Waiting for audio"
            : "",
      status.mediaError
        ? "Media error " + status.mediaError
        : stalled
          ? "Stalled"
          : !playing
            ? "Starting"
            : status.paused
              ? "Paused"
              : status.buffering
                ? "Buffering"
                : "",
    ]
      .filter(Boolean)
      .join("   ·   ");
  }
  let device;
  function deviceInfo() {
    if (device) return device;
    const ua = navigator.userAgent,
      grab = (re) => (ua.match(re) || [])[1] || "?",
      v = document.createElement("video"),
      ok = (type) => {
        try {
          return MediaSource.isTypeSupported(type) ? "yes" : "NO";
        } catch (_) {
          return "none";
        }
      };
    device =
      "Tizen " +
      grab(/Tizen ([\d.]+)/) +
      "   Engine " +
      grab(/(?:Chrome\/|Gecko\)\s*)(\d+[\d.]*)/) +
      "   Screen " +
      innerWidth +
      "x" +
      innerHeight +
      " @" +
      devicePixelRatio +
      "\nMSE h264 " +
      ok('video/mp4; codecs="avc1.640032"') +
      "   aac " +
      ok('audio/mp4; codecs="mp4a.40.2"') +
      "   hevc " +
      ok('video/mp4; codecs="hvc1.1.6.L120.90"') +
      "   native HLS " +
      (v.canPlayType("application/vnd.apple.mpegurl") || "no");
    return device;
  }
  function diagnostics() {
    const line = one("#diagnostics", root);
    if (line)
      assign(
        line,
        mediaSummary() + (panel === "picture" ? "   ·   " + stateCode() : ""),
      );
    const left = one("#diagLeft", root),
      right = one("#diagRight", root);
    if (!left || !right) return;
    const n = (v, d = 1) => (typeof v === "number" ? v.toFixed(d) : "?");
    const s = status;
    assign(
      left,
      [
        "Miruro TV " + BUILD + "   " + new Date().toLocaleTimeString(),
        deviceInfo(),
        "",
        "PAGE   ep " + ep + " " + audio + "   server " + serverName(),
        "menus  audio " +
          (trigger("Language") ? trigger("Language").tagName : "MISSING") +
          " " +
          pickers.Language.length +
          "   server " +
          (trigger("Server") ? trigger("Server").tagName : "MISSING") +
          " " +
          pickers.Server.length,
        "frame  " +
          (frameOrigin
            ? frameOrigin.replace("https://", "")
            : foreignFrame || "NONE") +
          "   seen " +
          frameCount +
          "   hello " +
          helloCount +
          "   bridge " +
          (connected ? "YES" : "NO"),
        "site   api " +
          (siteEmbed() ? "yes" : "no") +
          "   events " +
          siteEvents +
          "   ads blocked " +
          (blockedJumps + (s.jumps || 0)) +
          (lastCheck ? "   robot check " + lastCheck : "") +
          (siteError ? "\n       " + siteError : ""),
        "",
        "VIDEO  " +
          (s.found ? "found" : "NOT FOUND") +
          "   provider " +
          (s.provider || "-") +
          "   " +
          (blocked ? "NEEDS OK PRESS" : s.stale ? "old source" : ""),
        "state  ready " +
          (s.ready === undefined ? "?" : s.ready) +
          "  net " +
          (s.network === undefined ? "?" : s.network) +
          "  " +
          (s.paused === false ? "PLAYING" : "paused") +
          "  plays " +
          (s.plays || 0),
        "time   " +
          n(s.time) +
          " / " +
          (s.duration || "?") +
          "   buffered " +
          n(s.buffered),
        "image  " +
          (s.width || 0) +
          "x" +
          (s.height || 0) +
          " in " +
          (s.box || "?") +
          "   frames " +
          (s.frames === undefined ? "?" : s.frames) +
          "   shown " +
          (s.presented === undefined ? "?" : s.presented) +
          "   dropped " +
          (s.dropped || 0),
        "sound  bytes " +
          (s.sound === undefined ? "?" : s.sound) +
          "   volume " +
          (s.volume === undefined ? "?" : s.volume) +
          (s.muted ? "   MUTED" : ""),
        "codecs " + ((s.codecs || []).join(" + ") || "-"),
        "error  " +
          (s.lastError || (s.mediaError ? "media " + s.mediaError : "none")),
        "",
        "ATTEMPTS",
      ]
        .concat(
          attempts
            .slice(-6)
            .map(
              (a) =>
                (a.engine === "native" ? "tv  " : "web ") +
                a.audio +
                "  " +
                a.server +
                "  →  " +
                a.result +
                (a.provider ? " [" + a.provider + "]" : "") +
                (a.took ? " " + a.took + "s" : ""),
            ),
        )
        .join("\n"),
    );
    assign(
      right,
      "PLAYER EVENTS\n" +
        ((s.trace || [])
          .map(
            (e) =>
              (e.t / 1000).toFixed(1).padStart(6) +
              "  " +
              e.s +
              (e.n > 1 ? "  x" + e.n : ""),
          )
          .join("\n") || "No data from the player frame"),
    );
  }
  function showDiagnostics() {
    panel = "diagnostics";
    rows = [];
    columns = [];
    lastButton = null;
    one("#hud", root).hidden = true;
    one("#panel", root).innerHTML =
      '<div class="tray diag">' +
      row([
        btn("Try again", () => {
          closePanel();
          wantsPlay = true;
          startRun();
        }),
        btn("Audio & servers", () => {
          controls();
          refreshPickers();
        }),
        btn("Site controls", () => command("raw")),
        btn("Reload page", () => change(ep)),
        btn("Close", () => closePanel()),
      ]) +
      '<div class="diagText"><pre id="diagLeft"></pre><pre id="diagRight"></pre></div></div>';
    diagnostics();
    focus(0, 0);
  }
  function controls(episodes = false) {
    panel = episodes ? "episodes" : "sources";
    rows = [];
    columns = [];
    lastButton = null;
    one("#hud", root).hidden = true;
    const top =
      '<div class="tray"><div class="trayHead"><h2>' +
      (episodes ? "Episodes" : "Playback") +
      "</h2><span>" +
      esc(activeItem.title) +
      " &nbsp; / &nbsp; E" +
      esc(ep) +
      "</span></div>";
    if (!episodes) {
      const languages = sourceButtons("Language"),
        servers = sourceButtons("Server");
      if (!languages.length)
        languages.push(btn(audio.toUpperCase(), () => refreshPickers()));
      if (!servers.length)
        servers.push(
          btn(trigger("Server") ? serverName() : "Reload page", () =>
            trigger("Server") ? refreshPickers() : change(ep),
          ),
        );
      const actions = [
        btn("Episodes", () => controls(true)),
        btn("Captions", () => {
          command("cc");
          closePanel();
        }),
        btn("Auto next  " + (prefs.next ? "On" : "Off"), () => {
          prefs.next = !prefs.next;
          put("prefs", prefs);
          controls();
          focus(rows.length - 1, 2);
        }),
        btn("Restart", () => {
          closePanel();
          command("seek", 0);
          setWant(true);
        }),
        btn("Reload", () => change(ep)),
        btn("Diagnostics", () => showDiagnostics()),
      ];
      if (status.muted)
        actions.push(
          btn("Unmute player", () => {
            command("sound");
            closePanel();
          }),
        );
      const selectedMode = prefs.mode || "auto";
      const engines = [
        ["auto", "Auto"],
        ["web", engineLabel("web")],
        ["native", engineLabel("native")],
      ].map(([name, label]) =>
        btn(
          label,
          () => setEngine(name),
          name === selectedMode ? "current" : "",
        ),
      );
      if (status.levels && status.levels.length > 1) {
        engines.push(
          btn("Auto quality", () => {
            command("quality", -1);
            closePanel();
          }),
        );
        status.levels.forEach((h, i) => {
          if (h)
            engines.push(
              btn(h + "p", () => {
                command("quality", i);
                closePanel();
              }),
            );
        });
      }
      one("#panel", root).innerHTML =
        top +
        row(languages, "Audio") +
        row(servers, "Server") +
        row(engines, "Playback mode") +
        row(actions, "", "tools") +
        '<div id="diagnostics"></div></div>';
      loadedMenu = menuSignature();
      diagnostics();
      focus(
        1,
        Math.max(
          0,
          servers.findIndex((b) => b.cls === "current"),
        ),
      );
      return;
    }
    const nodes = episodeNodes(),
      index = nodes.findIndex((el) => el.dataset.episodeNumber === ep);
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
                  if (panel === "episodes") {
                    controls(true);
                    focus(2, 0);
                  }
                }, 200);
              },
              opt.selected ? "current" : "",
            ),
          )
        : [];
    const lines = grid(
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
      top +
      row([
        btn("Previous", () => step(-1)),
        btn("Next episode", () => step(1)),
        btn("Audio & servers", () => {
          controls();
          refreshPickers();
        }),
      ]) +
      row(ranges) +
      '<h2 id="episodeLabel">Episodes</h2><div class="scroll">' +
      lines.map((l) => row(l)).join("") +
      "</div></div>";
    focus(
      index >= 0 ? (ranges.length ? 2 : 1) + Math.floor(index / 10) : 0,
      index >= 0 ? index % 10 : 1,
    );
  }
  // A TV can run the video clock with nothing on screen, and its frame counters
  // cannot be trusted either way. Ask the viewer once for each playback mode.
  const isTV = /tizen|smart-tv/i.test(navigator.userAgent);
  function askPicture() {
    const mode_ = engine;
    asked = true;
    panel = "picture";
    rows = [];
    columns = [];
    lastButton = null;
    one("#hud", root).hidden = true;
    one("#panel", root).innerHTML =
      '<div class="tray"><div class="trayHead"><h2>Can you see and hear the video?</h2><span>' +
      esc(engineLabel(mode_)) +
      "</span></div>" +
      row([
        btn("Yes, it works", () => {
          prefs.seen = Object.assign({}, prefs.seen, { [mode_]: true });
          prefs.works = mode_;
          put("prefs", prefs);
          closePanel();
        }),
        btn("No picture", () => rejectPicture("No picture")),
        btn("No sound", () => rejectPicture("No sound")),
      ]) +
      '<div id="diagnostics"></div></div>';
    diagnostics();
    focus(0, 0);
  }
  function rejectPicture(reason) {
    const last = attempts[attempts.length - 1];
    if (last) last.done = false;
    if (prefs.works === engine) {
      delete prefs.works;
      put("prefs", prefs);
    }
    reason += " (" + stateCode() + ")";
    closePanel();
    fail(reason);
  }
  function menuSignature() {
    return (
      ["Language", "Server"]
        .map((label) =>
          pickers[label].map((o) => o.name + (o.current ? "*" : "")).join("|"),
        )
        .join("/") +
      ":" +
      (status.levels || []).join(",")
    );
  }
  function setEngine(next) {
    prefs.mode = next;
    put("prefs", prefs);
    closePanel();
    const target = engineOrder()[0];
    if (target === engine && playing) return;
    if (status.time > 5) resumeAt = status.time;
    wantsPlay = true;
    startRun();
    notice(next === "auto" ? "Playback mode   ·   Auto" : engineLabel(next));
  }
  let currentElement,
    activeFrame,
    nextHello = 0;
  function findFrame() {
    const box = one("#player-container");
    const el = box && one("strmcx-embed, iframe", box);
    if (!el) return null;
    if (el !== currentElement) {
      if (currentElement) currentElement.removeAttribute("data-tv-video");
      currentElement = el;
      for (
        let p = el.parentElement;
        p && p !== document.documentElement;
        p = p.parentElement
      )
        p.setAttribute("data-tv-wrap", "");
      el.setAttribute("data-tv-video", "");
    }
    const iframe =
      el.tagName === "IFRAME"
        ? el
        : el.shadowRoot && one("iframe", el.shadowRoot);
    if (!iframe) return null;
    if (iframe !== activeFrame) {
      activeFrame = iframe;
      frameCount++;
      iframe.style.cssText +=
        ";background:transparent!important;border:0!important;width:100%!important;height:100%!important;transform:none!important";
      iframe.addEventListener("load", () => {
        if (iframe === activeFrame) {
          connected = false;
          nextHello = 0;
          if (checkFrom) endCheck("");
        }
      });
    }
    return iframe;
  }
  function connect() {
    if (loading) return;
    const now = Date.now();
    const iframe = findFrame();
    if (iframe && iframe.contentWindow) {
      let dest = "";
      try {
        dest = new URL(iframe.src || "about:blank", location.href).origin;
      } catch (_) {}
      if (sources.includes(dest)) {
        foreignFrame = "";
        if (frame !== iframe.contentWindow || frameOrigin !== dest) {
          frame = iframe.contentWindow;
          frameOrigin = dest;
          connected = false;
          frameTime = lastSign = now;
          nextHello = 0;
        }
        if (!connected && !switching && now >= nextHello) {
          helloCount++;
          command("hello");
          nextHello = now + 500;
        }
      } else {
        foreignFrame = dest.replace("https://", "") + " (unsupported)";
        frame = null;
        frameOrigin = "";
        connected = false;
      }
    }
    if (
      panel === "episodes" &&
      !one("#panel .scroll button", root) &&
      episodeNodes().length
    )
      controls(true);
    if (!reading && panel === "sources" && menuSignature() !== loadedMenu) {
      const r = y,
        c = x;
      controls();
      focus(r, c);
    }
    if (panel) diagnostics();
    if (checkFrom) {
      lastSign = lastProgress = frameTime = now;
      return;
    }
    if (switching || stalled) return;
    if (!connected && !basicMode && now - frameTime > 4500 && siteEmbed()) {
      // The bridge never answered. The site's own element can still play.
      basicMode = true;
      if (wantsPlay) command("Play");
    }
    if (!wantsPlay || blocked) {
      lastSign = lastProgress = now;
      return;
    }
    if (!playing) {
      if (errorSince && now - errorSince > 1800)
        return fail(status.lastError || "Media error " + status.mediaError);
      if (siteError && now - frameTime > 2500 && !status.ready)
        return fail(siteError);
      if (
        now - lastSign > (status.ready >= 3 ? 8000 : 14000) ||
        now - frameTime > 32000
      )
        fail(
          !frame && !basicMode
            ? "The site did not load a player"
            : status.ready
              ? "The video loaded but did not start"
              : "No video data arrived",
        );
      return;
    }
    if (
      isTV &&
      !asked &&
      !panel &&
      now - playingSince > 6000 &&
      !(prefs.seen && prefs.seen[engine])
    )
      askPicture();
    if (status.paused !== false || status.ended) {
      lastProgress = now;
      return;
    }
    if (now - lastProgress > 9000 && !nudged) {
      nudged = true;
      command("seek", (status.time || 0) + 0.3);
      command("Play");
    } else if (now - lastProgress > 20000) fail("Video stopped advancing");
  }
  // The pad lives in the frame that asks. Hand it the remote until it is done.
  function robotCheck(e) {
    if (!e.data || typeof e.data.miruroCheck !== "string" || !activeFrame)
      return;
    let w = e.source;
    while (w && w !== activeFrame.contentWindow && w !== top) w = w.parent;
    if (!w || w === top) return;
    endCheck(e.data.miruroCheck.slice(0, 80), e.source);
  }
  function endCheck(host, source = null) {
    const was = checkFrom;
    checkFrom = host;
    checkFrame = source;
    if (host) {
      lastCheck = host;
      if (panel) closePanel();
      one("#hud", root).hidden = true;
      focusPlayer();
    } else if (was) {
      stalled = false;
      wantsPlay = true;
      startRun();
    }
  }
  function receive(e) {
    if (
      e.origin !== frameOrigin ||
      !frame ||
      e.source !== frame ||
      !e.data ||
      !e.data.miruroTV ||
      loading
    )
      return;
    const data = e.data.miruroTV;
    if (data.key) return handle(data.key);
    if (data.text) return notice(data.text);
    if (switching || data.attempt !== attempt) return;
    if (data.blocked) {
      blocked = true;
      focusPlayer();
      notice("Press OK to start");
      updateHUD();
      return;
    }
    if (data.gesture) {
      blocked = false;
      wantsPlay = true;
      lastSign = lastProgress = Date.now();
      return hud();
    }
    connected = true;
    basicMode = false;
    if (!data.bridge) observe(data);
  }
  // Fed by the bridge or, without it, by the site element's own events.
  function observe(data) {
    const oldTime = status.time || 0,
      now = Date.now();
    status = data;
    if (stalled) {
      if (panel) diagnostics();
      return;
    }
    const sign = [
      data.found,
      data.provider,
      data.ready,
      data.codecs,
      Math.min(12, Math.floor(data.buffered || 0)),
    ].join();
    if (sign !== signature) {
      signature = sign;
      lastSign = now;
    }
    if (!data.mediaError && !(data.fatal && !playing)) errorSince = 0;
    else if (!errorSince) errorSince = now;
    if (data.stale || typeof data.time !== "number") return;
    const step_ = data.time - oldTime;
    if (data.paused || (step_ > 0.05 && step_ < 5)) {
      lastProgress = now;
      nudged = false;
    }
    if (!data.paused && step_ > 0.05 && step_ < 5) advances++;
    if (
      !playing &&
      advances >= 2 &&
      (basicMode || data.width > 0 || data.frames > 0)
    ) {
      playing = true;
      playingSince = now;
      lastProgress = now;
      note("PLAYED");
      if (!basicMode && prefs.works !== engine) {
        prefs.works = engine;
        put("prefs", prefs);
      }
      if (!panel) hud();
    }
    if (!initialized && data.total > 0 && (data.ready >= 3 || playing)) {
      initialized = true;
      const last = recent.find(
        (t) => t.url === path && t.ep === ep && t.audio === audio,
      );
      const at = resumeAt || (last && last.time);
      if (at > 5 && at < data.total - 20 && Math.abs(at - data.time) > 3) {
        command("seek", at);
        lastSign = lastProgress = now;
        notice("Resuming at " + fmt(at));
      }
      resumeAt = 0;
      if (!panel) hud();
    }
    if (panel) diagnostics();
    else updateHUD();
    if (data.ended && prefs.next && !panel && !advanced) {
      advanced = true;
      step(1);
    }
    if (!data.paused && playing && now - lastStore > 12000) {
      record();
      lastStore = now;
    }
  }
  function siteEvent(e) {
    if (loading || e.target !== siteEmbed()) return;
    siteEvents++;
    const d = e.detail || {};
    if (e.type === "strmcx-error") {
      siteError = String(d.title || d.description || "Site player error").slice(
        0,
        90,
      );
      return;
    }
    if (!basicMode || switching) return;
    const next = Object.assign({ paused: true, time: 0, total: 0 }, status, {
      ready: 4,
      frames: -1,
      sound: undefined,
    });
    if (e.type === "strmcx-state-change") next.paused = d.state !== "playing";
    else if (e.type === "strmcx-ended") next.ended = true;
    else if (typeof d.currentTime === "number") {
      next.time = d.currentTime;
      next.ended = false;
      if (d.currentTime > (status.time || 0)) next.paused = false;
    }
    if (d.duration) next.total = d.duration;
    next.duration = String(next.total);
    observe(next);
  }
  function player() {
    loading = false;
    ep = params.get("ep") || "1";
    audio = params.get("audio") || "sub";
    attempts = get("attempts", [], sessionStorage);
    activeItem = get("item", {}, sessionStorage);
    activeItem.url = path;
    activeItem.title = txt(one("h1")) || activeItem.title || "Miruro";
    activeItem.cover =
      activeItem.cover ||
      img(one('a[href^="/info/"] img')) ||
      activeItem.banner;
    const style = document.createElement("style");
    style.textContent =
      "[data-base-ui-portal]{opacity:0!important;pointer-events:none!important}html,body{overflow:hidden!important;background:#000!important} [data-tv-wrap]{background:transparent!important;transform:none!important;filter:none!important;contain:none!important;isolation:auto!important;clip-path:none!important;overflow:visible!important;position:static!important;opacity:1!important;animation:none!important} [data-tv-wrap]>:not([data-tv-wrap]):not([data-tv-video]){visibility:hidden!important} [data-tv-wrap]:before,[data-tv-wrap]:after{display:none!important} [data-tv-wrap]{mask:none!important;-webkit-mask:none!important;border-radius:0!important} #player-container[data-tv-wrap]{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-height:none!important;max-width:none!important;z-index:1000!important;margin:0!important;padding:0!important} #player-container [data-tv-wrap]{display:block!important;width:100%!important;height:100%!important;max-height:none!important;max-width:none!important;margin:0!important;padding:0!important} [data-tv-video]{position:absolute!important;top:0!important;left:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;z-index:1000!important;background:transparent!important;border-radius:0!important;transform:none!important;filter:none!important;animation:none!important}";
    document.head.appendChild(style);
    main.innerHTML =
      '<div id="hud"><div class="now">' +
      logo() +
      '<span id="mediaInfo"></span></div><div class="deck"><div class="deckTitle"><h2>' +
      esc(activeItem.title) +
      '</h2><span id="episodeTitle"></span></div><div id="line"><i id="buffer"></i><i id="bar"></i><b id="thumb"></b><strong id="target" hidden></strong></div><div class="deckControls"><span id="playGlyph"></span><b id="playState"></b><span class="stepIcon">' +
      icon("prev") +
      " 10s " +
      icon("next") +
      '</span><span id="clock"></span><span class="deckHint">' +
      icon("settings") +
      ' ↑ Audio & servers</span><span class="deckHint">' +
      icon("list") +
      ' ↓ Episodes</span></div></div></div><div id="panel"></div>';
    const open = get("episodes", false, sessionStorage);
    put("episodes", false, sessionStorage);
    // Choosing an episode is the request to play it. There is no second gate.
    wantsPlay = !open;
    put("playNext", false, sessionStorage);
    addEventListener("message", robotCheck);
    addEventListener("message", receive);
    for (const name of ["state-change", "time-update", "ended", "error"])
      document.addEventListener("strmcx-" + name, siteEvent);
    put("inPlayer", path + location.search, sessionStorage);
    startRun();
    connect();
    if (open) controls(true);
    else hud();
    const loop = () => {
      connect();
      setTimeout(loop, connected && playing && !panel ? 1500 : 360);
    };
    setTimeout(loop, 350);
    addEventListener("pagehide", record);
  }
  function flushSeek() {
    clearTimeout(seekTimer);
    if (seekTo !== null) {
      command("seek", seekTo);
      status.time = seekTo;
      seekTo = null;
      lastProgress = Date.now();
      updateHUD();
    }
  }
  function transport(k) {
    if (k === "Stop") {
      if (panel) closePanel();
      back();
      return;
    }
    if (k === "Down" || k === "Up") {
      flushSeek();
      loadedMenu = "";
      controls(k === "Down");
      if (k === "Up") refreshPickers();
      return;
    }
    if (k === "Next" || k === "Prev") {
      step(k === "Next" ? 1 : -1);
      return;
    }
    if (["Toggle", "Enter", "Play", "Pause"].includes(k)) {
      if (seekTo !== null && k === "Enter") {
        flushSeek();
        hud();
        return;
      }
      if (!playing || blocked) setWant(k !== "Pause");
      else if (k === "Play" || k === "Pause") setWant(k === "Play");
      else setWant(status.paused !== false);
    } else if (["Right", "Left", "Forward", "Rewind"].includes(k)) {
      const dir = k === "Right" || k === "Forward" ? 1 : -1;
      if (initialized) {
        seekTo = Math.max(
          0,
          Math.min(
            status.total || Infinity,
            (seekTo === null ? status.time : seekTo) +
              dir * (k === "Forward" || k === "Rewind" ? 30 : 10),
          ),
        );
        clearTimeout(seekTimer);
        seekTimer = setTimeout(flushSeek, 360);
      }
    }
    hud();
  }
  function handle(k) {
    if (checkFrom && checkFrame) {
      checkFrame.postMessage({ miruroCheckKey: k }, "*");
      return;
    }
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
      focus(
        r,
        panel === "sources"
          ? Math.max(
              0,
              rows[r].findIndex((it) => it.cls === "current"),
            )
          : keep
            ? columns[r] || 0
            : x,
      );
    }
    if (mode === "player") return;
    if (k === "Green" && it.a) {
      toggle(it.a);
      if (homeLayout) homePreview(it, lastButton.parentNode.parentNode);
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
  let repeating = false;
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
      if (!e.repeat) return handle(k);
      if (!repeating && ["Left", "Right", "Up", "Down"].includes(k)) {
        repeating = true;
        handle(k);
        requestAnimationFrame(() => {
          repeating = false;
        });
      }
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
main.player{background:transparent;pointer-events:none}
.now,.deck,.tray{position:absolute;left:0;right:0;padding-left:4.4vw;padding-right:4.4vw}
.now,.deckControls,.deckControls span,.deckTitle,.trayHead{display:flex;align-items:center}
.now{top:0;height:12vw;padding-bottom:4.4vw;justify-content:space-between;background:linear-gradient(180deg,#060609f0,transparent)}
#mediaInfo{background:#101015d9;border:1px solid #ffffff36;font-size:1.21vw;padding:.5vw .9vw;border-radius:.52vw;white-space:pre}
.deck{bottom:0;padding-top:10vw;padding-bottom:3.45vw;background:linear-gradient(transparent,#07070aa8 39%,#07070af5)}
.deckTitle{align-items:baseline;white-space:nowrap;margin-bottom:3.45vw;text-shadow:0 2px 4px #0009}
.deckTitle h2{font-weight:680;font-size:2.1vw;max-width:55vw;margin:0 1.2vw 0 0;overflow:hidden;text-overflow:ellipsis}
#episodeTitle{color:#ebebf4;overflow:hidden;text-overflow:ellipsis;font-size:1.43vw;white-space:pre}
#line{height:.42vw;position:relative;margin-bottom:1.9vw;border-radius:2vw;background:#ffffff40}
#line i{position:absolute;top:0;left:0;width:100%;height:100%;border-radius:inherit;transform-origin:left;transform:scaleX(0)}
#buffer{background:#ffffff4d}#bar{background:var(--l)}
#thumb{position:absolute;top:50%;width:1.23vw;height:1.23vw;background:white;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 .5vw #0006}
#target{position:absolute;bottom:1.1vw;transform:translateX(-50%);font-size:1.4vw;background:#efeefe;color:#14131b;letter-spacing:0;border-radius:.44vw;padding:.34vw .85vw}
.deckControls{font-size:1.22vw;line-height:1.22}
.deckControls svg{height:1.65vw;width:1.65vw;margin-right:.56vw}
#playGlyph svg{height:2.02vw;width:2.02vw}
#clock{white-space:pre;font-variant-numeric:tabular-nums;color:#f3f3fb;margin-right:auto}
.stepIcon{margin:0 2vw;color:#e6e5ef}
.stepIcon svg+svg{margin:0 0 0 .56vw}
.deckHint{margin-left:2vw;font-weight:550}
.deckHint svg{color:var(--l)}
.tray{bottom:0;background:#101014fa;border-top:1px solid #ffffff27;padding-top:1.62vw;padding-bottom:2.25vw;pointer-events:auto}
.trayHead{justify-content:space-between;padding-bottom:.98vw;border-bottom:1px solid #ffffff20;margin-bottom:1vw}
.trayHead h2{margin:0;font-size:1.9vw}.trayHead span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:68vw;color:#c8c6d5}
.tray section{padding:.38vw 0 .8vw}
.tray section h2{font-size:1.07vw;text-transform:uppercase;letter-spacing:.085vw;margin:0 0 .71vw;color:#aba9b9}
.tray button{font-size:1.28vw;min-width:7.2vw;margin-right:.86vw;padding:.75vw 1.28vw;border-radius:.55vw;background:#25252c;color:#f7f7fb}
.tray .current{background:#34314d;color:#d9d4ff;box-shadow:inset 0 0 0 .1vw #a59bee}
.tray button.focus{background:#f7f6ff;color:#100f19;box-shadow:0 0 0 .16vw #111016,0 0 0 .36vw var(--l);transform:none}
.tray .tools{padding-top:1vw;margin-top:.5vw;border-top:1px solid #ffffff20}
.tray .tools button{background:#1d1d24}
.tray .tools button.focus{background:#f7f6ff}
#diagnostics{color:#bfbecb;white-space:pre;margin-top:.5vw;min-height:1.5vw;font-size:1.09vw;font-variant-numeric:tabular-nums}
#episodeLabel{height:2.22vw;font-size:1.45vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin:.8vw 0}
.tray.diag{top:0;overflow:hidden;padding-top:1.4vw}.tray.diag .track{overflow:visible}.diagText{display:flex;border-top:1px solid #ffffff27;padding-top:.9vw}.diagText pre{margin:0;font:500 1.12vw/1.42 monospace;color:#f2f1f8;white-space:pre-wrap;overflow-wrap:anywhere;width:58%;padding-right:2vw}.diagText pre+pre{width:42%;color:#c9c4ea;padding:0}
.tray .scroll{padding:.45vw;height:15.5vw}.tray .scroll button{width:8.1vw}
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

:host{--bg:#0e0e0f;--l:#b7b0fe}
main:not(.player),main:not(.player) .scroll{background:#0e0e0f}
header{height:5.9vw;border-bottom:1px solid #ffffff12;background:#0e0e0f}
header .nav button{padding:.65vw 1.27vw;border-radius:.65vw;font-size:1.23vw}
header .nav .focus{background:#e9e6ff;color:#121118;box-shadow:none}
header .nav .findLink{display:flex;align-items:center;text-align:left;width:17vw;background:#19191b;box-shadow:inset 0 0 0 1px #ffffff23;color:#c0bfc6;font-weight:450;margin:0 1.1vw}
header .nav .findLink.focus{background:white;color:#131317}
.findLink svg,.copy button svg{height:1.34vw;width:1.34vw;vertical-align:middle;margin-right:.66vw}
header .nav .activeTab{color:white;background:#252528}
header .nav .activeTab.focus{color:#121118;background:#e9e6ff}
header time{font-size:1.14vw;color:#b7b6be}
[data-screen="home"] .stage{padding-top:.65vw}
[data-screen="home"] .hero,[data-screen="detail"] .hero,#preview{margin:0 -1.65vw;border-radius:1.05vw;overflow:hidden;background:#16161a}
[data-screen="home"] .hero{height:22.65vw}
[data-screen="detail"] .hero{margin-top:.8vw;height:29.8vw}
[data-screen="home"] .hero>img,[data-screen="detail"] .hero>img{width:100%;object-position:50% 44%}
.hero:after{background:linear-gradient(0deg,#080809f7 0%,#09090ba3 27%,#09090b00 85%),linear-gradient(90deg,#09090b80,transparent 81%);box-shadow:inset 0 0 0 1px #ffffff0c;border-radius:inherit}
.hero .copy{position:absolute;left:2.05vw;right:2.05vw;bottom:1.72vw;width:auto}
.hero .copy h1{font-size:3.08vw;line-height:1.08;letter-spacing:-.1vw;margin:.62vw 0;font-weight:750;color:var(--accent,#fff);text-shadow:0 1px .48vw #0505087a}
.hero .copy p{width:47vw;font-size:1.17vw;margin:0;color:#dbdbdf;line-height:1.43}
.hero .copy label{display:flex;align-items:center;letter-spacing:0;white-space:normal}
.copy label span{display:inline-block;color:#f5f4f7;background:#101016b8;padding:.37vw .63vw;margin-right:.5vw;border-radius:.45vw;font-size:1.08vw;font-weight:610;font-variant-numeric:tabular-nums}
.copy section{position:absolute;bottom:0;right:0;padding:0}
.copy .track{justify-content:flex-end}
.copy button{display:flex;align-items:center;background:#0a0a0ce8;border-radius:3vw;box-shadow:inset 0 0 0 1px #ffffff3d;font-size:1.18vw;padding:1vw 1.34vw;margin:0 0 0 .9vw;color:#fafafa}
.copy button.focus{background:#f7f6ff;color:#151419;box-shadow:0 0 0 .16vw #191722,0 0 0 .33vw #c4bbff;transform:none}
.copy .primary:not(.focus){background:#292733;color:#fff}
[data-screen="detail"] .hero .copy p{width:39vw}
[data-screen="detail"] .hero .copy h1{max-width:75vw}
#preview{top:.65vw;left:0;right:0}
.scene:after{background:linear-gradient(90deg,#141416 35%,#141416e6 42%,transparent 83%),linear-gradient(0deg,#09090ba8,transparent 55%)}
.summary{padding-left:2.3vw}
.summary h1{font-size:3.06vw;letter-spacing:-.1vw}
.summary label{font-size:1.1vw;font-weight:640;letter-spacing:.065vw}
.shelves section{height:26.75vw;padding-top:.67vw}
.shelfWindow{height:27vw}
.shelves section h2{font-size:1.55vw;letter-spacing:-.025vw;margin:.55vw 0 1.03vw;display:flex;align-items:center;justify-content:space-between}
.shelves section h2 span{color:#a19eae;font-size:1.05vw;font-weight:550;font-variant-numeric:tabular-nums}
.art{border-radius:.76vw}
.tile small{background:#121214e6;box-shadow:inset 0 0 0 1px #ffffff28;bottom:.6vw;left:.6vw;color:#fff;font-size:.95vw;letter-spacing:.02vw;border-radius:.4vw}
.tile.focus{transform:scale(1.026)}
.tile.focus .art{box-shadow:0 0 0 .17vw #0e0e0f,0 0 0 .36vw #c8c0ff}
.tile b{margin-top:.58vw;font-size:1.17vw}
.tile.focus b{font-weight:600}
@media(prefers-reduced-motion:no-preference){.shelves,.track{transition-duration:.145s}.tile{transition-duration:.1s}.scene img{animation-duration:.15s}}

`;
  setInterval(() => {
    let t = root && !watch && one("time", root);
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
    if (!watch) {
      // Keep Miruro's layout and lazy loading active while avoiding a second painted UI.
      const layer = document.createElement("style");
      layer.textContent =
        "html.mtv-browse body{visibility:hidden!important;pointer-events:none!important}html.mtv-browse body *{animation-play-state:paused!important;transition-duration:0s!important}";
      document.documentElement.classList.add("mtv-browse");
      (document.head || document.documentElement).appendChild(layer);
    }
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
