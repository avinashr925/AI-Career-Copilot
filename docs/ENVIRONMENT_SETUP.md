# Environment Setup Guide

## Environment Variables Reference

### Backend (`/backend/.env`)

| Variable | Type | Default | Description |
|---|---|---|---|
| `NODE_ENV` | string | `development` | Environment mode (`development`, `test`, `production`) |
| `PORT` | number | `4000` | Port for Express server |
| `MONGO_URI` | string | `mongodb://localhost:27017/career-copilot` | MongoDB connection URI |
| `REDIS_URL` | string | `redis://localhost:6379` | Redis connection URL |
| `JWT_ACCESS_SECRET` | string | (Required min 32 chars) | Secret for JWT access token signing |
| `JWT_REFRESH_SECRET` | string | (Required min 32 chars) | Secret for JWT refresh token signing |
| `CLIENT_URL` | string | `http://localhost:3000` | Allowed CORS client URL |
