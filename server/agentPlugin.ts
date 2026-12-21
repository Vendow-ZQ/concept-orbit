import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { createAgentHandler } from './agentHandler.ts';

export function agentPlugin(env: Record<string, string | undefined>): Plugin {
  const handleAgentRequest = createAgentHandler(env);

  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    if (!(req.url ?? '').startsWith('/api/agent/')) {
      next();
      return;
    }
    void handleAgentRequest(req, res);
  };

  return {
    name: 'concept-orbit-agent',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
