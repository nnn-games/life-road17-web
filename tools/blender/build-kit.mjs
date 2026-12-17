// LifeRoad17 02 Blender 키트 빌드: 스크립트 실행 → 원시 GLB → 반출 정리·meshopt 압축 → 검증 → public/assets/models/<kit>.glb
//
// 사용법 (저장소 루트에서):
//   node tools/blender/build-kit.mjs <kit> [<kit> ...] [--no-review] [--compare] [--no-copy]
//   예) node tools/blender/build-kit.mjs kit-farm kit-stage
//
// 단계
//   1. Blender 5.3 (--factory-startup -b) 로 tools/blender/<kit>.py 실행 → <ART>/kits/<kit>/work/<kit>.raw.glb
//      --review 면 <ART>/kits/<kit>/review/ 에 Eevee 리뷰 렌더(3/4·정면 등)를 남긴다.
//   2. 반출 정리(@gltf-transform, 저장소 밖 asset-pipeline 의 node_modules 사용)
//      - 메시가 달린 ID 노드는 메시를 이름 없는 자식 노드(홀더)로 내린다. 위치 양자화 보정 행렬이 홀더에만 걸려
//        ID 노드의 TRS(경첩 원점·배치)는 Blender 값 그대로 남는다.
//      - 재질을 pal.vc / pal.vc-alpha / pal.glow 규칙으로 정규화(흰 기본색, 금속 0, 거칠기 0.9, 확장 제거).
//      - 상자 투영 UV를 uv' = 0.5 + uv/16 로 옮겨 [0, 1]에 넣는다(장면 extras.uvRepeat = 16, 런타임 repeat 16 = 1 m 0.5 반복).
//      - prune(UV·잎 노드·extras 유지) → dedup → meshopt(high: 위치 14·UV 12·색 8비트, 법선 8비트 팔면체 필터).
//        gltf-io.mjs ship 은 텍스처 없는 재질의 TEXCOORD_0 을 prune 으로 지우므로 키트에는 쓰지 않는다.
//      - FLOAT_POSITION 키트(인스턴스 원형)는 위치·법선을 float 로 남겨 InstancedMesh 에 바로 쓸 수 있게 한다.
//   3. 검사: gltf-validator 오류 0, 노드당 삼각형 ≤ 3,000, 키트 삼각형·용량 예산, 모든 이름 노드의 extras.id,
//      three r187 GLTFLoader + MeshoptDecoder 파싱(색·UV·재질·경계 확인).
//   4. 통과하면 public/assets/models/<kit>.glb 로 복사하고 <ART>/kits/<kit>/work/<kit>.report.json 을 쓴다.
//
// 환경 변수(선택): LR17_BLENDER, LR17_ASSET_PIPELINE, LR17_ART
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const BLENDER = process.env.LR17_BLENDER ?? 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const PIPE = process.env.LR17_ASSET_PIPELINE ?? 'C:/Users/hsoh/Tools/asset-pipeline';
const ART = process.env.LR17_ART ?? 'C:/Users/hsoh/LifeRoad17-Art/02';

// docs/assets/02-asset-list.md 3절 키트 목록 (삼각형, GLB KB)
const BUDGET = {
  'kit-farm': [16000, 300], 'kit-farm-deco': [7000, 150], 'kit-onion-plants': [400, 20], 'kit-villagers': [8000, 120],
  'kit-farm-life': [22000, 400], 'kit-weather': [18000, 300], 'kit-stage': [2500, 50], 'kit-market': [6000, 120],
  'kit-nursery': [9000, 160], 'kit-meeting': [10000, 180], 'kit-sort': [5000, 100], 'kit-counsel': [6000, 120],
  'kit-office': [7000, 130], 'kit-processing': [7000, 130],
};
const TRI_LIMIT = 3000;
// 위치를 양자화하지 않는 키트(인스턴스 원형: 런타임이 geometry를 그대로 InstancedMesh에 쓴다)
const FLOAT_POSITION = new Set(['kit-onion-plants', 'kit-sort']);

