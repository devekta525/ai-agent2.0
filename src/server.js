const express = require('express');
const multer = require('multer');
const cors = require('cors');
const compression = require('compression');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { Queue } = require('bullmq');
const IORedis = require('ioredis');

const config = require('./config');
const logger = require('./utils/logger');
const { ensureDir } = require('./utils/fileUtils');
const { readJSON } = require('./utils/fileUtils');
const rateLimiter = require('./middleware/rateLimiter');
const errorHandler = require('./middleware/errorHandler');

// Ensure data directories exist
ensureDir(config.paths.uploads);
ensureDir(config.paths.frames);
ensureDir(config.paths.results);

// Redis connection for BullMQ
const connection = new IORedis({
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password,
    maxRetriesPerRequest: null,
});

// Job queue
const videoQueue = new Queue(config.queues.videoProcessing, { connection });

// Multer storage config
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, path.resolve(config.paths.uploads));
    },
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        cb(null, `${uuidv4()}${ext}`);
    },
});

const upload = multer({
    storage,
    limits: {
        fileSize: config.video.maxFileSizeMB * 1024 * 1024,
    },
    fileFilter: (req, file, cb) => {
        // Accept common video types
        if (
            file.mimetype.startsWith('video/') ||
            config.video.allowedMimeTypes.includes(file.mimetype)
        ) {
            cb(null, true);
        } else {
            cb(new Error('Only video files are allowed'), false);
        }
    },
});

// Express app
const app = express();

// Middleware
app.use(cors());
app.use(compression());
app.use(express.json());
app.use(rateLimiter);

// Serve static frontend
app.use(express.static(path.join(__dirname, '..', 'public')));

// ─── Health Check ───────────────────────────────────────────────
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        service: 'CrickAI',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
    });
});

// ─── Upload Video ───────────────────────────────────────────────
app.post('/api/upload', upload.single('video'), async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                error: 'No video file provided. Please upload a video.',
            });
        }

        const role = req.body.role;
        if (!role || !['batsman', 'bowler', 'wicketkeeper'].includes(role)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid role. Must be "batsman", "bowler", or "wicketkeeper".',
            });
        }

        const jobId = uuidv4();
        const videoPath = path.resolve(req.file.path);

        logger.info('Video upload received', {
            jobId,
            role,
            filename: req.file.originalname,
            size: req.file.size,
        });

        // Write initial status
        const { writeJSON } = require('./utils/fileUtils');
        writeJSON(path.resolve(config.paths.results, `${jobId}-status.json`), {
            status: 'queued',
            stage: 'waiting',
            progress: 0,
            message: 'Video uploaded. Waiting in queue...',
        });

        // Enqueue video processing job
        await videoQueue.add(
            'process',
            { videoPath, role, jobId },
            {
                jobId,
                attempts: 2,
                backoff: { type: 'exponential', delay: 5000 },
                removeOnComplete: 100,
                removeOnFail: 50,
            }
        );

        res.status(202).json({
            success: true,
            jobId,
            message: 'Video uploaded and queued for analysis.',
        });
    } catch (error) {
        next(error);
    }
});

// ─── Job Status ─────────────────────────────────────────────────
app.get('/api/status/:jobId', (req, res) => {
    const { jobId } = req.params;
    const statusPath = path.resolve(
        config.paths.results,
        `${jobId}-status.json`
    );
    const status = readJSON(statusPath);

    if (!status) {
        return res.status(404).json({
            success: false,
            error: 'Job not found.',
        });
    }

    res.json({ success: true, ...status });
});

// ─── Job Result ─────────────────────────────────────────────────
app.get('/api/result/:jobId', (req, res) => {
    const { jobId } = req.params;
    const resultPath = path.resolve(config.paths.results, `${jobId}.json`);
    const result = readJSON(resultPath);

    if (!result) {
        // Check if still processing
        const statusPath = path.resolve(
            config.paths.results,
            `${jobId}-status.json`
        );
        const status = readJSON(statusPath);

        if (status && status.status !== 'completed') {
            return res.status(202).json({
                success: false,
                error: 'Analysis not yet complete.',
                status: status.status,
                progress: status.progress,
            });
        }

        return res.status(404).json({
            success: false,
            error: 'Result not found.',
        });
    }

    res.json({ success: true, data: result });
});

// Error handler
app.use(errorHandler);

// Start server
app.listen(config.port, () => {
    logger.info(`🏏 CrickAI Server running on port ${config.port}`);
    logger.info(`   Environment: ${config.nodeEnv}`);
    logger.info(`   Open http://localhost:${config.port} in your browser`);
});

module.exports = app;
