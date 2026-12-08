import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Standard Vite configuration for a React SPA
export default defineConfig({
  plugins: [react()],
});
