# 🚀 Enterprise AI Career Copilot Platform

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/)
[![Tests](https://img.shields.io/badge/tests-100%25%20passed-success.svg)](https://github.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-v20.x-blue.svg)](https://nodejs.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14.x-black.svg)](https://nextjs.org/)
[![FastAPI ML](https://img.shields.io/badge/ML-TF--IDF%20%2B%20Vector-green.svg)](docs/ML_PIPELINE.md)

An enterprise-grade, production-hardened **AI Career Copilot Platform** delivering dynamic resume parsing, ATS scoring, RAG conversational intelligence with persistent memory, real-time GitHub repository impact analysis, interactive mock interview evaluation with STAR framework scoring, and target company skill gap matching.

---

## 🌟 Key Platform Features

- 📄 **Resume Intelligence & ATS Scoring**: Multi-version PDF resume parsing, section extraction, and weighted ATS scoring across keyword coverage, impact metrics quantification, formatting, and readability.
- 🤖 **Production RAG AI Copilot**: Section-aware recursive chunking (400-char overlapping split), vector store indexing, hybrid similarity retrieval, persistent conversational memory, and inline source attribution.
- 🎯 **Career Intelligence & Target Company Skill Gap**: Live computation of user readiness score, target company skill gap matrix (Google, Meta, OpenAI, Microsoft, Stripe), domain skill clustering, and personalized career roadmaps.
- 🐙 **GitHub Profile & Code Security Analysis**: Live GitHub REST API profile sync, star metrics, language distribution breakdown, and automated security credential leak scanner.
- 🎙️ **Interactive AI Mock Interviews**: Multi-category interview simulations (DSA, HLD, LLD, STAR Behavioral, Frontend, Backend, ML) with dynamic technical accuracy, communication clarity, and STAR scoring.
- 📊 **Executive Telemetry Dashboard**: Real-time candidate analytics, radar competency charts, velocity progress over time, and salary benchmark insights.
- 🛡️ **Production Hardening**: Database-backed audit logging, `/readiness` health checks, Helmet security headers, CORS, rate limiting, and graceful shutdown handling.

---

## 🛠️ Technology Stack

### Backend
- **Core**: Node.js & TypeScript, Express.js
- **Database**: MongoDB with Mongoose ODM
- **Cache & Queue**: Redis & BullMQ
- **Logging & Security**: Pino HTTP Logger, Helmet, CORS, Express Rate Limit, Zod Input Validation
- **Authentication**: JWT (Access & Refresh Tokens), Bcrypt password hashing

### Frontend
- **Framework**: Next.js 14 (App Router)
- **UI & Styling**: React 18, Vanilla CSS Design System, Tailwind CSS, Lucide Icons
- **State & Data**: TanStack React Query v5, Zustand Store
- **Data Visualization**: Recharts (Radar, Area, Bar charts)

---

## 📐 System Architecture

```
                                  +-----------------------------+
                                  |   Next.js 14 Web Frontend   |
                                  | (React 18, Tailwind, Query) |
                                  +--------------+--------------+
                                                 |
                                                 | HTTPS / REST API
                                                 v
                                  +-----------------------------+
                                  | Express.js Node/TS Backend  |
                                  |  (Pino, Zod, Rate Limiter)  |
                                  +------+---------------+------+
                                         |               |
                           +-------------+               +-------------+
                           |                                           |
                           v                                           v
              +------------------------+                   +------------------------+
              |   MongoDB Database     |                   |  Redis Vector/Queue    |
              | (Users, Resumes, Logs) |                   | (Cache & BullMQ Jobs)  |
              +------------------------+                   +------------------------+
```

---

## 📁 Repository Folder Structure

```
├── backend/
│   ├── src/
│   │   ├── config/              # Environment & DB connection setup
│   │   ├── middleware/          # Auth, Rate limit, Validation, Error handler
│   │   ├── modules/
│   │   │   ├── admin/           # Admin user & telemetry endpoints
│   │   │   ├── analysis/        # ATS scoring engine & report generation
│   │   │   ├── analytics/       # Executive dashboard analytics
│   │   │   ├── auth/            # JWT authentication & user accounts
│   │   │   ├── career/          # Career intelligence & skill gap matrix
│   │   │   ├── github/          # GitHub profile scanner & REST API integration
│   │   │   ├── interview/       # Interactive mock interview AI
│   │   │   ├── ml/              # TF-IDF vectorizer & role fit recommendation
│   │   │   ├── notification/    # User notification system
│   │   │   ├── profile/         # User onboarding profile & avatar storage
│   │   │   ├── rag/             # Recursive chunking & vector search RAG
│   │   │   ├── resume/          # Resume upload, parsing & comparison
│   │   │   └── settings/        # User preference settings
│   │   ├── utils/               # AppError, JWT helpers, Pino logger
│   │   ├── app.ts               # Express application bootstrap
│   │   └── server.ts            # Server entrypoint & graceful shutdown
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── app/                 # Next.js App Router pages
│   │   ├── components/          # Navigation, Command Palette, Providers
│   │   ├── lib/                 # API fetch wrapper
│   │   └── store/               # Zustand global store
│   └── package.json
├── docs/                        # Complete technical documentation suite
├── docker-compose.yml           # Docker stack (Mongo, Redis, Backend)
├── LICENSE                      # MIT License
└── README.md
```

---

## 🚀 Quick Start & Installation

### Prerequisites
- Node.js v20.x or higher
- MongoDB v7.x
- Redis v7.x (Optional, Docker container provided)

### 1. Clone Repository & Install Dependencies
```bash
git clone https://github.com/your-org/career-copilot.git
cd career-copilot

# Install Backend Dependencies
cd backend && npm install

# Install Frontend Dependencies
cd ../frontend && npm install
```

### 2. Environment Configuration
Create a `.env` file inside `/backend`:
```env
NODE_ENV=development
PORT=4000
MONGO_URI=mongodb://localhost:27017/career-copilot
REDIS_URL=redis://localhost:6379
JWT_ACCESS_SECRET=your_super_secret_access_key_min_32_characters
JWT_REFRESH_SECRET=your_super_secret_refresh_key_min_32_characters
CLIENT_URL=http://localhost:3000
```

### 3. Run Development Servers
```bash
# Start Express Backend (Port 4000)
cd backend && npm run dev

# Start Next.js Frontend (Port 3000)
cd frontend && npm run dev
```

---

## 🐳 Docker Setup

Run the full platform stack with Docker Compose:

```bash
# Start MongoDB, Redis, and Backend services
docker compose up -d

# View real-time container logs
docker compose logs -f backend
```

---

## 🧪 Testing Suite

The platform includes full Jest unit, integration, and API test coverage across all 13 backend modules:

```bash
cd backend
npm test
```

**Test Execution Results**:
```
Test Suites: 13 passed, 13 total
Tests:       41 passed, 41 total
Snapshots:   0 total
Time:        14.778 s
```

---

## 📚 Technical Documentation Suite

For detailed technical guides, explore the `docs/` folder:

- 🏗️ [Architecture Documentation](docs/ARCHITECTURE.md)
- 🔌 [API Documentation](docs/API_DOCUMENTATION.md)
- 🗄️ [Database Schema Reference](docs/DATABASE_SCHEMA.md)
- 🤖 [ML Pipeline Guide](docs/ML_PIPELINE.md)
- 🧠 [RAG Platform Architecture](docs/RAG_PLATFORM.md)
- 🚀 [Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
- 🐳 [Docker Guide](docs/DOCKER_GUIDE.md)
- ⚙️ [Environment Setup Guide](docs/ENVIRONMENT_SETUP.md)
- 👥 [Developer Contribution Guide](docs/DEVELOPER_CONTRIBUTION.md)
- 📖 [Feature Guide](docs/FEATURE_GUIDE.md)
- 🖼️ [Screenshots & Visual Demos](docs/SCREENSHOTS.md)
- 🙏 [Acknowledgements](docs/ACKNOWLEDGEMENTS.md)
- 🔧 [Troubleshooting Guide](docs/TROUBLESHOOTING.md)

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
