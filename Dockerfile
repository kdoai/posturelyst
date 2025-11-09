# Multi-stage build for frontend

# Stage 1: Build the application
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package.json package-lock.json* ./

# Install dependencies
RUN npm ci

# Copy configuration files
COPY tsconfig.json tailwind.config.js postcss.config.js ./

# Copy source code and entry files
COPY src/ ./src/
COPY components/ ./components/
COPY services/ ./services/
COPY utils/ ./utils/
COPY public/ ./public/

# Copy all root-level TypeScript files
COPY App.tsx index.tsx ./
COPY constants.ts types.ts vite.config.ts vite-env.d.ts ./
COPY index.html ./

# Copy environment file for production
COPY .env.production ./

# Build the application for production
RUN npm run build -- --mode production

# Stage 2: Serve with nginx
FROM nginx:alpine

# Copy built files from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Expose port 8080
EXPOSE 8080

# Start nginx
CMD ["nginx", "-g", "daemon off;"]
