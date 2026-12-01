import * as THREE from "three";

import type { Game, GameEvent, Tile, TileKind } from "./game";
import * as TX from "./textures";

/** Rune channel colors: teal, violet, gold. Shared with the HUD. */
export const CHANNEL_COLORS = [0x4ff0c8, 0xc28cff, 0xffc94a];

/** The winch bolt's steel-blue accent (fletching and loaded bolt; the HUD pill matches it in style.css). */
const WINCH_COLOR = 0x6fc3d6;

const std = (color: number, roughness = 0.85, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

interface Item {
  x: number;
  y: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color?: number;
}

interface Particle {
  mesh: THREE.Mesh;
  v: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
  max: number;
  gravity: number;
  size: number;
}

const SOLID_LOOK: TileKind[] = ["stone", "wood", "rotten", "target", "gate"];

// ------------------------------------------------------------------ player model

class PlayerModel {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private legL = new THREE.Group();
  private legR = new THREE.Group();
  private scarfTail: THREE.Mesh;
  readonly bowPivot = new THREE.Group();
  private bow = new THREE.Group();
  private loaded: THREE.Object3D;
  private loadedMat = std(0xcfb48a);
  private walk = 0;
  private squash = 1;

  constructor() {
    const cloak = std(0xb6533a);
    const hood = std(0x99432e);
    const skin = std(0xf1cfa6, 0.7);
    const dark = std(0x3b2a22);
    const scarf = std(0xe7b54a, 0.7);
    const woodM = std(0x7d4f28, 0.7);
    const iron = std(0x50545a, 0.4, 0.7);

    for (const [leg, x] of [
      [this.legL, -0.09],
      [this.legR, 0.09],
    ] as const) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.24, 0.11), dark);
      m.position.y = -0.11;
      leg.add(m);
      leg.position.set(x, -0.21, 0);
      this.body.add(leg);
    }
    const cl = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.62, 12), cloak);
    cl.position.y = -0.02;
    this.body.add(cl);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), hood);
    head.position.y = 0.36;
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12), skin);
    face.position.set(0.07, 0.34, 0.1);
    const eyeG = new THREE.SphereGeometry(0.022, 8, 6);
    const e1 = new THREE.Mesh(eyeG, dark);
    e1.position.set(0.17, 0.37, 0.14);
    const e2 = new THREE.Mesh(eyeG, dark);
    e2.position.set(0.1, 0.37, 0.2);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 8), hood);
    tip.position.set(-0.14, 0.47, 0);
    tip.rotation.z = 1.0;
    const sc = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 6, 14), scarf);
    sc.position.y = 0.2;
    sc.rotation.x = Math.PI / 2;
    this.scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.04), scarf);
    this.scarfTail.geometry.translate(-0.14, 0, 0);
    this.scarfTail.position.set(-0.1, 0.2, -0.05);
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.36, 8), woodM);
    quiver.position.set(-0.19, 0.06, -0.12);
    quiver.rotation.z = -0.4;
    this.body.add(head, face, e1, e2, tip, sc, this.scarfTail, quiver);
    this.body.traverse((o) => (o.castShadow = true));

    // Crossbow, aimed independently of the body.
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.08), woodM);
    stock.position.x = 0.17;
    const prod = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 5, 16, Math.PI * 0.9), iron);
    prod.rotation.z = -0.45 * Math.PI;
    prod.position.x = 0.19;
    const string = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.4, 0.012), std(0xe8dcc0));
    string.position.x = 0.22;
    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), this.loadedMat);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(0.32, 0.05, 0);
    this.loaded = bolt;
    this.bow.add(stock, prod, string, bolt);
    this.bow.traverse((o) => (o.castShadow = true));
    this.bowPivot.position.set(0.02, 0.12, 0.34);
    this.bowPivot.add(this.bow);

    this.root.add(this.body, this.bowPivot);
  }

  update(g: Game, dt: number, aimAngle: number, time: number) {
    const p = g.player;
    this.root.position.set(p.x, p.y, 0);
    this.body.scale.x = p.facing;
    this.bowPivot.rotation.z = aimAngle;
    this.bow.scale.y = Math.cos(aimAngle) < 0 ? -1 : 1;
    this.loaded.visible = g.shotsLeft > 0 && (!g.bolt || g.bolt.state === "retracting");
    this.loadedMat.color.setHex(g.boltKind === "winch" ? WINCH_COLOR : 0xcfb48a);

    const speed = Math.abs(p.vx);
    if (p.grounded && speed > 0.3) {
      this.walk += speed * dt * 2.4;
      const a = Math.sin(this.walk * Math.PI) * 0.7 * Math.min(1, speed / 4);
      this.legL.rotation.z = a;
      this.legR.rotation.z = -a;
      this.body.position.y = Math.abs(Math.sin(this.walk * Math.PI)) * 0.04;
    } else if (!p.grounded) {
      this.legL.rotation.z = THREE.MathUtils.lerp(this.legL.rotation.z, 0.45, 0.2);
      this.legR.rotation.z = THREE.MathUtils.lerp(this.legR.rotation.z, -0.3, 0.2);
      this.body.position.y = 0;
    } else {
      this.legL.rotation.z *= 0.8;
      this.legR.rotation.z *= 0.8;
      this.body.position.y = 0;
    }
    // Lean into motion, scarf trails behind.
    const lean = THREE.MathUtils.clamp(-p.vx * 0.025, -0.35, 0.35);
    this.body.rotation.z = THREE.MathUtils.lerp(this.body.rotation.z, lean, 0.15);
    this.scarfTail.rotation.z = 0.3 + Math.min(1.2, Math.hypot(p.vx, p.vy) * 0.08) * 0.6 + Math.sin(time * 9) * 0.12;
    this.squash = THREE.MathUtils.lerp(this.squash, 1, 0.15);
    this.body.scale.y = this.squash;
  }

  land(strength: number) {
    this.squash = 1 - Math.min(0.3, strength * 0.015);
  }

  hand(out: THREE.Vector3) {
    this.root.updateMatrixWorld(true);
    return this.bowPivot.localToWorld(out.set(0.42, 0, 0));
  }
}

