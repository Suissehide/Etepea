import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react-swc'
import { UI_DEPS } from '../ui/deps.ts'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  server: {
    port: 4270,
    // Sans strictPort, vite se rabat en silence sur le port suivant et le
    // CORS du back ne correspond plus : tout échoue en « Failed to fetch ».
    strictPort: true,
  },
  resolve: {
    // @etepea/ui est un lien vers ../ui : ses imports se résolvent depuis cette app.
    dedupe: UI_DEPS,
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [
    TanStackRouterVite({
      target: 'react',
      autoCodeSplitting: true,
      // Les tests colocalises avec les fichiers de route (ex.
      // `$serviceId.test.ts` a cote de `$serviceId.tsx`, pour verrouiller un
      // `beforeLoad`) ne sont pas des routes : sans ce filtre, le greffon
      // essaie d'y trouver un export `Route` et le build echoue.
      routeFileIgnorePattern: '\\.test\\.(ts|tsx)$',
    }),
    react(),
    tailwindcss(),
  ],
})
