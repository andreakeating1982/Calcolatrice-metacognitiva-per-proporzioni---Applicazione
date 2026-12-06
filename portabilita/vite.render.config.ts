// Profilo Node separato: il normale «pnpm verify/build» continua a compilare il Worker originale.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import tailwind from '@tailwindcss/vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
const local = (file: string) => fileURLToPath(new URL('../src/lib/' + file, import.meta.url));
export default defineConfig({
  resolve: { tsconfigPaths: true, alias: [
    { find: 'cloudflare:workers', replacement: local('renderEnv.server.ts') },
    { find: /^(?:@\/lib\/|\.\/)db\.server$/, replacement: local('dbRender.server.ts') },
    { find: /^onnxruntime-web$/, replacement: 'onnxruntime-web/wasm' },
  ] },
  environments: {
    client: { build: { outDir: 'dist-render/client' } },
    // Il driver PostgreSQL è già nel lockfile del progetto come devDependency:
    // includilo nel bundle Node, così non serve reinstallarlo dopo il build.
    ssr: { resolve: { noExternal: ['postgres'] }, build: { outDir: 'dist-render/server', rollupOptions: { output: { entryFileNames: 'server.mjs' } } } },
  },
  plugins: [tailwind(), tanstackStart({ prerender: { enabled: false } }), react()],
});
