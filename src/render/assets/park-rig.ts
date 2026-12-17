/**
 * ch.park(박경작) 골격·클립·연결점·자세 데이터. 런타임이 읽는 상수만 둔다.
 *
 * 모델: public/assets/models/ch.park.glb — Tripo HD v3.5 리깅(이족, Tripo 골격 78뼈) + 프리셋 동작 7개.
 * 가공: 저장소 밖 asset-pipeline/park.mjs(gltf-transform). Blender로 다시 반출하지 않았다.
 * 측정: three r187 GLTFLoader + MeshoptDecoder로 읽은 결합 자세와 클립 샘플(asset-pipeline/r1/park-analyze.mjs,
 *       r1/park-poses.mjs). 값은 그 측정 결과에서 생성했다(r1/gen-park-rig.mjs).
 *
 * 좌표: 미터. 모델 공간은 +Y 위, +Z 정면, 캐릭터 왼쪽 = +X, 원점은 발밑 중앙(결합 자세 키 1.68 m, 모자 포함).
 * 축척은 위치 값에 구워 두었다(루트 노드 축척 1). 뼈에 붙인 소품은 미터 단위 그대로 붙는다.
 * 루트 노드(userData.id 'ch.park')는 Tripo 골격이 +X를 보던 것을 −90° Y 회전으로 +Z에 맞춘다. 이 회전을 덮어쓰지 않는다.
 * 뼈 이름에는 점·콜론이 없어 GLTFLoader 정리 뒤에도 같다: skinnedMesh.skeleton.getBoneByName(name).
 */

export const PARK_ASSET_ID = "ch.park";
export const PARK_MESH_ID = "ch.park.body";
export const PARK_HEIGHT_M = 1.68;

export type Vec3 = readonly [number, number, number];
export type Quat = readonly [number, number, number, number];

export type ParkClipName =
  | "anim.park.idle"
  | "anim.park.walk"
  | "anim.park.work"
  | "anim.park.lift"
  | "anim.park.call"
  | "anim.park.sit"
  | "anim.park.bow";

export interface ParkClipInfo {
  /** 초 */
  readonly duration: number;
  /** 반복 재생에 맞는지(처음·끝 자세 차이 3° 이하) */
  readonly loop: boolean;
  /** Tripo 프리셋 */
  readonly source: string;
  /** 수평 루트 이동을 지운 제자리 클립 */
  readonly inPlace?: boolean;
  /** 이름 붙인 구간 [시작, 끝] 초. AnimationUtils.subclip 또는 action.time으로 쓴다. */
  readonly segments?: Readonly<Record<string, readonly [number, number]>>;
  readonly carryWalkSpeedMps?: number;
  /** 앉는 면 높이(m) */
  readonly seatHeightM?: number;
  /** 바닥 접촉을 맞추는 루트 y 보정(m) */
  readonly rootOffsetY?: number;
  readonly note: string;
}

export const PARK_CLIPS: Readonly<Record<ParkClipName, ParkClipInfo>> = {
  "anim.park.idle": {
    duration: 15.333,
    loop: true,
    source: "preset:biped:idle",
    segments: {
      calm: [
        0,
        4.5
      ]
    },
    note: "서 있기. 5.0~8.5 s에 오른발을 옆으로 한 걸음 옮겼다 돌아온다(발끝 2 cm 들림). 발을 완전히 고정하려면 calm 구간을 교차 반복한다."
  },
  "anim.park.walk": {
    duration: 2.333,
    loop: true,
    source: "preset:biped:walk",
    inPlace: true,
    note: "제자리 걸음. 루트를 walkSpeedMps(0.99 m/s) × timeScale로 옮기면 디딘 발이 미끄러지지 않는다."
  },
  "anim.park.work": {
    duration: 16.4,
    loop: true,
    source: "preset:biped:dig",
    note: "한쪽 무릎을 꿇고 두 손으로 흙을 파 덮는 손 작업. 무릎·손이 바닥 아래 최대 3 cm 들어간다(흙에 닿는 표현). 쇠스랑을 쥐는 동작이 아니다."
  },
  "anim.park.lift": {
    duration: 19.5,
    loop: false,
    source: "preset:biped:lift_heavy",
    inPlace: true,
    segments: {
      crouch: [
        0,
        3.9
      ],
      rise: [
        3.9,
        5.3
      ],
      carryWalk: [
        5.5,
        14
      ],
      putDown: [
        14,
        16.6
      ],
      crouchEnd: [
        16.6,
        17.6
      ],
      standEnd: [
        17.6,
        19.5
      ]
    },
    carryWalkSpeedMps: 0.41,
    note: "쪼그려 들어 올리고, 낮게 든 채 걷고, 내려놓는다. 원본의 몸 방향(+86°)을 정면으로 돌리고 수평 이동을 지웠다. carryWalk 구간은 제자리 운반 걸음이다."
  },
  "anim.park.call": {
    duration: 17.6,
    loop: true,
    source: "preset:biped:make_a_call_01",
    seatHeightM: 0.4,
    rootOffsetY: -0.02,
    note: "앉아서 오른손으로 전화. 앉는 면 0.40 m. 발이 2 cm 떠 있어 rootOffsetY로 내린다."
  },
  "anim.park.sit": {
    duration: 7.167,
    loop: true,
    source: "preset:biped:sit",
    seatHeightM: 0.36,
    segments: {
      upright: [
        0,
        2
      ],
      chinOnHand: [
        2.6,
        6.2
      ]
    },
    note: "의자에 앉기(앉는 면 0.36 m). 0~2.0 s 곧게 앉음, 2.6~6.2 s 턱을 괴고 숙임. 둑(0.18 m)에 앉히려면 앉을 자리 소품을 둔다."
  },
  "anim.park.bow": {
    duration: 6,
    loop: false,
    source: "preset:biped:bow",
    segments: {
      down: [
        1.8,
        2.6
      ],
      hold: [
        2.6,
        3.2
      ],
      up: [
        3.2,
        4.2
      ]
    },
    note: "허리 숙여 인사."
  }
};

