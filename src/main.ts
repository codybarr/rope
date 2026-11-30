import { Sfx } from "./audio";
import { Game, type Input } from "./game";
import { LEVELS } from "./levels";
import { CHANNEL_COLORS, Renderer } from "./render";

const STEP = 1 / 120;
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const $ = (id: string) => document.getElementById(id)!;
const ui = {
  num: $("lvl-num"),
  name: $("lvl-name"),
  shots: $("shots"),
  hint: $("hint"),
  overlay: $("overlay"),
  overlayTitle: $("overlay-title"),
  overlaySub: $("overlay-sub"),
};

// Rune colors drive the HUD legend too.
document.documentElement.style.setProperty("--rune", `#${CHANNEL_COLORS[0]!.toString(16).padStart(6, "0")}`);

const renderer = new Renderer($("app"));
const sfx = new Sfx();

const keys = new Set<string>();
const edges = { jump: false, fire: false, release: false };
const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
let game: Game;
let levelIndex = 0;
let shownShots = "";

const save = (i: number) => {
  try {
    localStorage.setItem("tether-ruins-level", String(i));
  } catch {
    // Storage can be blocked (private mode); remembering the level is optional.
  }
};
const load = () => {
  try {
    const v = Number(localStorage.getItem("tether-ruins-level"));
    return Number.isInteger(v) && v >= 0 && v < LEVELS.length ? v : 0;
  } catch {
    return 0;
  }
};

function startLevel(i: number) {
  levelIndex = ((i % LEVELS.length) + LEVELS.length) % LEVELS.length;
  const def = LEVELS[levelIndex]!;
  game = new Game(def);
  renderer.build(game);
  ui.num.textContent = ROMAN[levelIndex] ?? String(levelIndex + 1);
  ui.name.textContent = def.name;
  ui.hint.textContent = def.hint;
  ui.hint.classList.remove("faded");
  ui.overlay.classList.remove("show");
  shownShots = "";
  save(levelIndex);
}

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

// ------------------------------------------------------------------ input

const BLOCK = new Set(["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
window.addEventListener("keydown", (e) => {
  if (BLOCK.has(e.code)) e.preventDefault();
  sfx.unlock();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === "Space") edges.jump = true;
  if (e.code === "KeyR") startLevel(levelIndex);
  if (e.code === "KeyE" || e.code === "ShiftLeft") edges.release = true;
  if (e.code === "Enter" && game.status === "won" && levelIndex === LEVELS.length - 1) startLevel(0);
  const digit = /^Digit([1-9])$/.exec(e.code);
  if (digit && Number(digit[1]) <= LEVELS.length) startLevel(Number(digit[1]) - 1);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());
window.addEventListener("pointermove", (e) => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
window.addEventListener("pointerdown", (e) => {
  sfx.unlock();
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  if (e.button === 0) edges.fire = true;
  if (e.button === 2) edges.release = true;
});
window.addEventListener("contextmenu", (e) => e.preventDefault());

const held = (...codes: string[]) => codes.some((c) => keys.has(c));

// ------------------------------------------------------------------ loop

startLevel(load());
let last = performance.now();
let acc = 0;

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const aim = renderer.screenToWorld(mouse.x, mouse.y);
  const input: Input = {
    left: held("KeyA", "ArrowLeft"),
    right: held("KeyD", "ArrowRight"),
    up: held("KeyW", "ArrowUp"),
    down: held("KeyS", "ArrowDown"),
    jump: edges.jump,
    fire: edges.fire,
    release: edges.release,
    aimX: aim.x,
    aimY: aim.y,
  };

  acc += dt;
  while (acc >= STEP) {
    game.step(STEP, input);
    input.jump = input.fire = input.release = false;
    edges.jump = edges.fire = edges.release = false;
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
        ? "Every chamber is cleared. Press Enter to start over."
        : `Next: ${LEVELS[levelIndex + 1]!.name}`;
      ui.overlay.classList.add("show");
    }
    if (!lastLevel && game.statusTime > 1.8) startLevel(levelIndex + 1);
  }

  updateShots();
  renderer.update(game, dt, aim);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
