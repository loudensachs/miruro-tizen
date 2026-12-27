// Emulates Samsung TV conditions in desktop Chrome. It cannot prove hardware playback.
// node tests/tv.cjs <scenario> [sub|dub]
const { chromium } = require("playwright"),
  fs = require("fs"),
  path = require("path");
const TV =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) 108.0.5359.1/8.0 TV Safari/537.36";
const EP = "/watch/IkaH0tpV9yjte92bTtasmCNssFuKnEGM/shinsekai-yori?ep=1&audio=";
const [, , scenario = "normal", audio = "sub"] = process.argv;
const out = process.env.OUT || ".";
(async () => {
  const src = fs.readFileSync(
    process.env.SRC || path.join(__dirname, "../miruro.js"),
    "utf8",
  );
  const b = await chromium.launch({ channel: "chrome" });
  const c = await b.newContext({
    viewport: { width: 1920, height: 1080 },
    ...(scenario === "select" ? {} : { userAgent: TV }),
  });
  const p = await c.newPage();
  p.on(
    "pageerror",
    (e) =>
      /miruro|evaluate/i.test(e.stack || "") &&
      console.log("PAGEERROR", e.message),
  );
  // Native HLS that never answers.
  if (/hang|broken/.test(scenario))
    await p.route("**/*", (r) =>
      r.request().resourceType() === "media" ? undefined : r.fallback(),
    );
  // A decoder that refuses the web player's buffers.
  if (/nomse|broken/.test(scenario))
    await p.addInitScript(() => {
      MediaSource.prototype.addSourceBuffer = function () {
        throw new DOMException("refused", "NotSupportedError");
      };
    });
  if (scenario !== "nopicture" && scenario !== "native")
    await p.addInitScript(() => {
      if (
        location.host.includes("miruro") &&
        !localStorage.getItem("mtv1.prefs")
      )
        localStorage.setItem(
          "mtv1.prefs",
          JSON.stringify({
            audio: "sub",
            next: false,
            seen: { web: true, native: true },
          }),
        );
    });
  // Buffers normally, but playback never begins.
  if (scenario === "stuck")
    await p.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => new Promise(() => {});
    });
  if (scenario === "native")
    await p.addInitScript(() => {
      if (location.host.includes("miruro"))
        localStorage.setItem(
          "mtv1.prefs",
          JSON.stringify({
            audio: "sub",
            mode: "native",
            seen: { web: true, native: true },
          }),
        );
    });
  p.on("framenavigated", (f) => {
    const u = f.url();
    if (!/^https:\/\/(strm\.cx|megaplay\.buzz|www\.miruro\.cx)\//.test(u))
      return;
    if (scenario === "nobridge" && !/miruro/.test(u)) return;
    setTimeout(() => f.evaluate(src).catch(() => {}), 60);
  });
  const ui = () =>
    p.evaluate(() => {
      const r = document.querySelector("miruro-tv").shadowRoot;
      const q = (s) => {
        const e = r.querySelector(s);
        return e && !e.hidden
          ? e.innerText.replace(/\n+/g, " | ").slice(0, 2600)
          : "";
      };
      return { toast: q("#toast"), hud: q("#hud"), panel: q("#panel") };
    });
  const media = async () => {
    const f = p.frames().find((f) => /strm\.cx|megaplay/.test(f.url()));
    return (
      f &&
      f
        .evaluate(() => {
          const v = document.querySelector("video"),
            m = document.querySelector("media-player");
          return (
            v && {
              host: location.host,
              rs: v.readyState,
              paused: v.paused,
              t: +v.currentTime.toFixed(1),
              prov: m?.provider?.type,
              frames: v.webkitDecodedFrameCount,
              bytes: v.webkitAudioDecodedByteCount,
              muted: v.muted,
            }
          );
        })
        .catch(() => null)
    );
  };
  const show = async (n) => {
    console.log(
      n.padEnd(12),
      JSON.stringify(await media()),
      JSON.stringify(await ui()),
    );
  };
  const until = async (n, ok, ms) => {
    const t = Date.now();
    while (Date.now() - t < ms) {
      const m = await media(),
        u = await ui();
      if (ok(m, u)) {
        console.log("OK   " + n, ((Date.now() - t) / 1000).toFixed(1) + "s");
        return true;
      }
      await p.waitForTimeout(300);
    }
    console.log("FAIL " + n);
    return false;
  };
  const plays = (m) =>
    m && !m.paused && m.t > 1.5 && m.frames > 20 && m.bytes > 0;
  const press = async (...k) => {
    for (const key of k) {
      await p.keyboard.press(key);
      await p.waitForTimeout(140);
    }
  };
  const shot = (n) =>
    p.screenshot({ path: path.join(out, scenario + "-" + n + ".png") });
  await p.goto("https://www.miruro.cx" + EP + audio, {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  if (scenario === "stuck") {
    await p.waitForTimeout(9000);
    await show("stuck");
    await shot("play");
  }
  if (scenario === "nopicture") {
    await until(
      "asks about the picture",
      (m, u) => /Can you see/.test(u.panel),
      30000,
    );
    await p.waitForTimeout(400);
    await show("ask");
    await shot("ask");
    await press("ArrowRight", "Enter");
    await until(
      "No picture switches to the TV decoder",
      (m) => plays(m) && m.prov === "video",
      30000,
    );
    await until(
      "asks again for that mode",
      (m, u) => /Can you see/.test(u.panel),
      20000,
    );
    await press("Enter");
    await p.waitForTimeout(500);
    await p.reload({ waitUntil: "domcontentloaded" });
    await until(
      "remembers the working mode",
      (m) => plays(m) && m.prov === "video",
      30000,
    );
    await p.waitForTimeout(8000);
    console.log(
      /Can you see/.test((await ui()).panel)
        ? "FAIL asks again"
        : "OK   does not ask again",
    );
  } else if (/broken|stuck/.test(scenario)) {
    await until(
      "diagnostics open by themselves",
      (m, u) => /ATTEMPTS/.test(u.panel),
      150000,
    );
    await p.waitForTimeout(500);
    await show("end");
    await shot("diag");
  } else if (scenario === "nobridge") {
    await p.waitForTimeout(6000);
    await press("Enter");
    await until(
      "plays through the site API",
      (m) => m && !m.paused && m.t > 2,
      30000,
    );
    await press("Enter");
    await p.waitForTimeout(1200);
    await show("after OK");
    await shot("play");
  } else {
    await until("playback starts", plays, 60000);
    await show("playing");
    await shot("play");
    await press("Enter");
    await until("OK pauses", (m) => m && m.paused, 4000);
    await p.waitForTimeout(2500);
    console.log(
      (await media()).paused ? "OK   stays paused" : "FAIL stays paused",
    );
    await press("Enter");
    await until("OK resumes", (m) => m && !m.paused, 4000);
    const at = (await media()).t;
    await press("ArrowRight", "ArrowRight", "ArrowRight");
    await until("seeks 30s", (m) => m && m.t > at + 27 && m.t < at + 45, 12000);
    await press("ArrowUp");
    await until(
      "menu lists audio and servers",
      (m, u) => /Dub/.test(u.panel) && /bee/.test(u.panel),
      6000,
    );
    await show("menu");
    await shot("menu");
    const n = await p.evaluate(() =>
      [
        ...document
          .querySelector("miruro-tv")
          .shadowRoot.querySelectorAll('[data-r="1"]'),
      ].findIndex((e) => /bee/.test(e.textContent)),
    );
    await press(...Array(n).fill("ArrowRight"), "Enter");
    await p.waitForTimeout(1500);
    await until(
      "bee plays, position kept",
      (m) => plays(m) && m.t > at + 20,
      45000,
    );
    await show("bee");
    await press("ArrowUp");
    await p.waitForTimeout(1500);
    await press(
      "ArrowUp",
      audio === "dub" ? "ArrowLeft" : "ArrowRight",
      "Enter",
    );
    await p.waitForTimeout(2500);
    await until("other audio plays", plays, 45000);
    await show("audio");
    console.log("url", new URL(p.url()).search);
    await press("ArrowUp");
    await p.waitForTimeout(1500);
    const d = await p.evaluate(() => {
      const e = [
        ...document
          .querySelector("miruro-tv")
          .shadowRoot.querySelectorAll("button"),
      ].find((e) => /Diagnostics/.test(e.textContent));
      return [+e.dataset.r, +e.dataset.c];
    });
    await press(
      "ArrowDown",
      "ArrowDown",
      ...Array(d[1]).fill("ArrowRight"),
      "Enter",
    );
    await p.waitForTimeout(900);
    await show("diag");
    await shot("diag");
    await press("Escape");
  }
  await b.close();
})();
