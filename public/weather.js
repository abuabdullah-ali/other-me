// Draws moving rain, snow or fog over a photo, to match the day's real weather.
const still = matchMedia("(prefers-reduced-motion: reduce)");

export function weatherOn(node, weather) {
  const snow = /snow/.test(weather), rain = /rain|drizzle|thunder/.test(weather), fog = /fog/.test(weather);
  if (!snow && !rain && !fog) return;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  // Behind any text and people that are already there.
  node.prepend(canvas);
  const pen = canvas.getContext("2d");
  let drops = [], frame = 0, last = 0;

  const fit = () => {
    canvas.width = node.clientWidth;
    canvas.height = node.clientHeight;
    const many = fog ? 7 : Math.min(160, (canvas.width * canvas.height) / 3000);
    drops = Array.from({ length: many }, () => ({ x: Math.random(), y: Math.random(), near: 0.4 + Math.random() * 0.6, turn: Math.random() * 6 }));
    draw(0);
  };

  function draw(seconds) {
    const { width: w, height: h } = canvas;
    pen.clearRect(0, 0, w, h);
    pen.fillStyle = pen.strokeStyle = "#fff";
    pen.lineCap = "round";
    for (const d of drops) {
      const speed = rain ? 1.5 : snow ? 0.11 : 0;
      d.y = (d.y + speed * d.near * seconds) % 1;
      d.x = (d.x + (fog ? 0.02 : rain ? -0.12 : 0) * d.near * seconds + 1) % 1;
      d.turn += seconds;
      const x = d.x * w, y = d.y * h;
      pen.globalAlpha = d.near * (rain ? 0.5 : 0.9);
      pen.beginPath();
      if (rain) {
        pen.lineWidth = d.near * 1.8;
        pen.moveTo(x, y);
        pen.lineTo(x - 3 * d.near, y + 26 * d.near);
        pen.stroke();
      } else if (snow) {
        pen.arc(x + Math.sin(d.turn) * 12, y, d.near * 3.2, 0, 7);
        pen.fill();
      } else {
        const size = w * 0.35, blob = pen.createRadialGradient(x, y, 0, x, y, size);
        blob.addColorStop(0, "#ffffff66");
        blob.addColorStop(1, "#ffffff00");
        pen.fillStyle = blob;
        pen.fillRect(x - size, y - size, size * 2, size * 2);
      }
    }
  }

  const step = (now) => {
    draw(Math.min((now - last) / 1000, 0.05));
    last = now;
    frame = requestAnimationFrame(step);
  };
  new ResizeObserver(fit).observe(node);
  if (still.matches) return;
  // Only move while it can be seen.
  new IntersectionObserver(([seen]) => {
    cancelAnimationFrame(frame);
    if (seen.isIntersecting) { last = performance.now(); frame = requestAnimationFrame(step); }
  }).observe(node);
}
