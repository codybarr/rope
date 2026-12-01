import { Sfx } from "./audio";
import { Game, type Input, STEP } from "./game";
import { LEVELS } from "./levels";
import { Renderer } from "./render";

const ROMAN = [
  "I",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "VII",
  "VIII",
  "IX",
  "X",
  "XI",
  "XII",
  "XIII",
  "XIV",
  "XV",
  "XVI",
  "XVII",
  "XVIII",
  "XIX",
  "XX",
];
const numeral = (i: number) => ROMAN[i] ?? String(i + 1);

const $ = (id: string) => document.getElementById(id)!;
const ui = {
  hud: $("hud"),
  help: $("help"),
  num: $("lvl-num"),
  name: $("lvl-name"),
  shots: $("shots"),
  boltKind: $("bolt-kind"),
  helpSwap: $("help-swap"),
  debugBadge: $("debug-badge"),
  hint: $("hint"),
  overlay: $("overlay"),
  overlayTitle: $("overlay-title"),
  overlaySub: $("overlay-sub"),
  home: $("home"),
  continueBtn: $("continue") as HTMLButtonElement,
  newBtn: $("new-game") as HTMLButtonElement,
  debug: $("debug"),
  debugGrid: $("debug-grid"),
  debugEntry: $("debug-entry"),
};

const renderer = new Renderer($("app"));
const sfx = new Sfx();

// ------------------------------------------------------------------ progress

const STORE_KEY = "tether-ruins-level";
const save = (i: number) => {
  try {
    localStorage.setItem(STORE_KEY, String(i));
  } catch {
    // Storage can be blocked (private mode); remembering the level is optional.
  }
};
const load = () => {
  try {
    const v = Number(localStorage.getItem(STORE_KEY));
    return Number.isInteger(v) && v >= 0 && v < LEVELS.length ? v : 0;
  } catch {
    return 0;
  }
};

// ------------------------------------------------------------------ state

type Screen = "home" | "playing";
let screen: Screen = "home";
/** Launched from the hidden level picker: progress isn't saved. */
let debugRun = false;
let progress = load();
let levelIndex = progress;
let game = new Game(LEVELS[levelIndex]!);
let shownShots = "";
let shownKind = "";
let debugTyped = "";

const keys = new Set<string>();
const edges = { jump: false, fire: false, release: false, swap: false };
const mouse = { x: innerWidth / 2, y: innerHeight / 2 };

function loadLevel(i: number) {
  levelIndex = Math.max(0, Math.min(LEVELS.length - 1, i));
  game = new Game(LEVELS[levelIndex]!);
  renderer.build(game);
  shownShots = "";
  shownKind = "";
}

function startLevel(i: number) {
  loadLevel(i);
  const def = LEVELS[levelIndex]!;
  ui.num.textContent = numeral(levelIndex);
  ui.name.textContent = def.name;
  ui.hint.textContent = def.hint;
  ui.hint.classList.remove("faded");
  ui.overlay.classList.remove("show");
  if (!debugRun) {
    progress = levelIndex;
    save(progress);
  }
  setScreen("playing");
}

function setScreen(next: Screen) {
  screen = next;
  const home = next === "home";
  document.body.classList.toggle("at-home", home);
  ui.home.hidden = !home;
  ui.hud.hidden = home;
  ui.help.hidden = home;
  ui.hint.hidden = home;
  ui.debugBadge.hidden = home || !debugRun;
  keys.clear();
  edges.jump = edges.fire = edges.release = edges.swap = false;
  if (home) {
    closeDebug();
    refreshHome();
  }
}

function goHome() {
  debugRun = false;
  ui.overlay.classList.remove("show");
  // Show the chamber the player would continue from behind the menu.
  loadLevel(progress);
  setScreen("home");
}

// ------------------------------------------------------------------ home screen

function refreshHome() {
  const started = progress > 0;
  ui.continueBtn.innerHTML = started
    ? `Continue <span class="sub">Chamber ${numeral(progress)} · ${LEVELS[progress]!.name}</span>`
    : `Play <span class="sub">Chamber I · ${LEVELS[0]!.name}</span>`;
  ui.newBtn.hidden = !started;
}

ui.continueBtn.addEventListener("click", () => {
  sfx.unlock();
  debugRun = false;
  startLevel(progress);
});
ui.newBtn.addEventListener("click", () => {
  sfx.unlock();
  debugRun = false;
  progress = 0;
  save(0);
  startLevel(0);
});

// ------------------------------------------------------------------ secret level picker ("d" on the home screen)

ui.debugGrid.innerHTML = LEVELS.map(
  (d, i) =>
    `<button type="button" data-level="${i}"><span class="n">${i + 1}</span><span class="t">${d.name}</span></button>`,
).join("");
ui.debugGrid.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-level]");
  if (b) pickDebugLevel(Number(b.dataset.level));
});

const debugOpen = () => !ui.debug.hidden;
function openDebug() {
  ui.debug.hidden = false;
  debugTyped = "";
  ui.debugEntry.textContent = "type a number, then Enter";
}
function closeDebug() {
  ui.debug.hidden = true;
}
function pickDebugLevel(i: number) {
  sfx.unlock();
  debugRun = true;
  startLevel(i);
}

