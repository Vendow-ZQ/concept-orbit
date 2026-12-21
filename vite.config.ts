import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { agentPlugin } from './server/agentPlugin.ts';

// 纯静态 SPA，hash 路由；base './' 便于部署到任意子路径（TRAE 一键部署 / GitHub Pages）。
// 知识问答 Agent 的 /api/agent/* 由本地 dev/preview 中间件代理，LLM_API_KEY 只在服务端读取，不进入构建产物。
export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
  return {
    base: './',
    plugins: [react(), agentPlugin(env)],
  };
});
