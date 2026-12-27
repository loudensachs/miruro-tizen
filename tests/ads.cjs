// A mock ad script that tries to take over the screen on every click or key. All ad hosts are fake and served locally.
const { chromium } = require("playwright"),
  fs = require("fs"),
  path = require("path");
const src = fs.readFileSync(
  process.env.SRC || path.join(__dirname, "../miruro.js"),
  "utf8",
);
const UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) 108.0.5359.1/8.0 TV Safari/537.36";
const EP =
  "https://www.miruro.cx/watch/IkaH0tpV9yjte92bTtasmCNssFuKnEGM/shinsekai-yori?ep=1&audio=sub";
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const how of [
    "open",
    "blankframe",
    "anchor",
    "looseanchor",
    "location",
  ]) {
    const c = await b.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: UA,
    });
    await c.route("https://ads.example/**", (r) =>
      r.fulfill({ contentType: "text/html", body: "<h1>MOCK AD</h1>" }),
    );
    const p = await c.newPage();
    let pops = 0,
      taken = 0;
    c.on("page", () => pops++);
    p.on("framenavigated", (f) => {
      if (f === p.mainFrame() && /ads\.example/.test(f.url())) taken++;
      setTimeout(() => f.evaluate(src).catch(() => {}), 60);
    });
    await p.goto(EP, { waitUntil: "domcontentloaded", timeout: 90000 });
    await p.waitForTimeout(1500);
    await p.evaluate((how) => {
      window.tries = 0;
      const u = "https://ads.example/x";
      const go = () => {
        window.tries++;
        if (how === "open") window.open(u);
        if (how === "blankframe") {
          const f = document.createElement("iframe");
          document.body.appendChild(f);
          f.contentWindow.open(u);
          f.remove();
        }
        if (how === "anchor" || how === "looseanchor") {
          const a = document.createElement("a");
          a.href = u;
          if (how === "anchor") {
            a.target = "_blank";
            document.body.appendChild(a);
          }
          a.click();
        }
        if (how === "location") location.href = u;
      };
      for (const t of ["click", "mouseup"])
        document.addEventListener(t, go, true);
      window.go = go;
    }, how);
    await p.waitForTimeout(6000);
    await p.keyboard.press("ArrowUp");
    await p.waitForTimeout(2500);
    await p.evaluate(() => window.go()).catch(() => {});
    await p.waitForTimeout(2500);
    const r = await p
      .evaluate(() => ({
        tries: window.tries,
        host: location.host,
        menu: /bee/.test(
          (document.querySelector("miruro-tv") || {}).shadowRoot?.querySelector(
            "#panel",
          )?.textContent || "",
        ),
      }))
      .catch((e) => e.message.slice(0, 60));
    console.log(
      pops || taken ? "FAIL" : "OK  ",
      how.padEnd(12),
      JSON.stringify(r),
      "popups",
      pops,
      "takeovers",
      taken,
    );
    if (how === "location") {
      // One that cannot be refused: does the app come back?
      await p.goto("https://ads.example/forced");
      await p.waitForTimeout(16000);
      const v = await Promise.all(
        p
          .frames()
          .filter((f) => /strm\.cx/.test(f.url()))
          .map((f) =>
            f
              .evaluate(() => {
                const v = document.querySelector("video");
                return v && !v.paused && v.currentTime > 1;
              })
              .catch(() => false),
          ),
      );
      console.log(
        /\/watch\//.test(p.url()) && v.some(Boolean) ? "OK  " : "FAIL",
        "forced takeover returns to the episode",
        new URL(p.url()).pathname.slice(0, 8),
        v,
      );
    }
    await c.close();
    await new Promise((r) => setTimeout(r, 4000));
  }
  await b.close();
})();
