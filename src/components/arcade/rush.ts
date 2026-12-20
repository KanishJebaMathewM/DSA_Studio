import * as T from "three";
import { sky, sparks, type World, type GameScene } from "./scene";

export type RushMode = "scored" | "practice";

export interface RushOptions {
  mode?: RushMode;
}

export interface PracticeStep {
  readonly gateLane: -1 | 0 | 1;
  readonly crystalLane: -1 | 0 | 1;
}

export const PRACTICE_SPEED = 6.2;

export const PRACTICE_SEQUENCE: readonly PracticeStep[] = [
  { gateLane: 0, crystalLane: 1 },
  { gateLane: 1, crystalLane: 0 },
  { gateLane: 0, crystalLane: -1 },
  { gateLane: -1, crystalLane: 1 },
  { gateLane: 1, crystalLane: -1 },
  { gateLane: -1, crystalLane: 0 },
];

const LANE_WIDTH = 2.08;
const ROW_SPACING = 16;

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  disposables: Array<{ dispose: () => void }>,
): T.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  draw(ctx, width, height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  disposables.push(texture);
  return texture;
}

function createLabelMaterial(
  label: string,
  bg: string,
  border: string,
  fg: string,
  disposables: Array<{ dispose: () => void }>,
): T.SpriteMaterial | null {
  const texture = createCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = bg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.roundRect(10, 10, w - 20, h - 20, 32);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.font = "900 72px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, w / 2, h / 2 + 2);
    },
    disposables,
  );
  if (!texture) return null;
  const material = new T.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  disposables.push(material);
  return material;
}

