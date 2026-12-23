"use strict";
const CLIPS = window.CLIPS;
const ACTS = ["Going in", "He learns blocks", "He watches", "He practises on what’s alive", "He practises being me", "The hunt"];
const $ = id => document.getElementById(id);
const video = $("video"), frame = $("frame");

// Which torches are out, remembered between visits.
let out;
try { out = new Set(JSON.parse(localStorage.getItem("out") || "[]")); } catch { out = new Set(); }
const save = () => { try { localStorage.setItem("out", JSON.stringify([...out])); } catch { /* private window */ } };

let now = 0, timer = 0, looking = null, ended = false;

// ---------- the wall of torches ----------

const TORCH = `<svg class="torch" viewBox="0 0 8 20" shape-rendering="crispEdges" aria-hidden="true">
<g class="smoke" fill="#8d847a"><path d="M3 4h1v1H3zM5 2h1v1H5zM2 1h1v1H2z"/></g>
<path fill="#6d4a26" d="M3 10h2v10H3z"/><path fill="#8d6536" d="M3 10h1v10H3z"/><path fill="#2a231d" d="M3 8h2v2H3z"/>
<g class="f"><path fill="#d9480f" d="M2 4h1V2h1v1h2v2h1v4H1V5h1z"/><path fill="#ffb03b" d="M3 5h1V4h1v2h1v3H2V6h1z"/><path fill="#fff3c4" d="M3 7h2v2H3z"/></g></svg>`;

ACTS.forEach((name, act) => {
  const s = document.createElement("section");
  s.className = "act";
  s.innerHTML = `<h3>${name}</h3><ul class="wall"></ul>`;
  CLIPS.forEach((c, i) => {
    if (c.act !== act) return;
    const li = document.createElement("li"), b = document.createElement("button");
    b.className = "clip";
    b.innerHTML = `${TORCH}<span class="pic"><img src="clips/${c.id}.jpg" alt="" loading="lazy" width="640" height="360"><span class="n">${Math.round(c.sec)}s</span></span><span class="t">${c.title}</span>`;
    b.onclick = () => { open(i, true); frame.scrollIntoView({ block: "center", behavior: "smooth" }); };
    c.button = b;
    li.append(b);
    s.lastChild.append(li);
  });
  $("acts").append(s);
});

function paint() {
  const lit = CLIPS.length - out.size;
  CLIPS.forEach((c, i) => {
    c.button.classList.toggle("out", out.has(c.id));
    c.button.classList.toggle("on", i === now);
    c.button.setAttribute("aria-label", `${c.title}, ${Math.round(c.sec)} seconds, ${out.has(c.id) ? "torch out, watched" : "torch lit"}`);
  });
  $("count").innerHTML = lit === CLIPS.length ? `<b>${lit}</b> lit. Watch a clip and its torch goes out.` : `<b>${lit}</b> still lit.`;
  document.documentElement.style.setProperty("--glow", lit / CLIPS.length);
}

function putOut(c) {
  if (out.has(c.id)) return;
  out.add(c.id);
  save();
  c.button.classList.add("just");
  paint();
}

// ---------- playing ----------

function open(i, play) {
  cancelNext();
  stopLooking();
  now = (i + CLIPS.length) % CLIPS.length;
  const c = CLIPS[now];
  // The still stays up until the first real frame is on screen.
  frame.style.backgroundImage = `url(clips/${c.id}.jpg)`;
  frame.classList.add("waiting");
  video.src = `clips/${c.id}.mp4`;
  $("title").textContent = c.title;
  $("line").textContent = c.line;
  $("look").disabled = !c.look;
  $("look").textContent = c.look ? "Enhance" : "Nothing to enhance";
  paint();
  if (play) video.play().catch(() => {});
}

const toggle = () => video.paused ? video.play().catch(() => {}) : video.pause();
video.onclick = $("big").onclick = toggle;
video.onplay = () => { frame.classList.add("playing"); cancelNext(); };
video.onplaying = () => frame.classList.remove("waiting");
video.onpause = () => { if (!looking) frame.classList.remove("playing"); };

