import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages 하위 경로(/저장소명/)와 로컬 미리보기에서 같은 빌드를 쓰기 위해 상대 경로로 내보낸다.
  base: './',
  server: {
    fs: {
      // 개발 서버는 저장소 전체를 제공한다. 지정하면 기본값을 대체하므로 Vite 8.4.4 기본값을 함께 적는다.
      // 슬래시가 든 패턴은 절대 경로와 비교하므로 앞에 '**/'를 붙인다. 내부 검토 자료(reference/)는 내보내지 않는다.
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/reference/**',
        '*.pdf',
      ],
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // 첫 묶음(화면·규칙·소리·놀이)은 약 80 kB(gzip)이다. three.js와 연출은 타이틀 뒤 동적 import하는 무대 묶음
    // (src/render/boot.ts, 약 970 kB·gzip 270 kB) 하나로 받으므로 경고 기준을 그 크기에 맞춘다.
    chunkSizeWarningLimit: 1100,
    // 본편(index.html)과 어드벤처 1장(adventure.html, docs/product/stage-02-3d.md)을 함께 내보낸다.
    // 실험실 페이지(lab·audio-lab·minigame-lab)는 개발 서버 전용이라 넣지 않는다.
    rolldownOptions: {
      input: { main: 'index.html', adventure: 'adventure.html' },
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
