import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 纯静态 SPA，hash 路由；base './' 便于部署到任意子路径（TRAE 一键部署 / GitHub Pages）。
export default defineConfig({
  base: './',
  plugins: [react()],
});
