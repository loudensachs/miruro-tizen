// Mock robot checks served locally. Verifies that remote keys reach the question and playback resumes after it.
const { chromium } = require("playwright"),
  fs = require("fs"),
  path = require("path");
const src = fs.readFileSync(path.join(__dirname, "../miruro.js"), "utf8");
const UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 8.0) AppleWebKit/537.36 (KHTML, like Gecko) 108.0.5359.1/8.0 TV Safari/537.36";
const URL_ =
  "https://www.miruro.cx/watch/IkaH0tpV9yjte92bTtasmCNssFuKnEGM/shinsekai-yori?ep=1&audio=sub";
// The site's player frame forbids form submission, so the mock uses a plain button.
const mock = (done) =>
  `<!doctype html><body style="background:#fff"><div><p>MOCK: please confirm that you are not a robot</p><p>1 + 1 =</p><input id="a" type="text"><button onclick="if(document.getElementById('a').value==='2'){${done}}">Continue</button></div></body>`;
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const where of process.argv[2]
    ? [process.argv[2]]
    : ["frame", "foreign", "miruro"]) {
    const c = await b.newContext({
        viewport: { width: 1920, height: 1080 },
        userAgent: UA,
      }),
      p = await c.newPage();
    let served = false;
    p.on(
      "console",
      (m) =>
        /block|sandbox|refus/i.test(m.text()) &&
        console.log("  console:", m.text().slice(0, 200)),
    );
    if (where === "frame")
      await p.route("https://strm.cx/?embed=1*", (r) => {
        if (served) return r.fallback();
        served = true;
        r.fulfill({
          contentType: "text/html",
          body: mock("location.reload()"),
        });
      });
    if (where === "foreign")
      await p.route("https://ads.example/**", (r) =>
        r.fulfill({ contentType: "text/html", body: mock("") }),
      );
    p.on("framenavigated", (f) =>
      setTimeout(() => f.evaluate(src).catch(() => {}), 60),
    );
    await p.goto(where === "foreign" ? "https://ads.example/x" : URL_, {
      waitUntil: "domcontentloaded",
      timeout: 90000,
    });
    await p.waitForTimeout(3500);
    if (where === "miruro") {
      await p.evaluate((h) => {
        const d = document.createElement("div");
        d.id = "mock";
        d.innerHTML = h;
        document.body.appendChild(d);
      }, mock("document.getElementById('mock').remove()"));
      await p.waitForTimeout(1500);
    }
    const f = () =>
      where === "frame"
        ? p.frames().find((x) => /strm\.cx/.test(x.url()))
        : p.mainFrame();
    const pad = () =>
      f()
        .evaluate(() => {
          const k = document.querySelector("miruro-keys");
          return (
            k &&
            k.shadowRoot.querySelector("#ask").textContent +
              " | " +
              k.shadowRoot.querySelector("#who").textContent +
              " | typed " +
              k.shadowRoot.querySelector("#typed").textContent +
              " | focus " +
              (k.shadowRoot.querySelector(".on") || {}).textContent
          );
        })
        .catch((e) => e.message.slice(0, 60));
    console.log(where, "pad:", await pad());
    if (process.env.OUT)
      await p.screenshot({
        path: path.join(process.env.OUT, "check-" + where + ".png"),
      });
    if (where === "foreign") {
      await p.route("https://www.miruro.cx/", (r) =>
        r.fulfill({ contentType: "text/html", body: "home" }),
      );
      await p.keyboard.press("Enter");
      await p.waitForTimeout(1200);
      console.log("  leave ->", p.url());
    } else {
      for (const k of ["ArrowUp", "Enter"]) {
        await p.keyboard.press(k);
        await p.waitForTimeout(80);
      } // 5 -> 2
      console.log("  typed:", await pad());
      for (const k of [
        "ArrowDown",
        "ArrowDown",
        "ArrowDown",
        "ArrowRight",
        "Enter",
      ]) {
        await p.keyboard.press(k);
        await p.waitForTimeout(80);
      }
      await p.waitForTimeout(9000);
      console.log("  now:", f().url(), await pad());
      console.log(
        "  pad gone:",
        (await pad()) === null,
        "player:",
        await p
          .frames()
          .find((x) => /strm\.cx/.test(x.url()))
          .evaluate(() => {
            const v = document.querySelector("video");
            return (
              v && {
                paused: v.paused,
                t: v.currentTime,
                frames: v.webkitDecodedFrameCount,
              }
            );
          }),
      );
    }
    await c.close();
  }
  await b.close();
})();