const args = process.argv.slice(2);
const kits = args.filter((a) => !a.startsWith('--'));
const flag = (f) => args.includes(f);
if (!kits.length) {
  console.error('usage: node tools/blender/build-kit.mjs <kit> [...] [--no-review] [--compare] [--no-copy]');
  process.exit(2);
}

const req = createRequire(path.join(PIPE, 'package.json'));
const core = req('@gltf-transform/core');
const ext = req('@gltf-transform/extensions');
const fn = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await import(pathToFileURL(req.resolve('meshoptimizer')).href);
const validator = req('gltf-validator');
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;

const io = new core.NodeIO().registerExtensions(ext.ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const palette = JSON.parse(fs.readFileSync(path.join(HERE, 'palette.json'), 'utf8'));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

function normalizeMaterials(doc) {
  for (const m of doc.getRoot().listMaterials()) {
    const name = m.getName();
    for (const e of m.listExtensions()) m.setExtension(e.extensionName, null);
    m.setMetallicFactor(0).setRoughnessFactor(0.9).setEmissiveFactor([0, 0, 0]);
    if (name === 'pal.vc-alpha') {
      m.setBaseColorFactor([1, 1, 1, Number(palette['vinyl-alpha'] ?? 0.35)]).setAlphaMode('BLEND').setDoubleSided(true);
    } else if (name === 'pal.glow') {
      m.setBaseColorFactor([1, 1, 1, 1]).setAlphaMode('OPAQUE').setDoubleSided(false)
        .setEmissiveFactor(hex(palette.glow).map(srgbToLinear));
    } else if (name === 'pal.vc') {
      m.setBaseColorFactor([1, 1, 1, 1]).setAlphaMode('OPAQUE').setDoubleSided(false);
    } else {
      throw new Error(`unexpected material ${name} (pal.vc / pal.vc-alpha / pal.glow only)`);
    }
  }
}

// 상자 투영 UV(1 m = 0.5 반복, 노드 로컬)를 uv' = 0.5 + uv / UV_REPEAT 로 옮겨 [0, 1] 안에 넣는다.
// 12비트 양자화가 가능해져 용량이 크게 준다. 런타임은 tex.kit-paint 에 repeat UV_REPEAT 를 준다(장면 extras.uvRepeat).
// v 는 Blender 반출 규약(v = 1 - v_blender) 때문에 1을 빼고 옮긴다. extras.uv === 'unit' 노드(캔버스 판 등)는 그대로 둔다.
const UV_REPEAT = 16;
function remapUV(doc, kit) {
  const done = new Set();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || node.getExtras()?.uv === 'unit') continue;
    for (const prim of mesh.listPrimitives()) {
      const uv = prim.getAttribute('TEXCOORD_0');
      if (!uv || done.has(uv)) continue;
      done.add(uv);
      const a = uv.getArray();
      for (let i = 0; i < a.length; i += 2) {
        a[i] = 0.5 + a[i] / UV_REPEAT;
        a[i + 1] = 0.5 + (a[i + 1] - 1) / UV_REPEAT;
        if (a[i] < 0 || a[i] > 1 || a[i + 1] < 0 || a[i + 1] > 1) throw new Error(`${kit}: ${node.getName()} UV out of ±16 m range`);
      }
      uv.setArray(a);
    }
  }
  const scene = doc.getRoot().listScenes()[0];
  scene.setExtras({ ...(scene.getExtras() ?? {}), kit, uvRepeat: UV_REPEAT });
}

function holderize(doc) {
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh || !node.getExtras()?.id) continue;
    const holder = doc.createNode('').setMesh(mesh);
    node.setMesh(null).addChild(holder);
  }
}

function triCount(mesh) {
  let t = 0;
  for (const p of mesh.listPrimitives()) {
    const i = p.getIndices();
    t += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3;
  }
  return t;
}

