import { defineConfig } from 'vite';

export default defineConfig({
  // 相对路径，兼容 GitHub Pages 子路径（/<repo>/）部署，避免静态资源 404
  base: './',
  server: { host: true, port: 5173 },
  build: { target: 'es2020' },
});
