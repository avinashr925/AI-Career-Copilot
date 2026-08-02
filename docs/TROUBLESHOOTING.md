# Troubleshooting Guide

## Common Issues & Resolutions

### 1. MongoDB Connection Failed
- **Symptom**: `MongoServerError: connect ECONNREFUSED 127.0.0.1:27017`
- **Fix**: Ensure local MongoDB instance or Docker container is running (`docker compose up -d mongo`).

### 2. Invalid Environment Variables
- **Symptom**: `❌ Invalid environment configuration: { JWT_ACCESS_SECRET: ['Required'] }`
- **Fix**: Ensure `.env` file exists in `backend` and contains secrets of at least 32 characters.

### 3. Rate Limit Exceeded
- **Symptom**: `HTTP 429 Too Many Requests`
- **Fix**: Wait for the 15-minute rate limit window to reset or adjust `RATE_LIMIT_MAX` in `backend/.env`.
