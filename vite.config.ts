import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react()],
      resolve: {
        alias: {
          // FIX: Replaced `__dirname` with `.` to fix "Cannot find name '__dirname'" error.
          // `path.resolve('.')` resolves from the project root where `vite` is typically run.
          '@': path.resolve('.'),
        }
      }
    };
});
