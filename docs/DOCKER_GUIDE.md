# Docker Setup & Guide

## Docker Compose Setup

Run the full stack (MongoDB, Redis, Express Backend) using Docker Compose:

```bash
# Start all containers in background
docker compose up -d

# View container logs
docker compose logs -f backend

# Stop containers
docker compose down
```
