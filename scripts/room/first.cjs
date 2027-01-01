// Makes public/room/first.webp and first-wall.webp, the picture that shows before the
// room is ready. Needs Playwright, and the site running:
//   PT=8080 node scripts/room/first.cjs
const { chromium } = require("playwright"), { writeFileSync } = require("fs");
(async () => {
  const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto(`http://localhost:${process.env.PT}/no`);
  await page.setContent('<canvas id="c" style="position:absolute;inset:0;width:1920px;height:1080px"></canvas>');
  const made = await page.evaluate(async () => {
    const { createRoom } = await import("/room.js");
    const c = document.getElementById("c"), room = createRoom(c);
    const list = await (await fetch("/api/cities")).json(), [, , id, credit] = list.find((x) => x[0] === "Toronto");
    const city = await room.city({ id, credit });
    await Promise.all([room.load(-1), room.load(0)]);
    const side = { city, nextCity: null, slide: 0, air: { cloud: 0.3, rain: 0, snow: 0, fog: 0 }, life: 1, flash: 0, lamp: 0, stage: 0, next: 0, mix: 0 };
    room.draw([{ ...side, city: null, stage: -1 }, side], 0.4, 0);
    return [0, 1].map((i) => {
      const half = Object.assign(document.createElement("canvas"), { width: 960, height: 1080 });
      half.getContext("2d").drawImage(c, (i * c.width) / 2, 0, c.width / 2, c.height, 0, 0, 960, 1080);
      return half.toDataURL("image/webp", 0.8);
    });
  });
  ["first-wall", "first"].forEach((name, i) => writeFileSync(`public/room/${name}.webp`, Buffer.from(made[i].split(",")[1], "base64")));
  await browser.close();
})();
