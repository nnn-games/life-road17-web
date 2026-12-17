// 소리 모듈 진입점. Web Audio 소리 연출자(director.ts)를 소리 목록(manifest.json)과 함께 만든다.
// 목록은 제작 도구가 src/audio/manifest.json으로 내보낸다. 파일이 아직 없으면 빈 목록으로 무음 진행한다(경고 한 번).
import type { AudioDirector } from '../app/contracts.ts';
import { createDirector } from './director.ts';
import { parseManifest } from './manifest.ts';

export interface AudioHost {
  /** 공개 에셋 기준 경로. 예: import.meta.env.BASE_URL + 'assets/' */
  readonly assetBase: string;
}

// glob은 파일이 없으면 빈 객체를 돌려주므로 목록 생성 전에도 빌드·시험이 깨지지 않는다.
const bundled = import.meta.glob<unknown>('./manifest.json', { eager: true, import: 'default' });

/** 소리 연출자를 만든다. 첫 사용자 입력(unlock) 전에는 AudioContext를 만들지 않는다. */
export function createAudioDirector(host: AudioHost): AudioDirector {
  const { manifest, problems } = parseManifest(bundled['./manifest.json']);
  return createDirector({ assetBase: host.assetBase, manifest, manifestProblems: problems });
}
