import { defineConfig } from 'vite';

// 상대 경로로 빌드해서 GitHub Pages 하위 경로(/fknight/)에서도 동작하게 한다.
export default defineConfig({
  base: './',
});
