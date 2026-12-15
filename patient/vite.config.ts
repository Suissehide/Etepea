import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react-swc'
import { defineConfig } from 'vite'

import { UI_DEPS } from '../ui/deps.ts'

export default defineConfig({
  server: {
    host: 'patient.localhost',
    port: 4290,
    // Le CORS du back attend exactement cette origine.
    strictPort: true,
    // Même origine que l'app : les cookies patient restent first-party, en direct comme derrière Caddy.
    proxy: { '/patient': 'http://localhost:3002' },
  },
  // @etepea/ui est un lien vers ../ui : ses imports se résolvent depuis cette app.
  resolve: { dedupe: UI_DEPS },
  plugins: [react(), tailwindcss()],
})