function debugKey(e: KeyboardEvent) {
  if (e.code === "Escape" || e.code === "KeyD") return closeDebug();
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (digit) {
    debugTyped = (debugTyped + digit[1]).slice(-2);
    const n = Number(debugTyped);
    const valid = n >= 1 && n <= LEVELS.length;
    ui.debugEntry.textContent = valid ? `${n} · ${LEVELS[n - 1]!.name}` : `${debugTyped} · no such chamber`;
  } else if (e.code === "Backspace") {
    debugTyped = debugTyped.slice(0, -1);
    ui.debugEntry.textContent = debugTyped || "type a number, then Enter";
  } else if (e.code === "Enter" || e.code === "NumpadEnter") {
    const n = Number(debugTyped);
    if (n >= 1 && n <= LEVELS.length) pickDebugLevel(n - 1);
  }
}

// ------------------------------------------------------------------ HUD

function updateShots() {
  const total = game.def.shots;
  const key = `${total}:${game.shotsLeft}`;
  if (key === shownShots) return;
  shownShots = key;
  if (total === undefined) {
    ui.shots.innerHTML = `<span class="bolt-label">Bolts</span><span class="inf">∞</span>`;
    return;
  }
  let html = `<span class="bolt-label">Bolts</span>`;
  for (let i = 0; i < total; i++) html += `<span class="bolt ${i < game.shotsLeft ? "" : "spent"}"></span>`;
  ui.shots.innerHTML = html;
  ui.shots.classList.toggle("empty", game.shotsLeft === 0);
}

/** Which bolt is loaded, on levels that offer the winch. */
function updateBoltKind() {
  const key = game.def.winch ? game.boltKind : "";
  if (key === shownKind) return;
  shownKind = key;
  ui.boltKind.hidden = ui.helpSwap.hidden = !game.def.winch;
  ui.boltKind.innerHTML = (["grapple", "winch"] as const)
    .map(
      (k) =>
        `<span class="kind ${k} ${k === game.boltKind ? "on" : ""}">${k === "grapple" ? "Grapple" : "Winch"}</span>`,
    )
    .join("");
  ui.boltKind.classList.remove("pulse");
  void ui.boltKind.offsetWidth;
  ui.boltKind.classList.add("pulse");
}

// ------------------------------------------------------------------ input

const BLOCK = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
window.addEventListener("keydown", (e) => {
  if (BLOCK.has(e.code)) e.preventDefault();
  sfx.unlock();
  if (e.repeat) return;

  if (screen === "home") {
    if (debugOpen()) return debugKey(e);
    if (e.code === "KeyD") return openDebug();
    if (e.code === "Enter" || e.code === "Space") ui.continueBtn.click();
    return;
  }

  keys.add(e.code);
  if (e.code === "Escape") return goHome();
  if (e.code === "Space") edges.jump = true;
  if (e.code === "KeyR") startLevel(levelIndex);
  if (e.code === "KeyE" || e.code === "ShiftLeft") edges.release = true;
  if (e.code === "KeyQ") edges.swap = true;
  if (e.code === "Enter" && game.status === "won" && levelIndex === LEVELS.length - 1) goHome();
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());
window.addEventListener("pointermove", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
$("app").addEventListener("pointerdown", (e) => {
  if (screen !== "playing") return;
  sfx.unlock();
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  // Ctrl-click is how a Mac trackpad right-clicks; treat it as "let go", not "fire".
  if (e.button === 2 || (e.button === 0 && e.ctrlKey)) edges.release = true;
  else if (e.button === 0) edges.fire = true;
});
window.addEventListener("contextmenu", (e) => e.preventDefault());

const held = (...codes: string[]) => codes.some((c) => keys.has(c));

// ------------------------------------------------------------------ loop

renderer.build(game);
setScreen("home");
let last = performance.now();
let acc = 0;

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (screen === "home") {
    // The chamber idles behind the menu while the camera drifts.
    const p = game.player;
    const t = now / 1000;
    const drift = { x: p.x + Math.sin(t * 0.25) * 12, y: p.y + 2 + Math.sin(t * 0.17) * 3 };
    renderer.update(game, dt, drift, { cursor: false });
    requestAnimationFrame(frame);
    return;
  }

  const aim = renderer.screenToWorld(mouse.x, mouse.y);
  const input: Input = {
    left: held("KeyA", "ArrowLeft"),
    right: held("KeyD", "ArrowRight"),
    up: held("KeyW", "ArrowUp"),
    down: held("KeyS", "ArrowDown"),
    jump: edges.jump,
    fire: edges.fire,
    release: edges.release,
    swap: edges.swap,
    aimX: aim.x,
    aimY: aim.y,
  };

  acc += dt;
  while (acc >= STEP) {
    game.step(STEP, input);
    input.jump = input.fire = input.release = input.swap = false;
    edges.jump = edges.fire = edges.release = edges.swap = false;
    acc -= STEP;
  }

  for (const e of game.events) {
    sfx.play(e);
    renderer.onEvent(e, game);
  }
  game.events.length = 0;

  if (game.time > 8) ui.hint.classList.add("faded");
  if (game.status === "dead" && game.statusTime > 0.9) startLevel(levelIndex);
  if (game.status === "won") {
    const lastLevel = levelIndex === LEVELS.length - 1;
    if (!ui.overlay.classList.contains("show")) {
      ui.overlayTitle.textContent = lastLevel ? "The ruins fall quiet" : "Chamber cleared";
      ui.overlaySub.textContent = lastLevel
        ? "Every chamber is cleared. Press Enter to return home."
        : `Next: ${LEVELS[levelIndex + 1]!.name}`;
      ui.overlay.classList.add("show");
      if (lastLevel && !debugRun) {
        progress = 0;
        save(0);
      }
    }
    if (!lastLevel && game.statusTime > 1.8) startLevel(levelIndex + 1);
    if (lastLevel && game.statusTime > 6) goHome();
  }

  updateShots();
  updateBoltKind();
  renderer.update(game, dt, aim);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