export function rush(
  { scene, update, tone, reduced }: World,
  options: RushOptions = {},
): GameScene {
  const mode: RushMode = options.mode ?? "scored";
  const isPractice = mode === "practice";
  const disposables: Array<{ dispose: () => void }> = [];
  const camera = new T.PerspectiveCamera(56, 1, 0.1, 160);
  camera.rotation.x = -0.17;
  const background = sky(
    scene,
    `
    vec3 color=mix(vec3(.99,.28,.56),vec3(.065,.04,.24),smoothstep(.62,1.02,y));
    vec2 center=p-vec2(0.,.225);
    float sun=length(center);
    color+=vec3(.38,.17,.07)*exp(-7.*sun);
    float stripes=smoothstep(.2,.23,fract(y*68.))+step(.22,p.y);
    color=mix(color,mix(vec3(1.,.22,.36),vec3(1.,1.,.57),smoothstep(.62,.86,y)),
      (1.-smoothstep(.131,.133,sun))*min(1.,stripes));
    vec2 cell=floor(p*115.);
    float rnd=fract(sin(dot(cell,vec2(13.1,78.2)))*43758.);
    color+=step(.982,rnd)*(1.-smoothstep(.0,.14,length(fract(p*115.)-.5)))*smoothstep(.8,1.,y);
  `,
  );
  scene.fog = new T.FogExp2(0xcb509a, 0.018);
  scene.add(new T.HemisphereLight(0xd1c4ff, 0xd72aff, 1.8));
  const light = new T.DirectionalLight(0xe5ffff, 2.6);
  light.position.set(-4, 7, 4);
  scene.add(light);
  const cube = new T.BoxGeometry();
  const materials = new Map<string, T.MeshBasicMaterial>();
  function box(
    parent: T.Object3D,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    if (!materials.has(color)) materials.set(color, new T.MeshBasicMaterial({ color }));
    const mesh = new T.Mesh(cube, materials.get(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  }
  const cyan = "#52fbff",
    pink = "#ff247c";
  box(scene, "#140f36", 0, -0.07, -40, 160, 0.1, 112);
  const streets = new T.GridHelper(112, 56, 0x995aff, 0x6637bd);
  streets.position.set(0, 0, -38);
  scene.add(streets);
  // Repeat the same stretch of skyline so wrapping the city never jumps.
  const skyline = Array.from({ length: 24 }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * (6.4 + Math.random() * 19),
    h: 2 + Math.random() * 12,
  }));
  const count = skyline.length * 6;
  const buildings = new T.InstancedMesh(cube, new T.MeshBasicMaterial(), count * 2);
  const transform = new T.Matrix4();
  const shade = new T.Color();
  for (let i = 0; i < count; i++) {
    const { x, h } = skyline[i % skyline.length];
    const z = 17 - i;
    buildings.setMatrixAt(i, transform.makeScale(2, h, 2).setPosition(x, h / 2, z));
    buildings.setColorAt(i, shade.set(i % 3 ? "#211649" : "#372065"));
    buildings.setMatrixAt(
      i + count,
      transform.makeScale(0.085, h, 0.085).setPosition(x - Math.sign(x), h / 2, z + 1),
    );
    buildings.setColorAt(i + count, shade.set(i % 3 ? "#894bef" : pink));
  }
  scene.add(buildings);
  for (const side of [-1, 1]) {
    box(scene, cyan, side * 3.15, 0.025, -40, 0.07, 0.05, 110);
    box(scene, pink, side * 3.38, 0.05, -40, 0.15, 0.1, 110);
    box(scene, "#9e77ff", side * 1.04, 0.012, -40, 0.03, 0.025, 110);
  }
  const ship = new T.Group();
  scene.add(ship);
  const hull = new T.Mesh(
    new T.ConeGeometry(0.64, 2.15, 5),
    new T.MeshStandardMaterial({ color: 0xb6dfff, flatShading: true }),
  );
  hull.rotation.x = -Math.PI / 2;
  hull.scale.z = 0.51;
  ship.add(hull);
  const cockpit = new T.Mesh(
    new T.OctahedronGeometry(0.39),
    new T.MeshStandardMaterial({ color: 0x352369 }),
  );
  cockpit.position.y = 0.22;
  cockpit.scale.set(0.75, 0.7, 1.65);
  ship.add(cockpit);
  const jets: T.Mesh[] = [];
  for (const side of [-1, 1]) {
    const wing = box(ship, "#9f84ff", side * 0.55, 0, 0.29, 0.32, 0.12, 1.36);
    wing.rotation.y = side * 0.49;
    box(ship, cyan, side * 0.69, 0.08, 0.6, 0.18, 0.17, 0.71);
    box(ship, "#fffaff", side * 0.69, 0.08, 0.98, 0.13, 0.12, 0.12);
    const jet = new T.Mesh(
      new T.ConeGeometry(0.115, 1.65, 10),
      new T.MeshBasicMaterial({ color: cyan, transparent: true, opacity: 0.82 }),
    );
    jet.position.set(side * 0.69, 0.08, 1.79);
    jet.rotation.x = Math.PI / 2;
    ship.add(jet);
    jets.push(jet);
  }
  box(ship, pink, 0, 0.02, 1.09, 0.72, 0.085, 0.05);
  const shadow = new T.Mesh(
    new T.CircleGeometry(1, 24),
    new T.MeshBasicMaterial({ color: 0x080616, transparent: true, opacity: 0.7 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.021;
  scene.add(shadow);
  const shipRingMat = new T.MeshBasicMaterial({
    color: 0x4ade80,
    transparent: true,
    opacity: 0.82,
    side: T.DoubleSide,
  });
  const shipRing = new T.Mesh(new T.RingGeometry(0.88, 1.06, 32), shipRingMat);
  shipRing.rotation.x = -Math.PI / 2;
  shipRing.position.y = 0.032;
  shipRing.visible = false;
  scene.add(shipRing);
  const chevronTexture = createCanvasTexture(
    128,
    256,
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 18;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const y of [84, 212]) {
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.moveTo(22, y + 32);
        ctx.lineTo(w / 2, y - 24);
        ctx.lineTo(w - 22, y + 32);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
    disposables,
  );
  if (chevronTexture) {
    chevronTexture.wrapS = T.ClampToEdgeWrapping;
    chevronTexture.wrapT = T.RepeatWrapping;
    chevronTexture.repeat.set(1, 22);
  }
  const targetStripMat = new T.MeshBasicMaterial({
    color: 0x52fbff,
    ...(chevronTexture ? { map: chevronTexture } : {}),
    transparent: true,
    opacity: chevronTexture ? 0.36 : 0.14,
    depthWrite: false,
  });
  const targetStrip = new T.Mesh(new T.PlaneGeometry(1.76, 110), targetStripMat);
  targetStrip.rotation.x = -Math.PI / 2;
  targetStrip.position.set(0, 0.018, -40);
  targetStrip.visible = isPractice;
  scene.add(targetStrip);
  const fx = sparks(scene);
  const gemGeometry = new T.OctahedronGeometry(0.49);
  const haloGeometry = new T.TorusGeometry(0.68, 0.05, 8, 28);
  const laneRingGeometry = new T.RingGeometry(0.42, 0.6, 24);
  const pylonTopGeometry = new T.ConeGeometry(0.16, 0.28, 3);
  const hazardTexture = createCanvasTexture(
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#5c0b30";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ff4d94";
      for (let x = -h; x < w + h; x += 44) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + 22, h);
        ctx.lineTo(x + 22 + h, 0);
        ctx.lineTo(x + h, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = "rgba(25, 6, 22, 0.72)";
      ctx.fillRect(0, h * 0.26, w, h * 0.48);
    },
    disposables,
  );
  const gatePanelMaterial = hazardTexture ? new T.MeshBasicMaterial({ map: hazardTexture }) : null;
  if (gatePanelMaterial) disposables.push(gatePanelMaterial);
  const gold = new T.MeshStandardMaterial({
    color: 0xffd528,
    emissive: 0xe5770b,
    flatShading: true,
  });
  const haloMaterial = new T.MeshBasicMaterial({ color: 0xfff3a3 });
  const laneRingMaterial = new T.MeshBasicMaterial({
    color: 0xffd528,
    transparent: true,
    opacity: 0.68,
    side: T.DoubleSide,
  });
  const pylonTopMaterial = new T.MeshBasicMaterial({ color: 0xfff1f7 });
  const gateBadgeMaterial = createLabelMaterial(
    "✕",
    "rgba(66, 8, 36, 0.92)",
    "#ff6ba8",
    "#fff1f7",
    disposables,
  );
  const crystalBadgeMaterial = createLabelMaterial(
    "◆",
    "rgba(49, 32, 4, 0.92)",
    "#ffd528",
    "#fff8cc",
    disposables,
  );
  const rowCount = isPractice ? PRACTICE_SEQUENCE.length : 6;
  const rows = Array.from({ length: rowCount }, (_, i) => {
    const group = new T.Group();
    const gate = new T.Group();
    group.add(gate);
    // Wide grounded barricade with diagonal hazard stripes and X icon.
    box(gate, "#96154d", 0, 0.69, 0, 1.68, 1.38, 0.45);
    if (gatePanelMaterial) {
      const panel = new T.Mesh(new T.PlaneGeometry(1.56, 1.24), gatePanelMaterial);
      panel.position.set(0, 0.69, 0.24);
      gate.add(panel);
    }
    box(gate, "#ff87b7", 0, 0.08, 0.25, 1.78, 0.16, 0.14);
    for (const side of [-1, 1]) {
      box(gate, pink, 0.8 * side, 0.69, 0.25, 0.12, 1.42, 0.11);
      box(gate, pink, 0, 0.7 + side * 0.63, 0.25, 1.69, 0.13, 0.11);
      box(gate, "#fff1f7", 0, 0.67, 0.31, 0.91, 0.116, 0.04).rotation.z = side * 0.785;
      const cap = new T.Mesh(pylonTopGeometry, pylonTopMaterial);
      cap.position.set(0.8 * side, 1.54, 0.22);
      gate.add(cap);
    }
    if (gateBadgeMaterial) {
      const gateBadge = new T.Sprite(gateBadgeMaterial);
      gateBadge.scale.set(0.68, 0.68, 1);
      gateBadge.renderOrder = 10;
      gateBadge.position.set(0, 2.08, 0.15);
      gate.add(gateBadge);
    }
    // Tall floating diamond crystal with orbiting ring and ground lane marker.
    const crystal = new T.Group();
    const gem = new T.Mesh(gemGeometry, gold);
    gem.scale.y = 1.38;
    crystal.add(gem);
    const halo = new T.Mesh(haloGeometry, haloMaterial);
    halo.rotation.x = Math.PI / 3;
    crystal.add(halo);
    const laneRing = new T.Mesh(laneRingGeometry, laneRingMaterial);
    laneRing.rotation.x = -Math.PI / 2;
    laneRing.position.y = 0.035;
    crystal.add(laneRing);
    let crystalBadge: T.Sprite | null = null;
    if (crystalBadgeMaterial) {
      crystalBadge = new T.Sprite(crystalBadgeMaterial);
      crystalBadge.scale.set(0.68, 0.68, 1);
      crystalBadge.renderOrder = 10;
      crystal.add(crystalBadge);
    }
    group.add(crystal);
    scene.add(group);
    if (isPractice) {
      const step = PRACTICE_SEQUENCE[i];
      group.position.z = -14 - i * ROW_SPACING;
      gate.position.x = step.gateLane * LANE_WIDTH;
      crystal.position.x = step.crystalLane * LANE_WIDTH;
    } else {
      group.position.z = -10 - i * ROW_SPACING;
      gate.position.x = ((i % 3) - 1) * LANE_WIDTH;
      crystal.position.x = (((i + 1) % 3) - 1) * LANE_WIDTH;
    }
    return { group, gate, crystal, gem, halo, crystalBadge, passed: false };
  });
  let lane: -1 | 0 | 1 = 0,
    score = 0,
    lives = 3,
    distance = 0,
    blink = 0,
    ended = false,
    practiceCrystals = 0,
    practiceHits = 0,
    passedCount = 0,
    feedbackTimer = 0,
    jetFlashTimer = 0;
  let practiceFeedback: { kind: "good" | "warn"; message: string } | undefined;

  function setFeedback(kind: "good" | "warn", message: string) {
    practiceFeedback = { kind, message };
    feedbackTimer = 1.6;
  }

  function flashJets(color: string, duration = 0.55) {
    jetFlashTimer = duration;
    jets.forEach((jet) => (jet.material as T.MeshBasicMaterial).color.set(color));
  }

  function emitPractice(complete = false) {
    const total = PRACTICE_SEQUENCE.length;
    const nextStep = PRACTICE_SEQUENCE[Math.min(passedCount, total - 1)];
    update({
      score: 0,
      ...(complete ? { over: true } : {}),
      practice: {
        step: Math.min(passedCount + 1, total),
        total,
        crystals: practiceCrystals,
        hits: practiceHits,
        complete,
        targetLane: complete ? lane : nextStep.crystalLane,
        lane,
        ...(practiceFeedback ? { feedback: practiceFeedback } : {}),
      },
    });
  }

  if (isPractice) emitPractice(false);
  else update({ score, lives });

  function steer(direction: number) {
    if (ended) return;
    const next = T.MathUtils.clamp(lane + direction, -1, 1) as -1 | 0 | 1;
    if (next === lane) return;
    lane = next;
    if (isPractice) {
      const currentStep = PRACTICE_SEQUENCE[Math.min(passedCount, PRACTICE_SEQUENCE.length - 1)];
      if (lane === currentStep.crystalLane) {
        setFeedback("good", "Aligned with safe lane");
      } else if (lane === currentStep.gateLane) {
        setFeedback("warn", "Barrier ahead");
      } else if (
        practiceFeedback?.kind === "good" &&
        practiceFeedback.message === "Aligned with safe lane"
      ) {
        practiceFeedback = undefined;
        feedbackTimer = 0;
      }
      emitPractice(false);
    }
  }
  return {
    camera,
    resize(aspect) {
      camera.aspect = aspect;
      const scale = Math.max(1, 0.86 / aspect);
      camera.position.set(0, 3.65 * scale, 8 * scale);
      camera.updateProjectionMatrix();
      background.aspect.value = aspect;
    },
    tick(dt, time) {
      if (ended) return;
      const speed = isPractice ? PRACTICE_SPEED : 9 + Math.min(15, time * 0.34);
      distance += dt * speed;
      streets.position.z = -38 + (distance % 2);
      buildings.position.z = distance % skyline.length;
      const offset = lane * LANE_WIDTH - ship.position.x;
      ship.position.x += offset * (1 - Math.exp(-dt * 15));
      ship.position.y = 0.63 + 0.055 * Math.sin(time * 5);
      ship.rotation.z = reduced ? 0 : -offset * 0.19;
      shadow.position.x = ship.position.x;
      if (isPractice) {
        const currentStep = PRACTICE_SEQUENCE[Math.min(passedCount, PRACTICE_SEQUENCE.length - 1)];
        const aligned = lane === currentStep.crystalLane;
        shipRing.visible = !ended && aligned;
        shipRing.position.x = ship.position.x;
        const pulse = reduced ? 1 : 1 + 0.06 * Math.sin(time * 7);
        shipRing.scale.set(pulse, pulse, 1);
        targetStrip.visible = !ended;
        targetStrip.position.x +=
          (currentStep.crystalLane * LANE_WIDTH - targetStrip.position.x) *
          (1 - Math.exp(-dt * 12));
        targetStripMat.color.set(aligned ? 0x4ade80 : 0x52fbff);
        targetStripMat.opacity = chevronTexture ? (aligned ? 0.48 : 0.32) : aligned ? 0.2 : 0.12;
        if (chevronTexture && !reduced) {
          chevronTexture.offset.y = -(time * 2.1) % 1;
        }
      }
      blink = Math.max(0, blink - dt);
      if (jetFlashTimer > 0) {
        jetFlashTimer = Math.max(0, jetFlashTimer - dt);
        if (jetFlashTimer === 0) {
          jets.forEach((jet) => (jet.material as T.MeshBasicMaterial).color.set(cyan));
        }
      }
      if (isPractice && feedbackTimer > 0) {
        feedbackTimer = Math.max(0, feedbackTimer - dt);
        if (feedbackTimer === 0 && practiceFeedback) {
          practiceFeedback = undefined;
          emitPractice(false);
        }
      }
      ship.visible = reduced || Math.cos(blink * 20) > -0.4;
      jets.forEach((jet) => (jet.scale.y = 0.96 + 0.09 * Math.sin(time * 27)));
      for (const row of rows) {
        const { group, gate, crystal, gem, halo, crystalBadge } = row;
        group.position.z += speed * dt;
        const bob = 0.9 + 0.16 * Math.sin(time * 3);
        gem.rotation.y = time * 2.4;
        gem.position.y = bob;
        halo.position.y = bob;
        halo.rotation.z = time * 1.8;
        if (crystalBadge) crystalBadge.position.set(0, bob + 1.28, 0);
        if (!row.passed && group.position.z >= 0) {
          row.passed = true;
          if (isPractice) {
            if (Math.abs(ship.position.x - gate.position.x) < 1.14) {
              practiceHits++;
              blink = 0.75;
              tone(190, 0.44, 52);
              fx.burst(ship.position, pink, reduced ? 5 : 22);
              flashJets("#ff6ba8");
              gate.visible = false;
              setFeedback("warn", "Barrier hit");
            } else if (Math.abs(ship.position.x - crystal.position.x) < 0.95) {
              practiceCrystals++;
              crystal.visible = false;
              tone(660, 0.4, 990);
              fx.burst(ship.position, "#4ade80", reduced ? 6 : 26);
              flashJets("#4ade80");
              setFeedback("good", "Crystal collected");
            } else {
              fx.burst(ship.position, "#4ade80", reduced ? 4 : 14);
              flashJets("#4ade80");
              setFeedback("good", "Barrier avoided");
            }
            passedCount++;
            const complete = passedCount >= PRACTICE_SEQUENCE.length;
            ended = complete;
            if (complete) {
              shipRing.visible = false;
              targetStrip.visible = false;
              setFeedback("good", practiceHits === 0 ? "Sequence complete" : "Practice finished");
            }
            emitPractice(complete);
          } else {
            if (Math.abs(ship.position.x - gate.position.x) < 1.14) {
              lives--;
              blink = 0.75;
              tone(190, 0.44, 52);
              fx.burst(ship.position, pink, reduced ? 5 : 30);
              gate.visible = false;
            } else {
              score++;
              if (Math.abs(ship.position.x - crystal.position.x) < 0.95) {
                score += 5;
                crystal.visible = false;
                tone(660, 0.4, 990);
                fx.burst(ship.position, "#ffdf48", reduced ? 6 : 26);
              }
            }
            ended = lives === 0;
            update({ score, lives, over: ended });
          }
        }
        if (!isPractice && group.position.z > 20) {
          group.position.z -= rows.length * ROW_SPACING;
          row.passed = false;
          gate.visible = crystal.visible = true;
          const laneIndex = Math.floor(Math.random() * 3);
          gate.position.x = (laneIndex - 1) * LANE_WIDTH;
          crystal.position.x =
            (((laneIndex + 1 + Math.floor(Math.random() * 2)) % 3) - 1) * LANE_WIDTH;
        }
      }
      fx.step(dt);
    },
    key(code) {
      if (code === "ArrowLeft" || code === "KeyA") steer(-1);
      if (code === "ArrowRight" || code === "KeyD") steer(1);
    },
    tap(x, _y, drag) {
      if (!drag) steer(x > 0 ? 1 : -1);
    },
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}
