import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react-swc'
import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    host: 'patient.localhost',
    port: 4290,
    // Le CORS du back attend exactement cette origine.
    strictPort: true,
    // Même origine que l'app : les cookies patient restent first-party, en direct comme derrière Caddy.
    proxy: { '/patient': 'http://localhost:3002' },
  },
  plugins: [react(), tailwindcss()],
})
