# Deployment Guide

## Production Deployment Workflow

1. **Prerequisites**:
   - Node.js v20+
   - MongoDB v7.0+
   - Redis v7.0+
   - Docker & Docker Compose

2. **Environment Configuration**:
   - Copy `.env.example` to `.env` in `backend` and set `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `MONGO_URI`, `REDIS_URL`.

3. **Build & Startup**:
   ```bash
   # Build backend TypeScript
   cd backend && npm run build

   # Build frontend Next.js application
   cd ../frontend && npm run build

   # Start production server
   npm start
   ```