async function ship(raw, out, kit) {
  const doc = await io.read(raw);
  normalizeMaterials(doc);
  remapUV(doc, kit);
  holderize(doc);
  await doc.transform(
    fn.prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }),
    fn.dedup({ keepUniqueNames: true }),
  );
  if (FLOAT_POSITION.has(kit)) {
    await doc.transform(
      fn.reorder({ encoder: MeshoptEncoder, target: 'size' }),
      fn.quantize({ pattern: /^(TEXCOORD_\d+|COLOR_\d+)$/, quantizeTexcoord: 12, quantizeColor: 8 }),
    );
    // 필터 없음: 법선이 float 그대로 남아(팔면체 필터는 BYTE 법선이 되어 KHR_mesh_quantization 이 필요) 원형을 바로 쓴다
    doc.createExtension(ext.EXTMeshoptCompression).setRequired(true)
      .setEncoderOptions({ method: ext.EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  } else {
    // high: 위치 14비트·UV 12비트·색 8비트 양자화 + 법선 8비트 팔면체 필터
    await doc.transform(fn.meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  }
  await io.write(out, doc);
  return doc;
}

async function inspect(file, kit) {
  const doc = await io.read(file);
  const root = doc.getRoot();
  const nodes = [];
  const problems = [];
  const subtreeTris = (n) => (n.getMesh() ? triCount(n.getMesh()) : 0);
  for (const n of root.listNodes()) {
    const name = n.getName();
    if (!name) continue;
    const ex = n.getExtras() ?? {};
    if (ex.id !== name) problems.push(`node ${name}: extras.id=${ex.id}`);
    // 이 ID 노드 자신의 메시 = 이름 없는 홀더 자식(또는 자기 메시)
    let tris = subtreeTris(n);
    for (const c of n.listChildren()) if (!c.getName()) tris += subtreeTris(c);
    if (tris > TRI_LIMIT) problems.push(`node ${name}: ${tris} triangles > ${TRI_LIMIT}`);
    const t = n.getTranslation();
    nodes.push({ id: name, tris, state: ex.state ?? null, default: ex.default ?? false,
      at: t.map((v) => +v.toFixed(3)), children: n.listChildren().filter((c) => c.getName()).map((c) => c.getName()) });
  }
  let tris = 0;
  for (const m of root.listMeshes()) {
    // 메시를 쓰는 노드 수만큼 센다(공유 메시)
    const users = m.listParents().filter((p) => p.propertyType === 'Node').length || 1;
    tris += triCount(m) * users;
  }
  const mats = root.listMaterials().map((m) => m.getName());
  const attrs = new Set();
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) for (const s of p.listSemantics()) attrs.add(s);
  for (const need of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0']) if (!attrs.has(need)) problems.push(`missing ${need}`);
  if (root.listTextures().length) problems.push('textures present');
  if (root.listAnimations().length) problems.push('animations present');
  const bytes = fs.statSync(file).size;
  const [triBudget, kb] = BUDGET[kit] ?? [Infinity, Infinity];
  if (tris > triBudget) problems.push(`kit triangles ${tris} > ${triBudget}`);
  if (bytes > kb * 1000) problems.push(`GLB ${bytes} B > ${kb} KB`);
  const b = fn.getBounds(root.listScenes()[0]);
  return { kit, bytes, kb: +(bytes / 1000).toFixed(1), budget: { tris: triBudget, kb }, tris, materials: mats,
    attributes: [...attrs].sort(), extensions: root.listExtensionsUsed().map((e) => e.extensionName),
    bbox: { min: b.min.map((v) => +v.toFixed(3)), max: b.max.map((v) => +v.toFixed(3)) }, nodes, problems };
}

async function validate(file) {
  const data = new Uint8Array(fs.readFileSync(file));
  const report = await validator.validateBytes(data, { maxIssues: 200, writeTimestamp: false });
  const msgs = report.issues.messages.filter((m) => m.severity <= 1).map((m) => `${m.severity === 0 ? 'E' : 'W'} ${m.code} ${m.pointer ?? ''} ${m.message}`);
  return { errors: report.issues.numErrors, warnings: report.issues.numWarnings, infos: report.issues.numInfos, messages: msgs.slice(0, 20) };
}

async function threeParse(file) {
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const { MeshoptDecoder: MD } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
  const buf = fs.readFileSync(file);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MD);
  const gltf = await new Promise((res, rej) => loader.parse(ab, '', res, rej));
  let meshes = 0, tris = 0, withColor = 0, withUv = 0;
  const ids = [];
  const matNames = new Set();
  gltf.scene.traverse((o) => {
    if (o.userData?.id) ids.push(o.userData.id);
    if (o.isMesh) {
      meshes++;
      const g = o.geometry;
      tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      if (g.attributes.color) withColor++;
      if (g.attributes.uv) withUv++;
      for (const m of [o.material].flat()) matNames.add(`${m.name}${m.vertexColors ? '+vc' : ''}`);
    }
  });
  gltf.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  return { ok: true, revision: THREE.REVISION, meshes, tris, withColor, withUv, ids: ids.length, materials: [...matNames],
    box: { min: box.min.toArray().map((v) => +v.toFixed(3)), max: box.max.toArray().map((v) => +v.toFixed(3)) } };
}

let failed = false;
for (const kit of kits) {
  const script = path.join(HERE, `${kit}.py`);
  if (!fs.existsSync(script)) { console.error(`no script ${script}`); failed = true; continue; }
  const work = path.join(ART, 'kits', kit, 'work');
  const review = path.join(ART, 'kits', kit, 'review');
  fs.mkdirSync(work, { recursive: true });
  const raw = path.join(work, `${kit}.raw.glb`);
  const shipped = path.join(work, `${kit}.glb`);
  const bargs = ['--factory-startup', '-b', '--python', script, '--', '--out', raw];
  if (!flag('--no-review')) { fs.mkdirSync(review, { recursive: true }); bargs.push('--review', review); }
  if (flag('--compare')) bargs.push('--compare', '--compare-dir', path.join(ART, 'kits', '_compare'));
  const t0 = Date.now();
  const r = spawnSync(BLENDER, bargs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const log = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  fs.writeFileSync(path.join(work, `${kit}.blender.log`), log);
  if (r.status !== 0 || !fs.existsSync(raw) || /Traceback|Error:/.test(r.stdout ?? '')) {
    console.error(`[${kit}] blender failed (status ${r.status}). log: ${path.join(work, `${kit}.blender.log`)}`);
    console.error(log.split('\n').filter((l) => /Error|Traceback|File "|raise|line \d+/.test(l)).slice(-15).join('\n'));
    failed = true; continue;
  }
  console.log(`[${kit}] blender ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await ship(raw, shipped, kit);
  const info = await inspect(shipped, kit);
  const val = await validate(shipped);
  let parse;
  try { parse = await threeParse(shipped); } catch (e) { parse = { ok: false, error: String(e?.stack ?? e) }; }
  const reviews = fs.existsSync(review) ? fs.readdirSync(review).filter((f) => f.endsWith('.png')).map((f) => path.join(review, f)) : [];
  const report = { ...info, validator: val, three: parse, reviews, raw, built: new Date().toISOString() };
  const ok = info.problems.length === 0 && val.errors === 0 && parse.ok;
  report.ok = ok;
  fs.writeFileSync(path.join(work, `${kit}.report.json`), JSON.stringify(report, null, 1));
  console.log(`[${kit}] ${ok ? 'OK' : 'FAIL'} tris=${info.tris}/${info.budget.tris} size=${info.kb}KB/${info.budget.kb}KB nodes=${info.nodes.length} ` +
    `validator E${val.errors}/W${val.warnings} three=${parse.ok ? `ok meshes=${parse.meshes} tris=${parse.tris} color=${parse.withColor} uv=${parse.withUv}` : 'FAIL'}`);
  if (info.problems.length) console.log(`  problems: ${info.problems.join('; ')}`);
  if (val.messages.length) console.log(`  validator: ${val.messages.join(' | ')}`);
  if (!parse.ok) console.log(`  three: ${parse.error}`);
  if (ok && !flag('--no-copy')) {
    const dst = path.join(REPO, 'public', 'assets', 'models', `${kit}.glb`);
    fs.copyFileSync(shipped, dst);
    console.log(`  -> ${path.relative(REPO, dst)}`);
  }
  if (!ok) failed = true;
}
process.exit(failed ? 1 : 0);