/** 제자리 걸음의 발 접촉 속도. 루트를 이 속도 × timeScale로 옮기면 발이 미끄러지지 않는다. */
export const PARK_WALK_SPEED_MPS = 0.99;

/**
 * 클립별 스킨 메시 최저점(m, 30 fps 중 10 fps 표본). meshMinY < 0이면 그만큼 바닥 아래로 들어간다.
 * meshMaxFloorGap은 매 표본 최저점의 최댓값(양수면 그만큼 뜬 순간이 있다).
 */
export const PARK_CLIP_FLOOR: Readonly<Record<ParkClipName, { readonly meshMinY: number; readonly meshMaxFloorGap: number }>> = {
  "anim.park.idle": {
    meshMinY: -0.0044,
    meshMaxFloorGap: 0.0061
  },
  "anim.park.walk": {
    meshMinY: -0.0043,
    meshMaxFloorGap: 0.0092
  },
  "anim.park.work": {
    meshMinY: -0.0292,
    meshMaxFloorGap: -0.012
  },
  "anim.park.lift": {
    meshMinY: -0.025,
    meshMaxFloorGap: 0.0193
  },
  "anim.park.call": {
    meshMinY: 0.0174,
    meshMaxFloorGap: 0.0225
  },
  "anim.park.sit": {
    meshMinY: -0.0166,
    meshMaxFloorGap: -0.0049
  },
  "anim.park.bow": {
    meshMinY: 0.0013,
    meshMaxFloorGap: 0.0162
  }
};

export type ParkSocketId = 'socket.hand.r' | 'socket.hand.l' | 'socket.head' | 'socket.back';

export interface ParkSocket {
  /** 붙일 뼈 이름 */
  readonly bone: string;
  /** 뼈 국소 위치(m) */
  readonly position: Vec3;
  /** 뼈 국소 회전. 결합 자세에서 붙인 물체의 +Y가 위, +Z가 캐릭터 정면을 향한다. */
  readonly quaternion: Quat;
  readonly note: string;
}

export const PARK_SOCKETS: Readonly<Record<ParkSocketId, ParkSocket>> = {
  "socket.hand.r": { bone: "R_Hand", position: [-0.0042,0.0233,-0.0015], quaternion: [-0.47963,0.00032,-0.81197,0.33265], note: "오른손바닥 중심(R_Hand 지배 정점 중심)" },
  "socket.hand.l": { bone: "L_Hand", position: [-0.0123,0.0306,0.0017], quaternion: [-0.55879,-0.32074,-0.75448,-0.12505], note: "왼손바닥 중심(L_Hand 지배 정점 중심)" },
  "socket.head": { bone: "Head", position: [0.0727,0.1276,-0.0563], quaternion: [0.1461,-0.85321,-0.33505,-0.37206], note: "입 앞면(손전등을 입에 묾). 붙인 소품의 +Z가 결합 자세의 정면을 향한다" },
  "socket.back": { bone: "Spine02", position: [-0.1544,-0.016,-0.0258], quaternion: [0.06235,0.64476,-0.05289,0.76], note: "등 위쪽 표면 중앙(등짐 분무기)" },
};

/** 고개 끄덕임: 머리 뼈를 국소 axis로 angleDeg만큼 돌렸다 되돌린다. mixer.update 뒤에 bone.quaternion에 곱한다. */
export const PARK_NOD = {
  bone: "Head",
  axis: [-0.6805,0,-0.7328] as Vec3,
  angleDeg: 15,
  durationS: 0.5,
  note: "머리 뼈 국소 축. +각도는 얼굴이 아래로(15°에서 입이 4 cm 내려감). 믹서 갱신 뒤에 곱한다.",
} as const;

export type ParkPoseId = 'pose.crouch' | 'pose.sit' | 'pose.lie' | 'pose.carry';

