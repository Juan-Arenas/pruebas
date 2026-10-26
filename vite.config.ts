import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const apiDevPlugin = (): Plugin => ({
  name: 'api-dev-server',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (req.url && req.url.startsWith('/api')) {
        try {
          // Dynamic import to prevent tsc -b from requiring declaration files during build
          const mod = await import('./api/[...rest].js' as unknown as string);
          await mod.default(req, res);
        } catch (e) {
          next(e);
        }
      } else {
        next();
      }
    });
  }
});

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), apiDevPlugin()],
})
