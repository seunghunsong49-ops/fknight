import { defineConfig } from 'vite';

/**
 * 체험판 빌드: 체험 패널을 켜고, Phaser는 페이지에서 CDN 스크립트로 불러온 전역 Phaser를 쓴다.
 * npm run build:playtest → playtest/ 폴더
 */
export default defineConfig({
  base: './',
  define: { 'import.meta.env.VITE_TEST': JSON.stringify('1') },
  plugins: [
    {
      name: 'phaser-global',
      enforce: 'pre',
      resolveId: (id) => (id === 'phaser' ? '\0phaser-global' : null),
      load: (id) => (id === '\0phaser-global' ? 'export default window.Phaser;' : null),
    },
  ],
  build: { outDir: 'playtest', emptyOutDir: true, minify: false },
});