function makeBolt(winch = false) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6),
    winch ? std(0x8c949c, 0.4, 0.7) : std(0xcfb48a, 0.6),
  );
  shaft.rotation.z = Math.PI / 2;
  shaft.position.x = -0.32;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), std(0x9aa0a6, 0.35, 0.8));
  tip.rotation.z = -Math.PI / 2;
  tip.position.x = 0.02;
  const fl = std(winch ? WINCH_COLOR : 0xc2412d, 0.8);
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.01), fl);
    f.position.set(-0.56, s * 0.04, 0);
    f.rotation.z = s * 0.3;
    g.add(f);
  }
  g.add(shaft, tip);
  if (winch) {
    // A little drum near the tail: the winch's reel.
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 8), std(0x3a3d42, 0.45, 0.7));
    drum.rotation.z = Math.PI / 2;
    drum.position.x = -0.42;
    g.add(drum);
  }
  g.traverse((o) => (o.castShadow = true));
  return g;
}

// ------------------------------------------------------------------ renderer

export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 500);
  private sun = new THREE.DirectionalLight(0xffe0b0, 2.8);
  private world = new THREE.Group();

  private tex = {
    stone: TX.stoneTexture(),
    wall: TX.stoneTexture(true),
    wood: TX.woodTexture(),
    rotten: TX.rottenTexture(),
    crate: TX.crateTexture(),
    rune: TX.runeTexture(),
    glow: TX.glowTexture(),
    ray: TX.rayTexture(),
    leaf: TX.leafTexture(),
    blob: TX.blobTexture(),
  };
  private mat = {
    stone: new THREE.MeshStandardMaterial({ map: this.tex.stone, roughness: 0.95 }),
    wood: new THREE.MeshStandardMaterial({ map: this.tex.wood, roughness: 0.75 }),
    rotten: new THREE.MeshStandardMaterial({ map: this.tex.rotten, roughness: 1 }),
    crate: new THREE.MeshStandardMaterial({ map: this.tex.crate, roughness: 0.8 }),
    moss: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    plant: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }),
    iron: std(0x3a3d42, 0.45, 0.7),
    rope: std(0xd8b67c, 0.9),
    cable: std(0x9fb4bd, 0.4, 0.6),
    leaf: new THREE.MeshStandardMaterial({
      color: 0x5f8f3a,
      map: this.tex.leaf,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.9,
    }),
    vine: std(0x4a6b2c, 1),
    far: new THREE.MeshStandardMaterial({ color: 0xc8bfa2, roughness: 1, flatShading: true }),
    tree: new THREE.MeshStandardMaterial({ color: 0x7c9d5c, roughness: 1, flatShading: true }),
    hill: new THREE.MeshStandardMaterial({ color: 0x9db58b, roughness: 1, flatShading: true }),
  };
  private shared = new Set<THREE.Material>(Object.values(this.mat));
  private geo = {
    box: new THREE.BoxGeometry(1, 1, 1),
    tile: new THREE.BoxGeometry(1, 1, 1.6),
    tuft: new THREE.ConeGeometry(0.05, 0.28, 4),
    flower: new THREE.SphereGeometry(0.045, 6, 4),
    thorn: new THREE.ConeGeometry(0.055, 0.5, 5),
    bush: new THREE.IcosahedronGeometry(0.3, 0),
    dot: new THREE.SphereGeometry(0.075, 8, 6),
  };
  private sharedGeo = new Set<THREE.BufferGeometry>(Object.values(this.geo));

  private player = new PlayerModel();
  private boltMesh = makeBolt();
  private winchMesh = makeBolt(true);
  private rope: THREE.Mesh;
  private aimDots: THREE.InstancedMesh;
  private aimMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthTest: false });
  private reticle: THREE.Mesh;

  private crates: THREE.Mesh[] = [];
  private gates: { tile: Tile; pivot: THREE.Group; crystal: THREE.MeshStandardMaterial | null; anim: number }[] = [];
  private plates: {
    tile: Tile;
    top: THREE.Group;
    strip: THREE.MeshStandardMaterial;
    glow: THREE.Sprite;
    anim: number;
  }[] = [];
  private targets: { ch: number; disc: THREE.MeshStandardMaterial; glow: THREE.Sprite; flash: number }[] = [];
  private rotten = new Map<string, { mesh: THREE.Mesh; tile: Tile; home: THREE.Vector3 }>();
  private vines: { obj: THREE.Object3D; phase: number }[] = [];
  private rays: { mesh: THREE.Mesh; phase: number }[] = [];
  private dust: THREE.Points | null = null;
  private dustBase = new Float32Array();
  private exitGlows: { sprite: THREE.Sprite; light: THREE.PointLight }[] = [];
  private particles: Particle[] = [];
  private particleMats = new Map<number, THREE.MeshStandardMaterial>();

  private camTarget = new THREE.Vector2();
  private camDist = 22;
  private time = 0;
  private raycaster = new THREE.Raycaster();
  private zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  private tmp = new THREE.Vector3();

  constructor(container: HTMLElement) {
    this.gl = new THREE.WebGLRenderer({ antialias: true });
    this.gl.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = THREE.PCFShadowMap;
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 1.05;
    container.appendChild(this.gl.domElement);

    this.scene.background = TX.skyTexture();
    this.scene.fog = new THREE.Fog(0xe9dcb4, 28, 90);

    this.scene.add(new THREE.HemisphereLight(0xdcebe6, 0x4b5638, 1.25));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -24;
    sc.right = 24;
    sc.top = 16;
    sc.bottom = -16;
    sc.near = 1;
    sc.far = 80;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    this.rope = new THREE.Mesh(new THREE.BufferGeometry(), this.mat.rope);
    this.rope.castShadow = true;
    this.aimDots = new THREE.InstancedMesh(this.geo.dot, this.aimMat, 90);
    this.aimDots.count = 0;
    this.aimDots.frustumCulled = false;
    this.aimDots.renderOrder = 9;
    this.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.22, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false }),
    );
    this.reticle.renderOrder = 10;
    this.scene.add(this.player.root, this.boltMesh, this.winchMesh, this.rope, this.aimDots, this.reticle, this.world);

    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  resize() {
    const w = innerWidth;
    const h = innerHeight;
    this.gl.setSize(w, h);
    this.camera.aspect = w / h;
    // Keep roughly 30 tiles across on wide screens, more height on tall ones.
    this.camDist = this.camera.aspect < 1.4 ? 22 * (1.4 / this.camera.aspect) ** 0.6 : 22;
    this.camera.updateProjectionMatrix();
  }

  screenToWorld(cx: number, cy: number) {
    const ndc = new THREE.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.zPlane, this.tmp);
    return hit ? { x: hit.x, y: hit.y } : { x: 0, y: 0 };
  }

  // ---------------------------------------------------------------- level build

  build(g: Game) {
    this.scene.remove(this.world);
    this.world.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry && !this.sharedGeo.has(m.geometry)) m.geometry.dispose();
      const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
      for (const mt of mats) if (!this.shared.has(mt)) mt.dispose();
      if ((o as THREE.PointLight).isPointLight) (o as THREE.PointLight).dispose();
    });
    this.world = new THREE.Group();
    this.scene.add(this.world);
    this.crates = [];
    this.gates = [];
    this.plates = [];
    this.targets = [];
    this.rotten.clear();
    this.vines = [];
    this.rays = [];
    this.exitGlows = [];
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];

    const r = TX.rng(1234 + g.w * 7 + g.h * 31);
    this.buildBackdrop(g, r);
    this.buildTiles(g, r);

    for (const c of g.crates) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), this.mat.crate);
      m.castShadow = m.receiveShadow = true;
      m.position.set(c.x, c.y, 0);
      this.world.add(m);
      this.crates.push(m);
    }

    const p = g.player;
    this.camTarget.set(p.x, p.y + 1);
    this.clampCamera(g, this.camTarget);
    this.placeCamera();
  }

  private kindAt(g: Game, x: number, y: number): TileKind {
    if (y >= g.h) return "empty";
    if (y < 0) return y >= -6 ? "stone" : "empty";
    if (x < 0) return x >= -10 && g.tile(0, y)?.kind === "stone" ? "stone" : "empty";
    if (x >= g.w) return x < g.w + 10 && g.tile(g.w - 1, y)?.kind === "stone" ? "stone" : "empty";
    return g.tile(x, y)!.kind;
  }

  private buildTiles(g: Game, r: () => number) {
    const stones: Item[] = [];
    const woods: Item[] = [];
    const moss: Item[] = [];
    const tufts: Item[] = [];
    const flowers: Item[] = [];
    const thorns: Item[] = [];
    const bushes: Item[] = [];
    const c = new THREE.Color();

    for (let y = -6; y < g.h; y++) {
      for (let x = -10; x < g.w + 10; x++) {
        const kind = this.kindAt(g, x, y);
        const t = g.tile(x, y);
        const cx = x + 0.5;
        const cy = y + 0.5;
        const above = this.kindAt(g, x, y + 1);
        const below = this.kindAt(g, x, y - 1);

        if (kind === "stone") {
          const l = 0.78 + r() * 0.22;
          stones.push({
            x: cx,
            y: cy,
            z: (r() - 0.5) * 0.05,
            sz: 1 + r() * 0.05,
            color: c.setRGB(l, l * (0.98 + r() * 0.04), l * 0.94).getHex(),
          });
          if (!SOLID_LOOK.includes(above)) {
            moss.push({
              x: cx,
              y: y + 1.04,
              sx: 1.04,
              sy: 0.12,
              sz: 1.66,
              color: c.setHSL(0.24 + r() * 0.04, 0.45, 0.32 + r() * 0.08).getHex(),
            });
            const drips = r() < 0.7 ? 1 + Math.floor(r() * 2) : 0;
            for (let i = 0; i < drips; i++) {
              const h = 0.12 + r() * 0.4;
              moss.push({
                x: x + 0.15 + r() * 0.7,
                y: y + 1 - h / 2,
                z: 0.81,
                sx: 0.15 + r() * 0.35,
                sy: h,
                sz: 0.03,
                color: c.setHSL(0.25, 0.45, 0.3 + r() * 0.06).getHex(),
              });
            }
            for (let i = 0; i < 5; i++) {
              const tx = x + r();
              const tz = (r() - 0.5) * 1.5;
              const s = 0.6 + r() * 0.8;
              tufts.push({
                x: tx,
                y: y + 1.1 + 0.14 * s,
                z: tz,
                rz: (r() - 0.5) * 0.7,
                rx: (r() - 0.5) * 0.5,
                s,
                color: c.setHSL(0.22 + r() * 0.06, 0.5, 0.35 + r() * 0.12).getHex(),
              });
              if (r() < 0.08) {
                flowers.push({
                  x: tx,
                  y: y + 1.12 + 0.28 * s,
                  z: tz,
                  color: [0xfff3d6, 0xffd34d, 0xe88aa8][Math.floor(r() * 3)]!,
                });
              }
            }
          }
          // Hanging vines from ceilings inside the map.
          if (t && below !== "stone" && below !== "wood" && y > 0 && r() < 0.35)
            this.addVine(cx + (r() - 0.5) * 0.7, y, r);
        } else if (kind === "wood") {
          woods.push({ x: cx, y: cy, color: c.setScalar(0.92 + r() * 0.08).getHex() });
        } else if (!t) {
          // Filler outside the map is only ever stone, handled above.
        } else if (kind === "rotten") {
          const m = new THREE.Mesh(this.geo.tile, this.mat.rotten);
          m.position.set(cx, cy, 0);
          m.castShadow = m.receiveShadow = true;
          this.world.add(m);
          this.rotten.set(`${x},${y}`, { mesh: m, tile: t, home: m.position.clone() });
        } else if (kind === "thorns") {
          for (let i = 0; i < 8; i++) {
            const s = 0.6 + r() * 0.7;
            thorns.push({
              x: x + 0.1 + r() * 0.8,
              y: y + 0.22 * s,
              z: (r() - 0.5) * 1.4,
              rz: (r() - 0.5) * 1.1,
              rx: (r() - 0.5) * 0.9,
              s,
              color: c.setHSL(0.9 + r() * 0.15, 0.3, 0.18 + r() * 0.08).getHex(),
            });
          }
          for (let i = 0; i < 3; i++) {
            bushes.push({
              x: x + r(),
              y: y + 0.1,
              z: (r() - 0.5) * 1.4,
              sy: 0.5,
              s: 0.7 + r() * 0.5,
              color: c.setHSL(0.27, 0.35, 0.16 + r() * 0.06).getHex(),
            });
          }
        } else if (kind === "plate") {
          this.addPlate(t, x, y);
        } else if (kind === "gate") {
          this.addGate(g, t, x, y);
        } else if (kind === "target") {
          this.addTarget(t, x, y);
        } else if (kind === "exit") {
          this.addExit(x, y);
        }
      }
    }

    this.instanced(this.geo.tile, this.mat.stone, stones);
    this.instanced(this.geo.tile, this.mat.wood, woods);
    this.instanced(this.geo.box, this.mat.moss, moss);
    this.instanced(this.geo.tuft, this.mat.plant, tufts, false);
    this.instanced(this.geo.flower, this.mat.plant, flowers, false);
    this.instanced(this.geo.thorn, this.mat.plant, thorns);
    this.instanced(this.geo.bush, this.mat.plant, bushes);
  }

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: Item[], shadows = true) {
    if (!items.length) return;
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      q.setFromEuler(e.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0));
      pos.set(it.x, it.y, it.z ?? 0);
      const s = it.s ?? 1;
      sc.set((it.sx ?? 1) * s, (it.sy ?? 1) * s, (it.sz ?? 1) * s);
      mesh.setMatrixAt(i, m.compose(pos, q, sc));
      mesh.setColorAt(i, col.set(it.color ?? 0xffffff));
    });
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    this.world.add(mesh);
  }

  private addVine(x: number, y: number, r: () => number) {
    const len = 0.6 + r() * 2;
    const obj = new THREE.Group();
    obj.position.set(x, y, -0.35 + r() * 0.2);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.012, len, 4), this.mat.vine);
    stem.position.y = -len / 2;
    obj.add(stem);
    for (let d = 0.1; d < len; d += 0.14 + r() * 0.1) {
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.12), this.mat.leaf);
      const side = r() < 0.5 ? -1 : 1;
      leaf.position.set(side * 0.08, -d, 0.02);
      leaf.rotation.set((r() - 0.5) * 0.6, (r() - 0.5) * 0.8, side * (0.6 + r() * 0.5) - (side < 0 ? Math.PI : 0));
      obj.add(leaf);
    }
    this.world.add(obj);
    this.vines.push({ obj, phase: r() * 10 });
  }

  private glowSprite(color: number, scale: number) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.tex.glow,
        color,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    s.scale.setScalar(scale);
    return s;
  }

  private addPlate(t: Tile, x: number, y: number) {
    const color = CHANNEL_COLORS[t.ch]!;
    const grp = new THREE.Group();
    grp.position.set(x + 0.5, y, 0);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 1.5), this.mat.stone);
    base.position.y = 0.03;
    base.receiveShadow = true;
    const top = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 1.3), this.mat.stone);
    slab.castShadow = slab.receiveShadow = true;
    const strip = new THREE.MeshStandardMaterial({ color: 0x202020, emissive: color, emissiveIntensity: 0.5 });
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.045, 0.03), strip);
    s.position.set(0, 0, 0.66);
    top.add(slab, s);
    top.position.y = 0.12;
    const glow = this.glowSprite(color, 1.8);
    glow.position.set(0, 0.35, 0.7);
    grp.add(base, top, glow);
    this.world.add(grp);
    this.plates.push({ tile: t, top, strip, glow, anim: 0 });
  }

  private addGate(g: Game, t: Tile, x: number, y: number) {
    const same = (dx: number, dy: number) => {
      const n = g.tile(x + dx, y + dy);
      return n?.kind === "gate" && n.ch === t.ch;
    };
    const horizontal = same(-1, 0) || same(1, 0);
    const grp = new THREE.Group();
    grp.position.set(x + 0.5, y + 0.5, 0.2);
    if (horizontal) grp.rotation.z = Math.PI / 2;
    // Pivot at the cell's far edge so the bars retract into the wall.
    const pivot = new THREE.Group();
    pivot.position.y = 0.5;
    for (const bx of [-0.32, 0, 0.32]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1, 0.09), this.mat.iron);
      bar.position.set(bx, -0.5, 0);
      bar.castShadow = true;
      pivot.add(bar);
      if (!same(0, -1) && !horizontal) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 5), this.mat.iron);
        spike.rotation.z = Math.PI;
        spike.position.set(bx, -1.02, 0);
        pivot.add(spike);
      }
    }
    for (const cy of [-0.25, -0.75]) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 0.1), this.mat.iron);
      cross.position.y = cy;
      cross.castShadow = true;
      pivot.add(cross);
    }
    grp.add(pivot);
    this.world.add(grp);

    // A rune crystal set into the wall at the gate's end shows its channel.
    // Inverted gates (closed while the rune is lit) get a hollow, wireframe crystal.
    let crystal: THREE.MeshStandardMaterial | null = null;
    const isEnd = horizontal ? !same(-1, 0) : !same(0, 1);
    if (isEnd) {
      const color = CHANNEL_COLORS[t.ch]!;
      crystal = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1,
        roughness: 0.3,
        wireframe: t.inv,
      });
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(t.inv ? 0.17 : 0.14, 0), crystal);
      m.scale.y = 1.5;
      if (horizontal) m.position.set(x - 0.05, y + 0.5, 0.82);
      else m.position.set(x + 0.5, y + 1.05, 0.82);
      this.world.add(m);
    }
    this.gates.push({ tile: t, pivot, crystal, anim: t.on ? 1 : 0 });
  }

  private addTarget(t: Tile, x: number, y: number) {
    const color = CHANNEL_COLORS[t.ch]!;
    const block = new THREE.Mesh(this.geo.tile, this.mat.stone);
    block.position.set(x + 0.5, y + 0.5, 0);
    block.castShadow = block.receiveShadow = true;
    const disc = new THREE.MeshStandardMaterial({
      map: this.tex.rune,
      color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35),
      emissiveMap: this.tex.rune,
      emissive: color,
      emissiveIntensity: 0.8,
      roughness: 0.7,
    });
    const d = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 28), [this.mat.wood, disc, this.mat.wood]);
    d.rotation.x = Math.PI / 2;
    d.position.set(x + 0.5, y + 0.5, 0.84);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.035, 6, 28), this.mat.iron);
    ring.position.copy(d.position);
    const glow = this.glowSprite(color, 2.2);
    glow.position.set(x + 0.5, y + 0.5, 1);
    this.world.add(block, d, ring, glow);
    this.targets.push({ ch: t.ch, disc, glow, flash: 0 });
  }

  private addExit(x: number, y: number) {
    const grp = new THREE.Group();
    grp.position.set(x + 0.5, y, -0.2);
    for (const s of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.7, 0.6), this.mat.stone);
      pillar.position.set(s * 0.5, 0.85, 0);
      pillar.castShadow = pillar.receiveShadow = true;
      grp.add(pillar);
    }
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.13, 6, 18, Math.PI), this.mat.stone);
    arch.position.y = 1.7;
    arch.castShadow = true;
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.62), this.mat.stone);
    keystone.position.y = 2.22;
    const inner = new THREE.Mesh(
      new THREE.PlaneGeometry(0.76, 2.1),
      new THREE.MeshBasicMaterial({
        color: 0xfff1c8,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    inner.position.set(0, 1.05, -0.1);
    const sprite = this.glowSprite(0xffe2a0, 3.4);
    sprite.position.set(0, 1.1, 0.2);
    const light = new THREE.PointLight(0xffd99a, 6, 7, 1.6);
    light.position.set(0, 1.2, 0.8);
    grp.add(arch, keystone, inner, sprite, light);
    this.world.add(grp);
    this.exitGlows.push({ sprite, light });
  }

  private ruinWall(x0: number, x1: number, yb: number, top: number, jag: number, r: () => number, windowEvery: number) {
    const s = new THREE.Shape();
    s.moveTo(x0, yb);
    s.lineTo(x1, yb);
    let x = x1;
    let minTop = Infinity;
    while (x > x0) {
      const step = Math.min(x - x0, 1 + Math.floor(r() * 3));
      const h = top + (r() - 0.5) * jag;
      minTop = Math.min(minTop, h);
      s.lineTo(x, h);
      s.lineTo(x - step, h);
      x -= step;
    }
    s.lineTo(x0, yb);
    for (let wx = x0 + 4 + r() * 4; wx < x1 - 3; wx += windowEvery + r() * windowEvery * 0.6) {
      const ww = 0.9 + r() * 0.5;
      const wy = 1.5 + r() * Math.max(0, minTop - 6);
      if (wy + 2.2 + ww > minTop - 0.8) continue;
      const hole = new THREE.Path();
      hole.moveTo(wx - ww, wy);
      hole.lineTo(wx + ww, wy);
      hole.lineTo(wx + ww, wy + 2.2);
      hole.absarc(wx, wy + 2.2, ww, 0, Math.PI, false);
      hole.lineTo(wx - ww, wy);
      s.holes.push(hole);
    }
    return new THREE.ShapeGeometry(s);
  }

  private buildBackdrop(g: Game, r: () => number) {
    const x0 = -14;
    const x1 = g.w + 14;

    // Back wall directly behind the play area: catches shadows, frames the level.
    const wallTex = this.tex.wall;
    wallTex.repeat.set(0.34, 0.34);
    const back = new THREE.Mesh(
      this.ruinWall(x0, x1, -6, g.h * 0.72, g.h * 0.3, r, 9),
      new THREE.MeshStandardMaterial({ map: wallTex, color: 0x5a6152, roughness: 1 }),
    );
    back.position.z = -0.82;
    back.receiveShadow = true;
    this.world.add(back);

    // Moss stains on the back wall.
    const blobMat = new THREE.MeshStandardMaterial({
      map: this.tex.blob,
      color: 0x44602c,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      roughness: 1,
    });
    for (let i = 0; i < g.w * 0.6; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), blobMat);
      const s = 0.8 + r() * 1.6;
      m.scale.set(s * (1 + r()), s, 1);
      m.position.set(x0 + r() * (x1 - x0), r() * g.h * 0.7, -0.8);
      m.receiveShadow = true;
      this.world.add(m);
    }

    const mid = new THREE.Mesh(
      this.ruinWall(x0 - 10, x1 + 10, -8, g.h * 0.95, g.h * 0.6, r, 6),
      new THREE.MeshStandardMaterial({ map: wallTex, color: 0x99a08a, roughness: 1 }),
    );
    mid.position.z = -7;
    this.world.add(mid);

    // Distant colonnade.
    for (let x = x0 - 20; x < x1 + 20; x += 4 + r() * 4) {
      const h = 5 + r() * 12;
      const broken = r() < 0.4;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(broken ? 0.45 : 0.6, 0.7, h, 9), this.mat.far);
      col.position.set(x, -3 + h / 2, -18 - r() * 3);
      if (broken) col.rotation.z = (r() - 0.5) * 0.08;
      this.world.add(col);
      if (!broken) {
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 1.8), this.mat.far);
        cap.position.set(x, -3 + h + 0.25, col.position.z);
        this.world.add(cap);
        if (r() < 0.5) {
          const lintel = new THREE.Mesh(new THREE.BoxGeometry(5 + r() * 2, 0.8, 1.6), this.mat.far);
          lintel.position.set(x + 3, -3 + h + 0.8, col.position.z);
          this.world.add(lintel);
        }
      }
    }
    // Trees and hills.
    for (let x = x0 - 30; x < x1 + 30; x += 3 + r() * 5) {
      const z = -28 - r() * 8;
      const h = 3 + r() * 5;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, h, 6), this.mat.far);
      trunk.position.set(x, -3 + h / 2, z);
      this.world.add(trunk);
      for (let k = 0; k < 3; k++) {
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4 + r() * 1.6, 0), this.mat.tree);
        crown.position.set(x + (r() - 0.5) * 2, -3 + h + r() * 2, z + (r() - 0.5));
        crown.rotation.set(r() * 3, r() * 3, r() * 3);
        this.world.add(crown);
      }
    }
    for (let x = x0 - 60; x < x1 + 60; x += 14 + r() * 12) {
      const hill = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), this.mat.hill);
      hill.scale.set(14 + r() * 10, 5 + r() * 6, 6);
      hill.position.set(x, -4, -58);
      this.world.add(hill);
    }

    // Sun shafts.
    const rayMat = new THREE.MeshBasicMaterial({
      map: this.tex.ray,
      color: 0xfff0c8,
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let x = 2; x < g.w + 6; x += 6 + r() * 7) {
      const mat = rayMat.clone();
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5 + r() * 2.5, 34), mat);
      m.position.set(x, g.h * 0.5, -0.5);
      m.rotation.z = 0.42;
      this.world.add(m);
      this.rays.push({ mesh: m, phase: r() * 10 });
    }

    // Drifting pollen.
    const n = Math.floor(g.w * g.h * 0.5);
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = r() * (g.w + 8) - 4;
      pos[i * 3 + 1] = r() * (g.h + 2);
      pos[i * 3 + 2] = -0.5 + r() * 3;
    }
    this.dustBase = pos.slice();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: this.tex.glow,
        color: 0xffeab5,
        size: 0.11,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.world.add(this.dust);
  }

  // ---------------------------------------------------------------- events & fx

  onEvent(e: GameEvent, g: Game) {
    switch (e.type) {
      case "stick":
        this.burst(e.x, e.y, 8, e.crate ? 0xb07a45 : 0xc58a4e, 3, 0.06);
        break;
      case "clank":
        this.burst(e.x, e.y, 10, 0xfff0b0, 6, 0.04, true);
        break;
      case "target": {
        const color = CHANNEL_COLORS[e.ch]!;
        this.burst(e.x, e.y, 18, color, 5, 0.06, true);
        for (const t of this.targets) if (t.ch === e.ch) t.flash = 1;
        break;
      }
      case "crumble": {
        const key = `${e.tx},${e.ty}`;
        const rt = this.rotten.get(key);
        if (rt) {
          this.world.remove(rt.mesh);
          this.rotten.delete(key);
        }
        this.burst(e.tx + 0.5, e.ty + 0.5, 22, 0x5d5634, 4, 0.14);
        break;
      }
      case "land":
        this.burst(e.x, e.y, 6, 0xd9cba6, 2, 0.08);
        this.player.land(e.speed);
        break;
      case "death":
        this.burst(e.x, e.y, 26, 0xb6533a, 6, 0.09);
        break;
      case "win": {
        const p = g.player;
        this.burst(p.x, p.y + 0.5, 30, 0xffe2a0, 4, 0.06, true);
        break;
      }
    }
  }

  private burst(x: number, y: number, n: number, color: number, speed: number, size: number, glow = false) {
    let mat = this.particleMats.get(color * (glow ? -1 : 1));
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color,
        emissive: glow ? color : 0,
        emissiveIntensity: glow ? 2 : 0,
        roughness: 1,
      });
      this.particleMats.set(color * (glow ? -1 : 1), mat);
    }
    for (let i = 0; i < n; i++) {
      const mesh = new THREE.Mesh(this.geo.box, mat);
      mesh.position.set(x, y, 0.3 + Math.random() * 0.4);
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random());
      const life = 0.5 + Math.random() * 0.6;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        v: new THREE.Vector3(Math.cos(a) * s, Math.sin(a) * s + speed * 0.4, (Math.random() - 0.3) * 2),
        spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        life,
        max: life,
        gravity: glow ? 4 : 14,
        size: size * (0.6 + Math.random() * 0.8),
      });
    }
  }

  // ---------------------------------------------------------------- per frame

  update(g: Game, dt: number, aim: { x: number; y: number }, opts: { cursor?: boolean } = {}) {
    const cursor = opts.cursor !== false;
    this.time += dt;
    const t = this.time;
    const p = g.player;

    const aimAngle = Math.atan2(aim.y - (p.y + 0.12), aim.x - p.x);
    this.player.root.visible = g.status !== "dead";
    this.player.update(g, dt, aimAngle, t);
    if (g.status === "won") this.player.root.scale.setScalar(Math.max(0.01, 1 - g.statusTime * 1.2));
    else this.player.root.scale.setScalar(1);

    g.crates.forEach((c, i) => {
      this.crates[i]?.position.set(c.x, c.y, 0);
    });

    // Bolt and rope.
    const b = g.bolt;
    this.boltMesh.visible = b?.kind === "grapple";
    this.winchMesh.visible = b?.kind === "winch";
    const hand = this.player.hand(new THREE.Vector3());
    if (b) {
      const ca = Math.cos(b.angle);
      const sa = Math.sin(b.angle);
      const sink = b.state === "stuck" ? 0.12 : 0;
      const mesh = b.kind === "winch" ? this.winchMesh : this.boltMesh;
      mesh.position.set(b.x + ca * sink, b.y + sa * sink, 0);
      mesh.rotation.z = b.angle;
      this.rope.material = b.kind === "winch" ? this.mat.cable : this.mat.rope;
      const tail = new THREE.Vector3(b.x - ca * 0.5, b.y - sa * 0.5, 0);
      let sag: number;
      if (b.state === "stuck" && b.anchor) {
        const a = g.anchorPos(b.anchor);
        const slack = g.ropeLength - Math.hypot(p.x - a.x, p.y - a.y);
        sag = THREE.MathUtils.clamp(slack, 0, 3) * 0.45;
      } else if (b.state === "flying") sag = 0.15;
      else sag = 0.3;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const k = i / 16;
        const v = new THREE.Vector3().lerpVectors(hand, tail, k);
        v.y -= sag * 4 * k * (1 - k);
        if (b.state === "flying") v.y += Math.sin(k * 12 - t * 40) * 0.05 * (1 - k);
        pts.push(v);
      }
      this.rope.geometry.dispose();
      this.rope.geometry = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(pts),
        24,
        b.kind === "winch" ? 0.022 : 0.028,
        5,
        false,
      );
      this.rope.visible = true;
    } else this.rope.visible = false;

    // Aim preview.
    const showAim = cursor && g.status === "playing" && g.shotsLeft > 0 && b?.state !== "flying";
    let reticleColor = 0xffffff;
    if (showAim) {
      const pr = g.predictShot(aim.x, aim.y);
      const color =
        pr.result === "hook"
          ? 0x9dffd8
          : pr.result === "target"
            ? CHANNEL_COLORS[pr.ch]!
            : pr.result === "miss"
              ? 0xff8a6a
              : 0xb8b0a0;
      reticleColor = color;
      this.aimMat.color.setHex(color);
      const m = new THREE.Matrix4();
      let n = 0;
      const total = pr.points.length / 2;
      for (let i = 6; i < total && n < 90; i += 4) {
        const s = 1 - (i / total) * 0.5;
        m.makeScale(s, s, s).setPosition(pr.points[i * 2]!, pr.points[i * 2 + 1]!, 0.3);
        this.aimDots.setMatrixAt(n++, m);
      }
      this.aimDots.count = n;
      this.aimDots.instanceMatrix.needsUpdate = true;
    } else this.aimDots.count = 0;
    (this.reticle.material as THREE.MeshBasicMaterial).color.setHex(reticleColor);
    this.reticle.visible = cursor;
    this.reticle.position.set(aim.x, aim.y, 0.9);
    this.reticle.rotation.z = t * 0.8;

    // Mechanisms.
    for (const gt of this.gates) {
      gt.anim = THREE.MathUtils.lerp(gt.anim, gt.tile.on ? 1 : 0, 1 - Math.exp(-dt * 7));
      // Bars retract into the wall; hide them once fully open so tall gates don't leave stripes.
      gt.pivot.scale.y = Math.max(0.001, 1 - gt.anim);
      gt.pivot.visible = gt.anim < 0.97;
      // Crystals glow with their rune, whichever way the gate responds to it.
      const lit = g.channelActive(gt.tile.ch);
      if (gt.crystal) gt.crystal.emissiveIntensity = (lit ? 3 : 0.6) + Math.sin(t * 3) * 0.2;
    }
    for (const pl of this.plates) {
      pl.anim = THREE.MathUtils.lerp(pl.anim, pl.tile.on ? 1 : 0, 1 - Math.exp(-dt * 12));
      pl.top.position.y = 0.12 - pl.anim * 0.06;
      pl.strip.emissiveIntensity = 1.2 + pl.anim * 3;
      pl.glow.material.opacity = pl.anim * 0.8;
    }
    for (const tg of this.targets) {
      const on = g.toggles[tg.ch]!;
      tg.flash = Math.max(0, tg.flash - dt * 2);
      tg.disc.emissiveIntensity = (on ? 2.6 : 0.7) + tg.flash * 3;
      tg.glow.material.opacity = (on ? 0.5 : 0) + tg.flash * 0.6;
    }
    for (const rt of this.rotten.values()) {
      if (rt.tile.crumble >= 0) {
        const k = 1 - rt.tile.crumble / 1.5;
        rt.mesh.position.set(
          rt.home.x + (Math.random() - 0.5) * 0.06 * k,
          rt.home.y + (Math.random() - 0.5) * 0.04 * k - k * 0.05,
          0,
        );
      }
    }
    for (const ex of this.exitGlows) {
      ex.light.intensity = 5 + Math.sin(t * 2.3) * 1.2;
      ex.sprite.material.opacity = 0.7 + Math.sin(t * 2.3) * 0.15;
    }

    // Ambient motion.
    for (const v of this.vines) v.obj.rotation.z = Math.sin(t * 1.1 + v.phase) * 0.07;
    for (const ray of this.rays)
      (ray.mesh.material as THREE.MeshBasicMaterial).opacity = 0.07 + Math.sin(t * 0.5 + ray.phase) * 0.04;
    if (this.dust) {
      const attr = this.dust.geometry.getAttribute("position") as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        const ph = i * 0.37;
        arr[i] = this.dustBase[i]! + Math.sin(t * 0.3 + ph) * 0.6;
        arr[i + 1] = this.dustBase[i + 1]! + Math.sin(t * 0.21 + ph * 1.3) * 0.4;
      }
      attr.needsUpdate = true;
    }

    // Particles.
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pa = this.particles[i]!;
      pa.life -= dt;
      if (pa.life <= 0) {
        this.scene.remove(pa.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pa.v.y -= pa.gravity * dt;
      pa.mesh.position.addScaledVector(pa.v, dt);
      pa.mesh.rotation.x += pa.spin.x * dt;
      pa.mesh.rotation.y += pa.spin.y * dt;
      pa.mesh.scale.setScalar(pa.size * Math.min(1, (pa.life / pa.max) * 2));
    }

    // Camera follows the player with a little look-ahead toward the aim.
    const want = new THREE.Vector2(
      p.x + THREE.MathUtils.clamp((aim.x - p.x) * 0.2, -3, 3),
      p.y + 1 + THREE.MathUtils.clamp((aim.y - p.y) * 0.15, -2, 2),
    );
    this.clampCamera(g, want);
    this.camTarget.lerp(want, 1 - Math.exp(-dt * 4));
    this.placeCamera();

    this.gl.render(this.scene, this.camera);
  }

  private clampCamera(g: Game, v: THREE.Vector2) {
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * this.camDist;
    const halfW = halfH * this.camera.aspect;
    v.x = g.w + 2 > halfW * 2 ? THREE.MathUtils.clamp(v.x, halfW - 1, g.w - halfW + 1) : g.w / 2;
    const lo = halfH - 2.5;
    const hi = Math.max(lo, g.h - halfH + 1.5);
    v.y = THREE.MathUtils.clamp(v.y, lo, hi);
  }

  private placeCamera() {
    const { x, y } = this.camTarget;
    this.camera.position.set(x, y + 1.6, this.camDist);
    this.camera.lookAt(x, y, 0);
    this.sun.position.set(x - 10, y + 18, 16);
    this.sun.target.position.set(x, y, 0);
  }
}
