// 08 · 갈아엎으라는 밭 `harvest` · 고비 (docs/scenes/02-staging.md 2절)
// tr.revisit → env.bright · cam.farm.field · 희망. 초여름 정오, 포기는 onion.ripe(기본 상태표).
// 진입: 계약 상인 트럭(contract) 3.0 s → 회상 young 사진 말풍선 0.8 s · pumasi 이웃 셋 둑길 2.0 s → 고비(1.2 s 멈춤, mus.crisis, 장갑 벗었다 낌).
import {
  Box3,
  CanvasTexture,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { defineEvent, type StageContext, type TargetSpec, type V3 } from '../api.ts';
import type { PlantState } from '../onions.ts';
import { ease, lerp } from '../timeline.ts';
import { drift, fire, glint, puff, steam } from './b/fx.ts';
import { group, noShadow, type Own, paper, partsMesh, prep, rad, sub, surface, type Surface, toStage, worldOf } from './b/kit.ts';
import { doll, dollWalk } from './b/npc.ts';
import { didWork, enteredWith, hasFlag, SPOT } from './b/spots.ts';
import { followSocket } from './support-a.ts';

/** 트랙터 두 번 지나감(한 번에 이랑 넷). 바퀴 골은 지나간 중심 ± 0.62 */
export const PLOW_PASSES = [
  { z: -0.5, rows: [1, 2, 3, 4] },
  { z: 1.5, rows: [5, 6, 7, 8] },
] as const;
export const TIRE_Z = [-1.12, 0.12, 0.88, 2.12] as const;
const TIRE_X0 = -3.6;
const TIRE_LEN = 7.4;
/**
 * 갈아엎는 동안 트랙터 중심이 오가는 한계(길이 2.6 m). 동쪽 끝은 원두막(x 3.66~)·솥(x 3.9~)에, 서쪽 끝은 분무기 흔적(x ~−3.7)에
 * 닿지 않는다. 바퀴 골 끝은 이 사이를 이랑 끝까지 따라가며 차체 밑에 가려진다.
 */
const PLOW_CENTER = 2.3;
/** 계약 상인이 실어 가는 앞쪽 이랑 */
const CONTRACT_ROWS = [5, 6, 7, 8] as const;
/** 8C 병 탁자 위 병 6개(탁자 기준 z 간격) */
const JAR_DZ = [-0.4, -0.24, -0.08, 0.08, 0.24, 0.4] as const;
const PARCEL_AT = [
  [5.15, 0, 2.55, 8],
  [5.55, 0, 2.6, -10],
  [5.35, 0.26, 2.57, 20],
  [5.95, 0, 2.5, 4],
  [5.75, 0.26, 2.52, -16],
] as const;

/** 포기가 있는 이랑(보리 제외) */
export function plowRows(ctx: StageContext): number[] {
  const out: number[] = [];
  for (let r = 1; r <= 8; r++) if (ctx.farm?.onions.row(r) !== 'barley') out.push(r);
  return out;
}

/** 바퀴 골 하나(왼쪽 끝이 원점, scale.x로 자란다) */
export function tireStrip(ctx: StageContext, own: Own, z: number): Mesh {
  let map: CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 32;
    const g = c.getContext('2d');
    if (g) {
      g.clearRect(0, 0, 64, 32);
      g.fillStyle = 'rgba(52, 36, 30, 0.55)';
      g.fillRect(0, 3, 64, 26);
      g.fillStyle = 'rgba(30, 20, 16, 0.75)';
      // 굵은 바퀴 마디(V자)
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.moveTo(i * 16 + 2, 4);
        g.lineTo(i * 16 + 10, 16);
        g.lineTo(i * 16 + 2, 28);
        g.lineTo(i * 16 + 7, 28);
        g.lineTo(i * 16 + 15, 16);
        g.lineTo(i * 16 + 7, 4);
        g.fill();
      }
      map = own(new CanvasTexture(c));
      map.colorSpace = SRGBColorSpace;
      map.wrapS = RepeatWrapping;
      map.repeat.set(TIRE_LEN / 0.3, 1);
    }
  }
  const mat = own(new MeshStandardMaterial({ color: '#ffffff', map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const geo = own(new PlaneGeometry(TIRE_LEN, 0.32));
  geo.rotateX(-Math.PI / 2);
  geo.translate(TIRE_LEN / 2, 0, 0);
  const m = new Mesh(geo, mat);
  m.name = 'fx.tire-strip';
  m.position.set(TIRE_X0, 0.135, z);
  m.renderOrder = 1;
  m.receiveShadow = true;
  m.raycast = () => {};
  void ctx;
  return m;
}

/** 무대 좌표 행렬(층·흔적 층은 무대 뿌리 원점에 있다) */
function stageMatrix(ctx: StageContext, o: Object3D): Matrix4 {
  ctx.stageRoot.updateWorldMatrix(true, false);
  o.updateWorldMatrix(true, false);
  return new Matrix4().copy(ctx.stageRoot.matrixWorld).invert().multiply(o.matrixWorld);
}

/**
 * 저장고 문 열린 모습. 밭 노드(문)는 바꾸지 않고(다음 판·복원에 남지 않게) 문 앞에 어두운 문간 판과
 * 바깥으로 열린 문 복제를 둔다. 돌려주는 값: { door 복제(경첩 원점), gap 문간 판 }
 */
export function openStoreDoor(ctx: StageContext, own: Own, parent: Object3D): { door: Object3D; gap: Mesh } | null {
  const src = ctx.farm?.node('bld.cold-store.door');
  if (!src) return null;
  const door = src.clone(true);
  door.traverse((o) => {
    delete o.userData.choice;
    o.raycast = () => {};
  });
  door.name = 'trace.store-door';
  door.userData.id = 'trace.store-door';
  stageMatrix(ctx, src).decompose(door.position, door.quaternion, door.scale);
  door.position.z += 0.012;
  door.userData.baseRotY = door.rotation.y;
  parent.add(door);
  // 문간(닫힌 문 바로 앞의 어두운 판)
  const box = new Box3().setFromObject(src, true);
  const lo = toStage(ctx, box.min);
  const hi = toStage(ctx, box.max);
  const w = Math.max(0.4, Math.abs(hi.x - lo.x) - 0.02);
  const h = Math.max(0.8, Math.abs(hi.y - lo.y) - 0.02);
  const mat = own(new MeshStandardMaterial({ color: '#1a1512', emissive: '#e8c766', emissiveIntensity: 0.18, roughness: 1 }));
  const geo = own(new PlaneGeometry(w, h));
  const gap = new Mesh(geo, mat);
  gap.name = 'trace.store-gap';
  gap.userData.id = 'trace.store-gap';
  gap.position.set((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, Math.max(lo.z, hi.z) + 0.006);
  gap.raycast = () => {};
  parent.add(gap);
  return { door, gap };
}

/** 문 복제를 바깥으로 연 각도(경첩 왼쪽, 바깥 열림) */
export const STORE_OPEN = -1.65;

/** 병 이름표(글자 없음: 크림 바탕, 붉은 테, 양파 그림) */
export function drawJarLabel(s: Surface, i: number): void {
  const { g, w, h } = s;
  paper(g, w, h, '#fbf3e2');
  g.strokeStyle = '#b8553a';
  g.lineWidth = Math.max(3, w * 0.06);
  g.strokeRect(4, 4, w - 8, h - 8);
  g.fillStyle = i % 2 ? '#b3622f' : '#c87a3e';
  g.beginPath();
  g.ellipse(w / 2, h * 0.58, w * 0.18, h * 0.2, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#6f8f3f';
  g.lineWidth = Math.max(2, w * 0.04);
  g.beginPath();
  g.moveTo(w / 2, h * 0.38);
  g.quadraticCurveTo(w / 2 - 4, h * 0.2, w / 2 - 10, h * 0.14);
  g.stroke();
  s.update();
}

export interface JarTable {
  readonly root: Object3D;
  readonly jars: readonly Object3D[];
  readonly labels: readonly Object3D[];
}

/** 8C 병 탁자(긴 쪽이 z)와 병 6개. labeled개까지 이름표를 붙인 상태 */
export function jarTable(ctx: StageContext, own: Own, parent: Object3D, labeled: number): JarTable {
  const root = group('prop.jar-table');
  root.position.set(SPOT.jarTable[0], 0, SPOT.jarTable[2]);
  root.add(
    partsMesh(own, ctx, 'prop.jar-table.body', (b) => {
      b.box([0.56, 0.04, 1.05], [0, 0.72, 0], 'wood-light', { round: 0.01 });
      for (const [x, z] of [[-0.24, -0.47], [0.24, -0.47], [-0.24, 0.47], [0.24, 0.47]] as const) b.box([0.05, 0.7, 0.05], [x, 0.35, z], 'wood');
    }, { cast: true }),
  );
  // 이름표 그림 하나를 여섯 병이 함께 쓴다(드로 콜 절약을 위해 재질 하나).
  let label: Surface | null = null;
  const labels: Object3D[] = [];
  const jars: Object3D[] = [];
  JAR_DZ.forEach((dz, i) => {
    const jar = noShadow(prep(ctx.instance('prop.jar')));
    jars.push(jar);
    jar.position.set(-0.05, 0.74, dz);
    jar.rotation.y = rad(90);
    root.add(jar);
    const tag = sub(jar, 'prop.jar.label');
    if (tag) {
      if (!label) label = surface(own, tag, [72, 60]);
      else tag.traverse((o) => {
        const m = o as Mesh;
        if (m.isMesh && label) m.material = label.material;
      });
      tag.visible = i < labeled;
      labels.push(tag);
    }
  });
  if (label) drawJarLabel(label, 0);
  parent.add(root);
  return { root, jars, labels };
}

/** 단골 꾸러미 상자(3 또는 5) */
export function parcels(ctx: StageContext, parent: Object3D, count: number): Object3D[] {
  return PARCEL_AT.slice(0, count).map(([x, y, z, r]) => {
    const p = noShadow(prep(ctx.instance('prop.parcel-box')));
    p.position.set(x, y, z);
    p.rotation.y = rad(r);
    p.userData.id = 'trace.processing-parcels';
    parent.add(p);
    return p;
  });
}

/** 저장고 고지서 세 장(우편함 위) */
export function billSpots(ctx: StageContext): Vector3[] {
  const box = ctx.farm?.node('prop.mailbox');
  const top = box ? toStage(ctx, worldOf(box, [0, 1.06, 0.02])) : new Vector3(-0.42, 1.06, -2.16);
  return [0, 1, 2].map((i) => top.clone().add(new Vector3(Math.sin(i * 2.1) * 0.025, 0.012 + i * 0.008, Math.cos(i * 1.7) * 0.02)));
}

export default defineEvent({
  id: 'harvest',
  stage: 'main-farm',
  camera: 'cam.farm.field',
  env: 'env.bright',
  assets: ['kit-farm-life', 'kit-villagers', 'prop.onion-sack'],

  setup(ctx, view) {
    const farm = ctx.farm;
    ctx.sound.clearScene();
    // 6 병해 A(약을 친 판): 개구리 소리 없음
    if (ctx.hasTrace('trace.sprayer')) ctx.sound.sceneEffect('frogs-absent');
    // 양파 고르기를 했으면 창고 옆에 묶은 자루
    if (didWork(view)) {
      const sack = prep(ctx.add('prop.onion-sack', [...SPOT.workSack], { rotY: 18 }));
      sack.userData.id = 'work.sack';
    }
    // 장갑(양손 소켓을 따른다)
    const gloves = prep(ctx.instance('acc.park.gloves'));
    if (!gloves.userData.fallback) {
      for (const side of ['l', 'r'] as const) {
        const gl = sub(gloves, `acc.park.gloves.${side}`);
        if (!gl) continue;
        gl.removeFromParent();
        noShadow(gl);
        gl.name = `park.glove-${side}`;
        gl.userData.id = `park.glove-${side}`;
        ctx.layer.add(gl);
        followSocket(gl, ctx.park.socket(side === 'l' ? 'hand.l' : 'hand.r'));
      }
    }

    // A: 왼쪽 마당 트랙터(방위 90°, 밭 쪽을 본다)
    const tractor = prep(ctx.add('prop.tractor', [...SPOT.tractor], { rotY: 90 }));
    // B: 저장고 문(밭 노드). 선택 영역·표식은 저장고 기준 좌표
    const door = farm?.node('bld.cold-store.door') ?? null;
    // C: 오른쪽 마당 솥 두 개
    const pots = prep(ctx.add('prop.cauldron-pair', [...SPOT.cauldron], { rotY: -20 }));
    for (const side of ['l', 'r'] as const) {
      const lid = sub(pots, `prop.cauldron-pair.lid-${side}`);
      if (lid) noShadow(lid);
    }
    const targets: (TargetSpec | null)[] = [
      { object: tractor, focus: [SPOT.tractor[0] + 1.6, 0, SPOT.tractor[2] + 0.6] },
      door
        ? {
            object: door,
            hit: { center: [0, 1.0, 0.86], size: [1.05, 1.95, 0.45] },
            // 저장고 지붕 위는 가로 화면 윗변(HUD)에 걸려 문짝 위쪽에 둔다.
            label: [0, 1.6, 0.9],
            focus: [-1.5, 0, -1.55],
          }
        : null,
      { object: pots, focus: [SPOT.cauldron[0] - 0.6, 0, SPOT.cauldron[2] + 0.7] },
    ];
    return targets;
  },

  async enter(ctx, view) {
    const farm = ctx.farm;
    const park = ctx.park;
    // 2. 계약 상인(3.0 s): 트럭이 왼쪽 길에 서고 앞쪽 이랑 넷을 자루 여섯으로 실어 감
    if (enteredWith(view, 'contract') && farm) {
      const truck = prep(ctx.add('prop.truck', [SPOT.truck[0] - 5.5, 0, SPOT.truck[2]], { rotY: 90 }));
      const merchant = doll(ctx, 'npc.merchant', [SPOT.truck[0] + 1.3, 0, SPOT.truck[2] - 0.75], 200);
      merchant.visible = false;
      const sacks = [-1.9, -1.3, -0.7].flatMap((z) => [-0.38, 0.38].map((x) => {
        const s = prep(ctx.instance('prop.onion-sack'));
        ctx.add(s, [x, 0.72, z], { parent: truck, scale: 0.85 });
        s.visible = false;
        return s;
      }));
      ctx.signal('sfx.truck#arrive', { pan: -0.8 });
      await ctx.moveTo(truck, [...SPOT.truck], 0.8, ease.out);
      await ctx.popIn(merchant, 0.15);
      await ctx.parallel(
        farm.onions.sweep(Object.fromEntries(CONTRACT_ROWS.map((r) => [r, 'none' as PlantState])), ctx.run, 1.3),
        (async () => {
          for (const [i, s] of sacks.entries()) {
            ctx.signal('sfx.sack.drop', { pan: -0.7, gainDb: -6 - (i % 2) * 2 });
            void ctx.popIn(s, 0.15);
            await ctx.wait(0.22);
          }
        })(),
      );
      await ctx.popOut(merchant, 0.12);
      ctx.signal('sfx.truck#depart', { pan: -0.8 });
      await ctx.moveTo(truck, [SPOT.truck[0] - 6.5, 0, SPOT.truck[2]], 0.6, ease.in);
      truck.visible = false;
    }
    // 3. 회상 young(사진 말풍선 0.8 s) · pumasi(이웃 셋이 둑길을 따라 와서 둑 오른쪽에 섬 2.0 s)
    const echoes: Promise<unknown>[] = [];
    if (hasFlag(view, 'young')) {
      ctx.signal('sfx.phone.ring#notify', { pan: ctx.panOf(park.position), gainDb: -6 });
      echoes.push(ctx.bubble('photo', park.root, 0.8));
    }
    if (hasFlag(view, 'pumasi')) {
      const spots: readonly V3[] = [
        [2.35, 0, 3.42],
        [2.95, 0, 3.5],
        [3.55, 0, 3.4],
      ];
      spots.forEach((to, i) => {
        const n = doll(ctx, `npc.neighbor-${i + 1}`, [6.6 + i * 0.5, 0, 3.6], 270);
        n.userData.id = `echo.neighbor-${i + 1}`;
        echoes.push(
          (async () => {
            await dollWalk(ctx, n, to, 1.6 + i * 0.15);
            n.rotation.y = rad(200 - i * 10);
          })(),
        );
      });
    }
    if (echoes.length) await Promise.all(echoes);
    // 4. 고비: 1.2 s 멈춤 → 고비 음악 → 장갑을 벗었다 낀다(0.4 s × 2)
    await ctx.wait(1.2);
    ctx.sound.sceneMusic('mus.crisis', { fadeSeconds: 1.2 });
    const gl = ctx.node('park.glove-l');
    park.play('lift', 0.2, { timeScale: 0.0001 });
    for (let i = 0; i < 2; i++) {
      if (gl) gl.visible = false;
      await ctx.wait(0.4);
      if (gl) gl.visible = true;
      await ctx.wait(0.4);
    }
    if (gl) gl.visible = true;
    park.play('idle', 0.3);
  },

  async preview(ctx, targetId, index) {
    if (!targetId || index === null) return;
    const spec = ctx.target(targetId);
    if (!spec) return;
    if (index === 0) {
      // 배기 연기 한 번
      const exhaust = toStage(ctx, worldOf(spec.object, [0.22, 1.66, 0.74]));
      ctx.signal('sfx.tractor#puff', { pan: ctx.panOf(exhaust) });
      puff(ctx, exhaust, 10, '#5d5650', 1.1, 0.12, 0.9);
      await ctx.bob(spec.object, 0.03, 0.35);
    } else if (index === 1) {
      // 손잡이 반짝, 냉각기 소리
      const handle = toStage(ctx, worldOf(spec.object, [0.72, 1.0, 0.06]));
      ctx.signal('sfx.cooler.hum', { pan: ctx.panOf(handle), gainDb: -4 });
      glint(ctx, handle, 8, '#fff4d0', 0.06);
      await ctx.wait(0.5);
    } else {
      // 솥뚜껑이 달그락
      ctx.signal('sfx.lid.rattle', { pan: ctx.panOf(spec.object.position) });
      const lids = [sub(spec.object, 'prop.cauldron-pair.lid-l'), sub(spec.object, 'prop.cauldron-pair.lid-r')];
      await ctx.tween(
        0.55,
        (k) => {
          lids.forEach((l, i) => {
            if (!l) return;
            l.rotation.z = Math.sin(k * Math.PI * 9 + i) * 0.07 * (1 - k);
            l.position.y = 0.6 + Math.abs(Math.sin(k * Math.PI * 7 + i * 1.3)) * 0.02 * (1 - k);
          });
        },
        ease.linear,
      );
      for (const l of lids) {
        if (!l) continue;
        l.rotation.z = 0;
        l.position.y = 0.6;
      }
    }
  },

  async confirm(ctx, p, index) {
    const farm = ctx.farm;
    const park = ctx.park;
    if (!farm) return;
    if (index === 0) {
      // A 4.4 s: 트랙터가 이랑을 왕복(2.4 s), 지나간 이랑은 soil.buried → 박경작이 창고 의자 장부 쪽을 봄
      const tractor = ctx.target('e08.a')?.object ?? null;
      const rows = plowRows(ctx);
      await park.walk([new Vector3(1.2, 0, 3.35)], ctx.run, { duration: 0.6, facing: 330 });
      const strips = TIRE_Z.map((z) => {
        const s = tireStrip(ctx, (r) => ctx.own(r), z);
        s.scale.x = 0.001;
        ctx.layer.add(s);
        return s;
      });
      ctx.signal('sfx.tractor#run', { pan: -0.6 });
      // 지나갈 고랑에 선 청년(5A·5C 흔적)은 둑으로 비켜서고, 이름표 말뚝은 트랙터가 지나가며 흙에 눕는다.
      const youths: Object3D[] = [];
      const stakes: Object3D[] = [];
      ctx.traceLayer.traverse((o) => {
        if (o.userData.id === 'ch.youth') youths.push(o);
        else if (o.userData.id === 'prop.name-stake') stakes.push(o);
      });
      const inBand = (o: Object3D, z: number) => Math.abs(o.position.z - z) < 0.95;
      if (tractor) {
        await ctx.moveTo(tractor, [-PLOW_CENTER, 0, PLOW_PASSES[0].z], 0.2, ease.inOut);
        for (const [pi, pass] of PLOW_PASSES.entries()) {
          const east = pi === 0;
          const mine = rows.filter((r) => (pass.rows as readonly number[]).includes(r));
          const pair = east ? [strips[0]!, strips[1]!] : [strips[2]!, strips[3]!];
          const aside = youths.filter((y) => inBand(y, pass.z));
          if (aside.length) {
            ctx.signal('sfx.step.soil', { pan: -0.4, gainDb: -6 });
            await ctx.parallel(...aside.map((y) => dollWalk(ctx, y, [y.position.x, 0, 3.0], 0.35)));
            for (const y of aside) y.rotation.y = rad(160);
          }
          const lying = stakes.filter((st) => inBand(st, pass.z) && st.rotation.x > -0.5);
          tractor.rotation.y = rad(east ? 90 : 270);
          const c0 = east ? -PLOW_CENTER : PLOW_CENTER;
          tractor.position.set(c0, 0, pass.z);
          let step = -1;
          await ctx.tween(
            1.1,
            (k) => {
              const cx = lerp(c0, -c0, k);
              tractor.position.x = cx;
              // 바퀴 골 끝(이랑 끝에서 끝까지)
              const x = east ? lerp(TIRE_X0, TIRE_X0 + TIRE_LEN, k) : lerp(TIRE_X0 + TIRE_LEN, TIRE_X0, k);
              for (const s of pair) {
                // 동쪽으로는 왼쪽 끝에서, 서쪽으로는 오른쪽 끝에서 자란다.
                s.scale.x = Math.max(0.001, k);
                s.position.x = east ? TIRE_X0 : TIRE_X0 + TIRE_LEN * (1 - k);
              }
              const front = cx + (east ? 1.3 : -1.3);
              for (const st of lying) {
                if (st.userData.plowed || (east ? front < st.position.x : front > st.position.x)) continue;
                st.userData.plowed = true;
                const r0 = st.rotation.x;
                const y0 = st.position.y;
                void ctx.tween(0.18, (q) => {
                  st.rotation.x = lerp(r0, -1.45, q);
                  st.position.y = lerp(y0, y0 - 0.04, q);
                }, ease.in);
              }
              const n = Math.floor(k * 14);
              if (n !== step) {
                step = n;
                for (const r of mine) {
                  if (east) farm.onions.removeRange(r, -3.4, x);
                  else farm.onions.removeRange(r, x, 3.4);
                }
                if (k < 1) puff(ctx, new Vector3(cx - (east ? 1.2 : -1.2), 0.1, pass.z), 4, '#7a5a48', 0.5, 0.9, 0.6);
              }
            },
            ease.linear,
          );
          farm.onions.set(Object.fromEntries(mine.map((r) => [r, 'none' as PlantState])));
          farm.setSoil(Object.fromEntries(mine.map((r) => [r, 'buried' as const])));
        }
      }
      farm.onions.set(Object.fromEntries(rows.map((r) => [r, 'none' as PlantState])));
      farm.setSoil(Object.fromEntries(rows.map((r) => [r, 'buried' as const])));
      // 장부 쪽을 본다(흔적 층의 바퀴 골이 이어 그린다)
      await park.face(new Vector3(-3.5, 0, -1.6), ctx.run, 0.4);
      await ctx.wait(0.5);
      for (const s of strips) s.visible = false;
      return;
    }
    if (index === 1) {
      // B: 자루가 저장고로 1.2 s → 가을로 1.0 s → 성공은 문이 열리며 노란 냄새, 실패는 우편함 고지서 세 장과 냉각기
      const fail = p.tracesAdded.some((t) => t.id === 'trace.storage-power-bills');
      await park.walk([new Vector3(-1.0, 0, -0.95)], ctx.run, { duration: 0.6, facing: 200 });
      const sacks = [0, 1, 2].map((i) => {
        const s = prep(ctx.add('prop.onion-sack', [-0.6 + i * 0.35, 0, -0.6 + (i % 2) * 0.2], { rotY: i * 25, scale: 0.85 }));
        s.visible = false;
        return s;
      });
      await ctx.parallel(...sacks.map((s) => ctx.popIn(s, 0.15)));
      ctx.signal('sfx.sack.drop', { pan: -0.2 });
      await ctx.parallel(
        ...sacks.map((s, i) =>
          (async () => {
            await ctx.wait(i * 0.15);
            await ctx.moveTo(s, [-1.5 + (i - 1) * 0.2, 0, -1.95], 0.75, ease.inOut);
            await ctx.popOut(s, 0.12);
          })(),
        ),
      );
      // 가을(포기는 거두어 비고 감나무에 감)
      farm.setSeason('autumn');
      await ctx.parallel(
        ctx.envTo('env.dusk', 1.0),
        farm.onions.sweep(Object.fromEntries(plowRows(ctx).map((r) => [r, 'none' as PlantState])), ctx.run, 1.0),
      );
      if (!fail) {
        const opened = openStoreDoor(ctx, (r) => ctx.own(r), ctx.layer);
        ctx.signal('sfx.store.door', { pan: -0.3 });
        if (opened) {
          const gm = opened.gap.material as MeshStandardMaterial;
          await ctx.tween(0.8, (k) => {
            opened.door.rotation.y = lerp(0, STORE_OPEN, k) + ((opened.door.userData.baseRotY as number | undefined) ?? 0);
            gm.emissiveIntensity = 0.18 * k;
          }, ease.out);
        }
        drift(ctx, new Vector3(-1.5, 0.9, -2.05), 26, '#ecd27a', { spread: 0.35, push: new Vector3(0, 0.05, 0.9), alpha: 0.55, life: 1.6 });
        await ctx.wait(0.6);
        if (opened) {
          opened.door.visible = false;
          opened.gap.visible = false;
        }
      } else {
        const spots = billSpots(ctx);
        for (const [i, at] of spots.entries()) {
          const bill = noShadow(prep(ctx.add('prop.bill', [at.x, at.y + 0.35, at.z], { rotY: (i - 1) * 14 })));
          ctx.signal('sfx.paper.flutter', { pan: ctx.panOf(at), gainDb: -6 });
          await ctx.moveTo(bill, [at.x, at.y, at.z], 0.25, ease.in);
          bill.visible = false;
          bill.userData.drop = true;
          await ctx.wait(0.05);
        }
        ctx.sound.sceneEffect('cooler-bed');
        ctx.signal('sfx.cooler.hum', { pan: -0.3 });
        await ctx.wait(0.6);
      }
      return;
    }
    // C 4.4 s: 걸어가 솥을 걸고 불을 붙임(불·김) → 병 6개에 이름표가 0.2 s씩(box면 전화 세 번 → 꾸러미 상자)
    const box = hasFlag(ctx.view, 'box');
    const pots = ctx.target('e08.c')?.object ?? null;
    if (box) {
      for (let i = 0; i < 3; i++) {
        ctx.signal('sfx.phone.ring#notify', { pan: ctx.panOf(park.position), gainDb: -6 - i });
        void ctx.bubble('phone', park.root, 0.45);
        await ctx.wait(0.3);
      }
    }
    await park.walk([new Vector3(3.2, 0, 2.2), new Vector3(3.95, 0, 2.5)], ctx.run, { duration: 0.9, facing: 70, sound: 'sfx.step.soil' });
    ctx.signal('sfx.lid.rattle', { pan: 0.7 });
    await park.gesture('work', ctx.run, 0.35);
    ctx.signal('sfx.fire.light', { pan: 0.7 });
    const at = (local: V3) => (pots ? toStage(ctx, worldOf(pots, local)) : new Vector3(SPOT.cauldron[0], 0.15, SPOT.cauldron[2]));
    const table = jarTable(ctx, (r) => ctx.own(r), ctx.layer, 0);
    table.root.visible = false;
    await ctx.parallel(
      fire(ctx, at([-0.34, 0.14, 0.36]), 2.4),
      fire(ctx, at([0.34, 0.14, 0.36]), 2.4),
      steam(ctx, at([-0.34, 0.75, 0]), 2.4, { rate: 0.09 }),
      steam(ctx, at([0.34, 0.75, 0]), 2.4, { rate: 0.11 }),
      (async () => {
        await ctx.popIn(table.root, 0.2);
        for (const tag of table.labels) {
          tag.visible = true;
          ctx.signal('sfx.label', { pan: 0.85, gainDb: -6 });
          glint(ctx, toStage(ctx, worldOf(tag)), 3, '#fff2c8', 0.04);
          await ctx.wait(0.2);
        }
        if (box) {
          const n = ctx.hasTrace('trace.ledger-customer-addresses') ? 5 : 3;
          const ps = parcels(ctx, ctx.layer, n);
          for (const q of ps) q.visible = false;
          for (const q of ps) {
            ctx.signal('sfx.box.fold#stack', { pan: 0.85, gainDb: -6 });
            void ctx.popIn(q, 0.15);
            await ctx.wait(0.12);
          }
        }
      })(),
    );
    // 흔적(trace.processing-pots)이 같은 자리에 솥·탁자·병을 놓는다.
    table.root.visible = false;
    if (pots) pots.visible = false;
    ctx.layer.traverse((o) => {
      if (o.userData.id === 'trace.processing-parcels') o.visible = false;
    });
  },

  exit(ctx) {
    ctx.park.play('idle', 0);
  },
});
