import path from 'node:path';
import { createStudioServer } from './app.ts';

const shouldServeDist =
  process.env.NODE_ENV === 'production' ||
  process.env.SERVE_DIST === '1' ||
  process.argv.includes('--serve-dist');

const studio = createStudioServer({
  host: process.env.HOST || '127.0.0.1',
  port: Number(process.env.PORT || 3001),
  projectsDir: process.env.WS_PROJECTS_DIR || path.resolve(process.cwd(), 'projects'),
  distDir: path.resolve(process.cwd(), 'dist'),
  serveDist: shouldServeDist,
});

studio
  .start()
  .then(({ host, port, url }) => {
    console.log(`WS Card Maker API server listening at ${url}`);
    if (shouldServeDist) {
      console.log(`Serving production bundle from ${path.resolve(process.cwd(), 'dist')}`);
    }
    void host;
    void port;
  })
  .catch((err) => {
    console.error('Failed to start WS Card Maker API server:', err);
    process.exit(1);
  });
