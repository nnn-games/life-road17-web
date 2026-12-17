// 06 · 오후의 우박 `hail` · 돌발 (docs/scenes/02-staging.md 2절)
// tr.revisit → env.bright 1.0 s → 1.5 s 만에 env.rain · cam.farm.field · 낙담. fx.hail(지름 0.03 m 과장, 600개, 9 m/s) 5 s,
// 포기는 맞는 순서대로 onion.hail-torn, 땅은 fx.hail-cover로 하얘진다. 지붕 소리가 멎으면 1.5 s 거의 무음(hail-muffle).
// 진입 효과 contract: 먹먹함 속에서 전화 말풍선 두 번.
import {
  CanvasTexture,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { defineEvent, type StageContext } from '../api.ts';
import type { PlantState } from '../onions.ts';
import { ease, lerp } from '../timeline.ts';
import { glint, puff } from './b/fx.ts';
import { paper, prep, rad, showState, sub, surface, wobbleLine } from './b/kit.ts';
import { doll, dollWalk } from './b/npc.ts';
import { enteredWith, SPOT } from './b/spots.ts';

const ROWS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
const TRIM_ROWS = [4, 5, 6, 7, 8] as const;
const HAIL_SECONDS = 5.0;
const HAIL_COUNT = 600;
const COVER_OPACITY = 0.85;

/** 보리가 아닌 이랑을 state로 */
function rowsTo(ctx: StageContext, rows: readonly number[], state: PlantState): Record<number, PlantState> {
  const out: Record<number, PlantState> = {};
  for (const r of rows) if (ctx.farm?.onions.row(r) !== 'barley') out[r] = state;
  return out;
}

/** 우박이 덮은 흰 땅(fx.hail-cover). 고랑을 메우고 두둑 흙은 드러난다. */
function hailCover(ctx: StageContext): Mesh {
  let map: CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    if (g) {
      // 고른 분포의 해시(sin을 그대로 쓰면 칸 가장자리에 몰려 바둑판 무늬가 보인다). 가장자리는 이어 그려 이음매를 없앤다.
      const hash = (n: number): number => {
        const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
        return v - Math.floor(v);
      };
      g.fillStyle = 'rgba(244, 248, 251, 0.34)';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1500; i++) {
        const x = hash(i * 2 + 1) * 256;
        const y = hash(i * 2 + 2) * 256;
        const r = 0.9 + hash(i + 7000) * 2.1;
        g.fillStyle = hash(i + 9000) < 0.35 ? 'rgba(255,255,255,0.95)' : 'rgba(226,236,243,0.8)';
        for (const dx of [-256, 0, 256]) {
          for (const dy of [-256, 0, 256]) {
            if (x + dx < -4 || x + dx > 260 || y + dy < -4 || y + dy > 260) continue;
            g.beginPath();
            g.arc(x + dx, y + dy, r, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
      map = ctx.own(new CanvasTexture(c));
      map.colorSpace = SRGBColorSpace;
      map.wrapS = RepeatWrapping;
      map.wrapT = RepeatWrapping;
      map.repeat.set(5, 3.5);
    }
  }
  const mat = ctx.own(new MeshStandardMaterial({ color: '#f6f9fb', map, transparent: true, opacity: 0, depthWrite: false, roughness: 0.55, metalness: 0 }));
  const geo = ctx.own(new PlaneGeometry(12, 8));
  geo.rotateX(-Math.PI / 2);
  const m = new Mesh(geo, mat);
  m.name = 'fx.hail-cover';
  m.userData.id = 'fx.hail-cover';
  m.position.set(0, 0.06, 0);
  m.renderOrder = 1;
  m.receiveShadow = true;
  m.raycast = () => {};
  return m;
}

function setCover(cover: Object3D | null, k: number): void {
  const m = cover as Mesh | null;
  if (!m) return;
  (m.material as MeshStandardMaterial).opacity = COVER_OPACITY * k;
  m.visible = k > 0.001;
}

/** 우박 입자(위에서 9 m/s로 쏟아지고 땅에서 잠깐 튄다) */
function hailFall(ctx: StageContext, seconds: number, count: number): Promise<void> {
  let acc = 0;
  let last = 0;
  const per = seconds / count;
  return ctx.tween(
    seconds,
    (k) => {
      const t = k * seconds;
      acc += t - last;
      last = t;
      while (acc > per) {
        acc -= per;
        ctx.emit(1, (_i, p) => {
          p.x = (Math.random() - 0.5) * 12;
          p.z = (Math.random() - 0.5) * 7.6;
          p.y = 2.6 + Math.random() * 2.4;
          p.vx = 0.6;
          p.vy = -9;
          p.vz = 0.25;
          p.life = (p.y - 0.06) / 9 + 0.25;
          p.size = 0.03;
          p.grow = 1;
          p.color = Math.random() < 0.5 ? '#ffffff' : '#dfe9f2';
          p.alpha = 0.95;
          p.gravity = 0;
          p.drag = 0;
          p.floor = 0.07;
        });
      }
    },
    ease.linear,
  );
}

/** 서류 칸을 채워 가는 그림(0~1) */
function drawClaim(g: CanvasRenderingContext2D, w: number, h: number, k: number): void {
  paper(g, w, h, '#f7efe0');
  g.strokeStyle = 'rgba(70, 60, 55, 0.55)';
  g.lineWidth = 2;
  // 칸 테두리
  for (let i = 0; i < 6; i++) g.strokeRect(14, 24 + i * 30, w - 28, 24);
  // 사진 자리
  g.fillStyle = 'rgba(120, 140, 110, 0.5)';
  g.fillRect(w - 66, 10, 50, 36);
  // 채운 칸(펜 획)
  g.strokeStyle = '#2f3b55';
  g.lineWidth = 3;
  const filled = Math.floor(k * 6.999);
  for (let i = 0; i < filled; i++) wobbleLine(g, 22, 37 + i * 30, 22 + (w - 60) * (0.55 + ((i * 37) % 30) / 100), 37 + i * 30, i + 1, 1.2);
}

export default defineEvent({
  id: 'hail',
  stage: 'main-farm',
  camera: 'cam.farm.field',
  // 맑은 하늘에서 시작해 진입 연출이 env.rain으로 바꾼다.
  env: 'env.bright',
  // kit-sort: 이 사건 뒤에 열리는 일 창(선별장)이 쓴다. 창에는 자원 목록이 없어 앞 사건이 받아 둔다(99 KB).
  assets: ['kit-weather', 'kit-farm-life', 'kit-villagers', 'kit-sort'],

  setup(ctx) {
    ctx.sound.clearScene();
    // 맑은 정오 바탕. 우박이 그치면 hail-muffle이 amb.after-hail로 바꾼다(건너뛰면 단계 기본 rain = amb.after-hail).
    if (!ctx.instant) ctx.sound.sceneAmbience('amb.bright', { fadeSeconds: 0.8 });
    ctx.farm?.setEnvSoil('normal');
    const cover = ctx.add(hailCover(ctx));
    setCover(cover, 0);

    // A: row.6 찢긴 포기 무리와 가위(작은 소품이라 1.5배)
    const shears = prep(ctx.add('prop.shears', [SPOT.hailPatch[0] + 0.15, 0.125, SPOT.hailPatch[2] + 0.2], { rotY: -35, scale: 1.5 }));
    // B: 둑 가운데 빈 모판 위 서류판
    const tray = prep(ctx.add('prop.seedling-tray', [SPOT.bank[0], 0.17, SPOT.bank[2]], { rotY: 0 }));
    showState(tray, 'empty');
    tray.visible = true;
    const form = prep(ctx.add('prop.claim-form', [SPOT.bank[0] + 0.02, 0.255, SPOT.bank[2] - 0.02], { rotY: -8, scale: 1.25 }));
    const sheet = surface((r) => ctx.own(r), sub(form, 'prop.claim-form.sheet'), [168, 216]);
    if (sheet) {
      drawClaim(sheet.g, sheet.w, sheet.h, 0);
      sheet.update();
      form.userData.sheet = sheet;
    }
    // C: 원두막 기둥의 마을 지도
    const map = prep(ctx.add('prop.neighbor-map', [SPOT.postBoard[0], SPOT.postBoard[1] - 0.225, SPOT.postBoard[2]], { rotY: 0 }));
    return [
      {
        object: shears,
        hit: { center: [SPOT.hailPatch[0], 0.25, SPOT.hailPatch[2]], size: [1.2, 0.5, 0.55] },
        label: [SPOT.hailPatch[0], 0.85, SPOT.hailPatch[2]],
        frame: { center: [SPOT.hailPatch[0], 0.12, SPOT.hailPatch[2]], width: 1.2, depth: 0.5 },
        focus: [...SPOT.hailPatch],
      },
      { object: form, extra: [tray], label: [SPOT.bank[0], 0.85, SPOT.bank[2]], focus: [SPOT.bank[0], 0, SPOT.bank[2]] },
      { object: map, label: [SPOT.postBoard[0], 1.75, SPOT.postBoard[2]], focus: [SPOT.postBoard[0], 0, SPOT.postBoard[2] + 0.3] },
    ];
  },

  async enter(ctx, view) {
    const farm = ctx.farm;
    const park = ctx.park;
    const cover = ctx.node('fx.hail-cover');
    let muffled = false;
    // 맑은 하늘 1.0 s: 박경작이 하늘을 올려다본다.
    await ctx.parallel(park.face(new Vector3(0.6, 0, -3), ctx.run, 0.4), ctx.wait(1.0));
    // 1.5 s 만에 먹구름
    if (ctx.run.live) ctx.sound.sceneAmbience('amb.hail', { fadeSeconds: 1.5 });
    await ctx.envTo('env.rain', 1.5);
    // 우박 5 s
    ctx.shake(0.03, 0.4);
    ctx.signal('sfx.hail.roof');
    await ctx.parallel(
      hailFall(ctx, HAIL_SECONDS, HAIL_COUNT),
      ctx.tween(HAIL_SECONDS, (k) => setCover(cover, k), ease.out),
      farm ? (async () => {
        await ctx.wait(0.3);
        await farm.onions.sweep(rowsTo(ctx, ROWS, 'hail-torn'), ctx.run, HAIL_SECONDS - 0.6);
      })() : null,
      (async () => {
        await ctx.wait(0.5);
        // 머리를 감싸듯 쪼그려 앉아 버틴다.
        await park.pose('crouch', ctx.run, 0.4);
      })(),
    );
    farm?.setEnvSoil('wet');
    if (ctx.run.live) {
      ctx.sound.sceneEffect('hail-muffle');
      muffled = true;
    }
    // 그친 뒤: 천천히 일어나 하얘진 밭을 본다(1.5 s 먹먹함).
    const after = (async () => {
      await park.pose('stand', ctx.run, 0.6);
      await park.face(20, ctx.run, 0.4);
    })();
    if (enteredWith(view, 'contract')) {
      // 먹먹한 무음 속 거절 전화 두 번(2.0 s)
      await ctx.wait(0.3);
      for (let i = 0; i < 2; i++) {
        ctx.signal('sfx.phone.ring#main', { gainDb: -6 });
        await ctx.bubble('phone', park.root, 0.7);
        await ctx.wait(0.15);
      }
      await after;
    } else {
      await ctx.parallel(after, ctx.wait(1.2));
    }
    setCover(cover, 1);
    farm?.setEnvSoil('wet');
    // 건너뛰었으면 먹먹함 없이 우박 뒤 바탕으로 둔다.
    if (!muffled) ctx.sound.sceneAmbience(null);
  },

  async preview(ctx, targetId, index) {
    if (!targetId || index === null) return;
    const focus = ctx.focusOf(targetId);
    const spec = ctx.target(targetId);
    if (!focus || !spec) return;
    if (index === 0) {
      // 찢긴 잎이 떨리고 가위가 반짝
      const s = spec.object;
      const r0 = s.rotation.z;
      glint(ctx, s.getWorldPosition(new Vector3()).add(new Vector3(0, 0.05, 0)), 7);
      await ctx.parallel(
        ctx.park.stepToward(focus, 0.4, ctx.run, 0.35),
        ctx.tween(0.5, (k) => (s.rotation.z = r0 + Math.sin(k * Math.PI * 6) * 0.12 * (1 - k)), ease.linear),
        (async () => {
          puff(ctx, new Vector3(focus.x, 0.3, focus.z), 8, '#6f8f3f', 0.4, 0.8, 0.5);
        })(),
      );
      s.rotation.z = r0;
    } else if (index === 1) {
      // 서류 모서리가 들리고 사진 말풍선
      const corner = sub(spec.object, 'prop.claim-form.corner');
      const lift = rad((corner?.userData.liftDeg as number | undefined) ?? -40);
      const x0 = corner?.rotation.x ?? 0;
      await ctx.parallel(
        ctx.park.face(focus, ctx.run, 0.25),
        corner ? ctx.tween(0.5, (k) => (corner.rotation.x = x0 + lift * Math.sin(Math.PI * k)), ease.linear) : null,
        ctx.bubble('photo', ctx.park.root, 0.55),
      );
      if (corner) corner.rotation.x = x0;
    } else {
      // 빨간 핀이 한 번 커짐
      const pin = sub(spec.object, 'prop.neighbor-map.pin');
      const s0 = pin?.scale.x ?? 1;
      await ctx.parallel(
        ctx.park.face(focus, ctx.run, 0.25),
        pin ? ctx.tween(0.5, (k) => pin.scale.setScalar(s0 * (1 + 0.8 * Math.sin(Math.PI * k))), ease.linear) : null,
      );
      if (pin) pin.scale.setScalar(s0);
    }
  },

  async confirm(ctx, _p, index) {
    const farm = ctx.farm;
    const park = ctx.park;
    if (!farm) return;
    const cover = ctx.node('fx.hail-cover');
    if (index === 0) {
      // A 4.4 s: 다가가 쪼그림 → row.4~8 정리 2.0 → 하늘 사흘 순환 → 잎 더미(흔적이 놓는다)
      const shears = ctx.target('e06.a')?.object ?? null;
      await park.walk([new Vector3(SPOT.hailPatch[0] + 0.25, 0, 1.0)], ctx.run, { duration: 0.8, facing: 300 });
      if (shears) {
        shears.visible = false;
      }
      const held = prep(ctx.instance('prop.shears'));
      ctx.add(held, [0, 0, 0], { parent: park.socket('hand.r') });
      await park.pose('crouch', ctx.run, 0.3);
      park.play('work', 0.2, { timeScale: 1.3 });
      for (const t of [0.15, 0.75, 1.35]) ctx.run.at(t, () => ctx.signal('sfx.shears', { pan: -0.3 }));
      let lastX = -4;
      await ctx.parallel(
        farm.onions.sweep(rowsTo(ctx, TRIM_ROWS, 'trimmed'), ctx.run, 2.0),
        ctx.tween(
          2.0,
          (k) => {
            const x = lerp(-3.2, 3.2, k);
            if (x - lastX < 0.5) return;
            lastX = x;
            puff(ctx, new Vector3(x, 0.25, lerp(0.25, 2.25, (k * 7) % 1)), 4, '#6f8f3f', 0.5, 0.5, 0.45);
          },
          ease.linear,
        ),
      );
      park.play('idle', 0.2);
      held.removeFromParent();
      // 사흘: 해가 세 번 뜨고 지며 흰 우박이 녹는다.
      await ctx.parallel(
        (async () => {
          for (let d = 0; d < 3; d++) {
            await ctx.sunScale(0.25, 0.16);
            await ctx.sunScale(1, 0.17);
          }
        })(),
        ctx.tween(1.0, (k) => setCover(cover, 1 - k), ease.linear),
      );
      setCover(cover, 0);
      await ctx.sunScale(1, 0);
      await ctx.parallel(park.pose('stand', ctx.run, 0.3), ctx.envTo('env.bright', 0.3));
      if (shears) shears.visible = true;
      return;
    }
    if (index === 1) {
      // B 4.0 s: 셔터음 → 둑에 앉아 칸 채움 → 왼쪽 길로 나감 → 이웃 둘이 이웃 이랑을 살핌 → 돌아옴
      const form = ctx.target('e06.b')?.object ?? null;
      ctx.signal('sfx.shutter', { pan: 0 });
      await ctx.parallel(ctx.bubble('photo', park.root, 0.45), park.face(new Vector3(-1.6, 0, 1.25), ctx.run, 0.25));
      await park.walk([new Vector3(1.05, 0, 2.5)], ctx.run, { duration: 0.65, facing: 200 });
      await park.pose('sit', ctx.run, 0.25);
      park.root.position.y = -0.12;
      const sheet = form?.userData.sheet as ReturnType<typeof surface> | undefined;
      ctx.signal('sfx.pen#long', { pan: 0.1 });
      await ctx.tween(
        1.0,
        (k) => {
          if (!sheet) return;
          drawClaim(sheet.g, sheet.w, sheet.h, k);
          sheet.update();
        },
        ease.linear,
      );
      park.root.position.y = 0;
      if (form) form.visible = false;
      await park.walk([new Vector3(-0.6, 0, 3.4), new Vector3(-2.2, 0, 3.55)], ctx.run, { duration: 0.75 });
      await ctx.popOut(park.root, 0.15);
      // 이웃 둘이 오른쪽 마당 끝에서 동쪽 이웃 두 이랑을 살핀다. 원두막(x 3.66~5.94, z −1.05~1.25) 앞으로 두어 지붕에 가리지 않는다.
      const n2 = doll(ctx, 'npc.neighbor-2', [5.55, 0, 2.05], 95);
      const n3 = doll(ctx, 'npc.neighbor-3', [5.75, 0, 2.8], 115);
      await ctx.parallel(ctx.popIn(n2, 0.2), ctx.popIn(n3, 0.2));
      await ctx.parallel(ctx.bubble('sigh', n3, 0.45), ctx.wait(0.35));
      // 읍내를 다녀와 둑길로 돌아오고, 이웃은 제 밭으로 돌아간다.
      park.place(-2.2, 3.55, 90);
      await ctx.parallel(
        (async () => {
          await ctx.popIn(park.root, 0.15);
          await park.walk([new Vector3(-1.2, 0, 3.4)], ctx.run, { duration: 0.35, facing: 20 });
        })(),
        ctx.popOut(n2, 0.2),
        ctx.popOut(n3, 0.2),
      );
      n2.visible = false;
      n3.visible = false;
      park.root.visible = true;
      return;
    }
    // C 4.6 s: 지도를 들고 이웃 둘과 오른쪽으로 → 이웃 이랑 앞 사진 말풍선 → 돌아와 사진 조각, 내 밭 사진은 맨 아래
    const map = ctx.target('e06.c')?.object ?? null;
    await park.walk([new Vector3(3.75, 0, 1.35)], ctx.run, { duration: 1.0, facing: 30 });
    let mapHome: Vector3 | null = null;
    if (map) {
      mapHome = map.position.clone();
      map.visible = false;
    }
    const carried = prep(ctx.instance('prop.neighbor-map'));
    ctx.add(carried, [0, 0.95, 0.32], { parent: park.root, scale: 0.7 });
    carried.rotation.x = -0.5;
    // 이웃 둘이 동쪽 끝에서 나와 셋이 오른쪽 길 쪽 마당 끝에 선다. 동쪽 이웃 이랑(화면 밖)을 찍는다.
    // 원두막(x 3.66~5.94, z −1.05~1.25) 앞 마당이라 지붕에 가리지 않는다.
    const n1 = doll(ctx, 'npc.neighbor-1', [6.15, 0, 2.2], 270);
    const n2 = doll(ctx, 'npc.neighbor-2', [6.1, 0, 3.0], 270);
    await ctx.parallel(ctx.popIn(n1, 0.15), ctx.popIn(n2, 0.15));
    await ctx.parallel(
      park.walk([new Vector3(4.3, 0, 2.0), new Vector3(4.85, 0, 2.45)], ctx.run, { duration: 1.0, facing: 90 }),
      (async () => {
        await dollWalk(ctx, n1, [5.55, 0, 2.05], 0.6);
        n1.rotation.y = rad(95);
      })(),
      (async () => {
        await dollWalk(ctx, n2, [5.6, 0, 2.85], 0.6);
        n2.rotation.y = rad(105);
      })(),
    );
    ctx.signal('sfx.shutter', { pan: 0.7 });
    await ctx.parallel(ctx.bubble('photo', n1, 0.55), (async () => {
      await ctx.wait(0.15);
      ctx.signal('sfx.shutter', { pan: 0.8, gainDb: -3 });
      await ctx.bubble('photo', n2, 0.45);
    })());
    // 박경작은 기둥으로 돌아오고 이웃은 제 밭(동쪽)으로 간다.
    await ctx.parallel(
      park.walk([new Vector3(4.3, 0, 2.0), new Vector3(3.75, 0, 1.35)], ctx.run, { duration: 1.0, facing: 30 }),
      (async () => {
        await ctx.parallel(dollWalk(ctx, n1, [6.2, 0, 2.0], 0.5), dollWalk(ctx, n2, [6.2, 0, 2.9], 0.5));
        await ctx.parallel(ctx.popOut(n1, 0.15), ctx.popOut(n2, 0.15));
        n1.visible = false;
        n2.visible = false;
      })(),
    );
    carried.removeFromParent();
    if (map) {
      map.visible = true;
      if (mapHome) map.position.copy(mapHome);
      const photos = sub(map, 'prop.neighbor-map.photos');
      if (photos) {
        photos.visible = true;
        // 이웃 사진 셋을 먼저, 박경작 밭 사진(.4, park:true)은 맨 아래에 마지막으로 붙인다.
        const kids = [...photos.children].sort((a, b) => Number(!!a.userData.park) - Number(!!b.userData.park));
        for (const c of kids) c.visible = false;
        for (const c of kids) {
          c.visible = true;
          ctx.signal('sfx.pin', { pan: 0.7, gainDb: -6 });
          await ctx.popIn(c, 0.12);
        }
      }
      // 같은 자리에 흔적(trace.damage-map)이 놓이므로 사건 지도는 숨긴다.
      map.visible = false;
    }
  },
});
