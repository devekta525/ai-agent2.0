require('dotenv').config();

const config = {
  port: parseInt(process.env.PORT, 10) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',

  openai: {
    apiKey: process.env.OPENAI_API_KEY,
    model: 'gpt-4o',
    maxTokens: 4096,
  },

  redis: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
  },

  video: {
    maxFileSizeMB: parseInt(process.env.MAX_FILE_SIZE_MB, 10) || 100,
    framesPerSecond: parseInt(process.env.FRAMES_PER_SECOND, 10) || 1,
    maxFramesPerBatch: parseInt(process.env.MAX_FRAMES_PER_BATCH, 10) || 5,
    allowedMimeTypes: ['video/mp4', 'video/avi', 'video/mov', 'video/quicktime', 'video/x-msvideo', 'video/webm', 'video/mkv', 'video/x-matroska'],
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS, 10) || 900000,
    max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 100,
  },

  worker: {
    concurrency: parseInt(process.env.WORKER_CONCURRENCY, 10) || 3,
  },

  paths: {
    uploads: 'data/uploads',
    frames: 'data/frames',
    results: 'data/results',
    logs: 'logs',
  },

  queues: {
    videoProcessing: 'video-processing',
    analysis: 'video-analysis',
  },
};

module.exports = config;