video.onended = () => {
  if (looking) return;
  putOut(CLIPS[now]);
  if (out.size === CLIPS.length && !ended) { theEnd(); return; }
  // On to the next one that is still lit.
  let i = 1;
  while (i < CLIPS.length && out.has(CLIPS[(now + i) % CLIPS.length].id)) i++;
  const n = (now + (i === CLIPS.length ? 1 : i)) % CLIPS.length;
  $("nextTitle").textContent = CLIPS[n].title;
  $("next").hidden = false;
  timer = setTimeout(() => open(n, true), 3000);
};

function cancelNext() {
  clearTimeout(timer);
  $("next").hidden = true;
}
$("stay").onclick = cancelNext;
$("prev").onclick = () => open(now - 1, true);
$("skip").onclick = () => open(now + 1, true);
$("full").onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (frame.requestFullscreen) frame.requestFullscreen();
  else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
};

// ---------- enhance: find him, zoom in, slow down, three times over ----------

function where(p, t) {
  let i = 0;
  while (i < p.length - 2 && t > p[i + 1][0]) i++;
  const [a, b] = [p[i], p[Math.min(i + 1, p.length - 1)]];
  const k = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0;
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function startLooking() {
  const c = CLIPS[now];
  if (!c.look) return;
  if (looking) { stopLooking(); return; }
  cancelNext();
  const p = c.look.p, from = Math.max(0, p[0][0] - 0.05), to = p[p.length - 1][0] + 0.05;
  // Split seconds get stretched the most.
  const rate = Math.min(0.5, Math.max(0.1, (to - from) / 3));
  looking = { p, z: c.look.z, from, to, left: 3, back: video.ended ? 0 : video.currentTime, muted: video.muted, resume: !video.paused && !video.ended };
  const l = looking;
  video.muted = true;
  $("tag").hidden = false;
  $("look").textContent = "Stop";
  frame.classList.add("look", "playing");
  video.currentTime = from;
  video.playbackRate = rate;
  video.play().catch(() => {});
  const step = () => {
    if (looking !== l) return;
    if (video.currentTime >= l.to || video.ended) {
      if (--l.left <= 0) { stopLooking(); return; }
      video.currentTime = l.from;
      if (video.paused) video.play().catch(() => {});
    }
    // Keep him in the middle without showing past the edge of the picture.
    const [x, y] = where(l.p, video.currentTime), half = 0.5 / l.z;
    const cx = Math.min(1 - half, Math.max(half, x)), cy = Math.min(1 - half, Math.max(half, y));
    video.style.transform = `scale(${l.z}) translate(${(0.5 - cx) * 100}%, ${(0.5 - cy) * 100}%)`;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function stopLooking() {
  if (!looking) return;
  const l = looking;
  looking = null;
  video.style.transform = "";
  video.playbackRate = 1;
  video.muted = l.muted;
  $("tag").hidden = true;
  $("look").textContent = "Enhance";
  frame.classList.remove("look");
  if (l.resume) { video.currentTime = l.back; video.play().catch(() => {}); }
  else { video.pause(); video.currentTime = l.back; frame.classList.remove("playing"); }
}
$("look").onclick = startLooking;

// ---------- all out ----------

function theEnd() {
  ended = true;
  if (document.fullscreenElement) document.exitFullscreen();
  $("end").hidden = false;
  $("up").focus({ preventScroll: true });
}

function relight() {
  out.clear();
  ended = false;
  save();
  CLIPS.forEach(c => c.button.classList.remove("just"));
  open(0, false);
  scrollTo({ top: 0, behavior: "smooth" });
}
$("up").onclick = () => { $("end").hidden = true; relight(); };
$("relight").onclick = relight;

addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey || !$("end").hidden) return;
  const onButton = e.target.closest("button");
  if (e.key === " " && !onButton) { e.preventDefault(); toggle(); }
  else if (e.key === "ArrowRight") open(now + 1, true);
  else if (e.key === "ArrowLeft") open(now - 1, true);
  else if (e.key === "e" || e.key === "E") startLooking();
  else if (e.key === "f" || e.key === "F") $("full").click();
});

const first = CLIPS.findIndex(c => !out.has(c.id));
ended = first < 0;
open(Math.max(0, first), false);
