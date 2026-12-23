import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// A porta vem de scripts/up.mjs (--port). strictPort impede o Vite de trocar de porta calado.
export default defineConfig({
  plugins: [react()],
  server: { strictPort: true },
})
