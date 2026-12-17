// 결말 연출(docs/scenes/02-staging.md 4절 공통 순서 3·5). 연출자가 주 무대로 돌아와 다음 가을(멈춘 길은 그 사건 계절)
// 해 질 녘·cam.farm.intro로 잡고 결말 열의 흔적을 모두 놓은 뒤 이 모듈을 부른다.
// 결말별 장면(6~8 s) → 품앗이(pumasi)가 있는 판은 소포 발송. 숨은 결말은 가공실 장면에서 첫 상자와 함께 한 번만 떠난다.
// 결말 물체는 흔적 층에, 코드 자원은 결말 묶음에 둔다(endings/common.ts).
import type { Object3D } from 'three';
import { defineEnding } from '../api.ts';
import { playBroken } from '../endings/broken.ts';
import { endingKit } from '../endings/common.ts';
import { playHope } from '../endings/hope.ts';
import { playParcel } from '../endings/parcel.ts';
import { playSecret } from '../endings/secret.ts';
import { playSurvive } from '../endings/survive.ts';

export default defineEnding({
  async play(ctx, ending) {
    const kit = endingKit(ctx);
    ctx.sound.clearScene();
    // 소포 조건(원고 letter.if = pumasi). 실험실처럼 결과에 소포가 없어도 3C 흔적이 있으면 같은 판으로 본다.
    const parcel = ending.parcel !== null || ctx.hasTrace('trace.pumasi-boot-prints');
    let carried: Object3D | null = null;
    switch (ending.kind) {
      case 'secret':
        await playSecret(kit, parcel);
        return;
      case 'hope':
        await playHope(kit);
        break;
      case 'survive':
        carried = await playSurvive(kit);
        break;
      case 'broken':
        await playBroken(kit);
        break;
    }
    if (parcel) await playParcel(kit, carried);
  },
});