/** 한 프레임 자세 = 클립 + 시각. 별도 자세 GLB(ch.park.poses.glb)는 만들지 않았다. */
export interface ParkPose {
  readonly clip: ParkClipName;
  /** 초. action.time에 두고 timeScale 0 또는 paused로 멈춘다. */
  readonly time: number;
  /** 모델 루트를 감싼 그룹에 줄 X 회전(rad) */
  readonly rootRotationX?: number;
  /** 같은 그룹의 y 이동(m) */
  readonly rootOffsetY?: number;
  /** 머리 뼈를 PARK_NOD.axis로 더 숙이는 각도(도) */
  readonly headPitchDeg?: number;
  readonly seatHeightM?: number;
  /** 든 물체의 중심(모델 공간, m) */
  readonly carryAnchor?: Vec3;
  readonly carryWidthM?: number;
  readonly note: string;
}

export const PARK_POSES: Readonly<Record<ParkPoseId, ParkPose>> = {
  "pose.crouch": { clip: "anim.park.lift", time: 0, note: "쪼그려 앉아 두 손이 땅에 닿음. 일어서기는 lift rise 구간(3.9→5.3 s)." },
  "pose.sit": { clip: "anim.park.sit", time: 1, seatHeightM: 0.36, note: "곧게 앉음. 앉는 면 0.36 m 위에 둔다." },
  "pose.lie": { clip: "anim.park.idle", time: 0, rootRotationX: -Math.PI / 2, rootOffsetY: 0.163, headPitchDeg: 30, note: "등을 대고 누움(발 쪽이 원점, 머리는 -Z로 1.68 m). 밀짚모자 챙이 바닥 아래로 들어가므로 머리를 headPitchDeg만큼 숙여 챙을 얼굴 쪽으로 기울인다." },
  "pose.carry": { clip: "anim.park.lift", time: 9.5, carryAnchor: [0.048,0.736,0.167], carryWidthM: 0.48, note: "두 손으로 낮게 든 자세. 상자 중심을 carryAnchor(모델 공간)에 둔다. 걸으면서 들려면 lift carryWalk 구간을 쓰거나, 하체 walk + 상체 이 자세를 뼈 묶음으로 섞는다." },
};

/** 하체 walk + 상체 다른 클립을 섞을 때 쓰는 뼈 묶음(애니메이션 트랙이 있는 뼈만). */
export const PARK_BONE_GROUPS = {
  lower: ["BoneRoot","Hip","L_Thigh","L_Calf","L_Foot","L_ToeBase","R_Thigh","R_Calf","R_Foot","R_ToeBase"],
  upper: ["Waist","Spine01","Spine02","NeckTwist01","Head","L_Clavicle","L_Upperarm","L_Forearm","L_Hand","L_Pinky1","L_Pinky2","L_Pinky3","L_Ring1","L_Ring2","L_Ring3","L_Mid1","L_Mid2","L_Mid3","L_Index1","L_Index2","L_Index3","L_Thumb1","L_Thumb2","L_Thumb3","R_Clavicle","R_Upperarm","R_Forearm","R_Hand","R_Ring1","R_Ring2","R_Ring3","R_Mid1","R_Mid2","R_Mid3","R_Thumb1","R_Thumb2","R_Thumb3","R_Index1","R_Index2","R_Index3","R_Pinky1","R_Pinky2","R_Pinky3"],
} as const;

/**
 * src/render/park.ts의 rigData()가 읽는 요약(RigData 모양). 값은 위 PARK_SOCKETS·PARK_CLIPS·PARK_POSES와 같다.
 * sockets: 뼈 이름 + 뼈 국소 offset(m) + rotation(Euler XYZ, rad; PARK_SOCKETS.quaternion을 바꾼 값)
 * clips: park.ts의 클립 키 → GLB 클립 이름
 * poses: 자세 → (클립 키, 정지 시각 비율 at = time / duration). lie는 루트 회전이 더 필요하다(PARK_POSES['pose.lie']).
 */
export const PARK_RIG = {
  sockets: {
    "socket.hand.r": { bone: "R_Hand", offset: [-0.0042,0.0233,-0.0015] as Vec3, rotation: [-0.53308,0.89323,-2.1039] as Vec3 },
    "socket.hand.l": { bone: "L_Hand", offset: [-0.0123,0.0306,0.0017] as Vec3, rotation: [-1.11264,1.17687,-2.68344] as Vec3 },
    "socket.head": { bone: "Head", offset: [0.0727,0.1276,-0.0563] as Vec3, rotation: [-2.20319,0.56686,2.5092] as Vec3 },
    "socket.back": { bone: "Spine02", offset: [-0.1544,-0.016,-0.0258] as Vec3, rotation: [0.79213,1.3398,-0.77867] as Vec3 },
  },
  clips: {
    idle: "anim.park.idle",
    walk: "anim.park.walk",
    work: "anim.park.work",
    lift: "anim.park.lift",
    call: "anim.park.call",
    sit: "anim.park.sit",
    bow: "anim.park.bow",
  },
  poses: {
    crouch: { clip: "lift", at: 0 },
    sit: { clip: "sit", at: 0.1395 },
    lie: { clip: "idle", at: 0 },
    carry: { clip: "lift", at: 0.4872 },
  },
} as const;
