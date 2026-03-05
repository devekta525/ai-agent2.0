# 🏏 CrickAI — AI Cricket Video Analysis

Enterprise-level AI-powered cricket video analysis tool. Upload batting or bowling videos for comprehensive technique scoring powered by OpenAI GPT-4o Vision.

## Features

- **Batsman Analysis**: 12 categories, 59 scoring points (stance, footwork, shot execution, timing, etc.)
- **Bowler Analysis**: 12 categories, 55 scoring points (run-up, release mechanics, variations, etc.)
- **Frame Extraction**: FFmpeg-powered frame extraction at configurable FPS
- **AI Vision**: GPT-4o Vision analyzes extracted frames
- **Enterprise Queue**: BullMQ + Redis distributed job processing
- **Real-time Progress**: Live status updates during analysis
- **Premium UI**: Dark-themed dashboard with animated score visualizations

## Prerequisites

- **Node.js** 18+
- **Redis** — `brew install redis && brew services start redis`
- **FFmpeg** — `brew install ffmpeg`
- **OpenAI API Key** with GPT-4o Vision access

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY

# 3. Start server (Terminal 1)
npm start

# 4. Start workers (Terminal 2)
npm run workers

# 5. Open browser
open http://localhost:3000
```

## Architecture

```
Express API → BullMQ Queue → Video Worker (FFmpeg) → Analysis Worker (GPT-4o) → Results
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/upload` | Upload video + role, returns jobId |
| GET | `/api/status/:jobId` | Job processing status + progress |
| GET | `/api/result/:jobId` | Final analysis JSON with scores |
| GET | `/api/health` | Health check |
