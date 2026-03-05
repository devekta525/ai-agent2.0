const { Worker } = require('bullmq');
const IORedis = require('ioredis');
const config = require('../config');
const logger = require('../utils/logger');
const { extractFrames } = require('../services/frameExtractor');
const { writeJSON } = require('../utils/fileUtils');
const path = require('path');

const connection = new IORedis({
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password,
    maxRetriesPerRequest: null,
});

/**
 * Video Processing Worker
 * 1. Receives uploaded video path + role
 * 2. Extracts frames using FFmpeg
 * 3. Stores frame paths for analysis worker
 * 4. Adds analysis job to the analysis queue
 */
const videoWorker = new Worker(
    config.queues.videoProcessing,
    async (job) => {
        const { videoPath, role, jobId } = job.data;
        logger.info('Video worker started', { jobId, role });

        try {
            // Update status
            await job.updateProgress(10);
            writeJSON(path.resolve(config.paths.results, `${jobId}-status.json`), {
                status: 'processing',
                stage: 'extracting_frames',
                progress: 10,
                message: 'Extracting frames from video...',
            });

            // Extract frames
            const { frames, duration, resolution } = await extractFrames(
                videoPath,
                jobId
            );

            await job.updateProgress(40);
            writeJSON(path.resolve(config.paths.results, `${jobId}-status.json`), {
                status: 'processing',
                stage: 'frames_extracted',
                progress: 40,
                message: `Extracted ${frames.length} frames (${duration.toFixed(1)}s video, ${resolution})`,
                frameCount: frames.length,
                duration,
                resolution,
            });

            logger.info('Frames extracted, enqueueing analysis', {
                jobId,
                frameCount: frames.length,
            });

            // Enqueue analysis job
            const { Queue } = require('bullmq');
            const analysisQueue = new Queue(config.queues.analysis, {
                connection: new IORedis({
                    host: config.redis.host,
                    port: config.redis.port,
                    password: config.redis.password,
                    maxRetriesPerRequest: null,
                })
            });

            await analysisQueue.add('analyze', {
                framePaths: frames,
                role,
                jobId,
                videoMetadata: { duration, resolution },
            }, {
                attempts: 2,
                backoff: { type: 'exponential', delay: 5000 },
            });

            await analysisQueue.close();

            await job.updateProgress(50);
            writeJSON(path.resolve(config.paths.results, `${jobId}-status.json`), {
                status: 'processing',
                stage: 'analyzing',
                progress: 50,
                message: 'AI analysis in progress...',
                frameCount: frames.length,
                duration,
                resolution,
            });

            return { success: true, frameCount: frames.length };
        } catch (error) {
            logger.error('Video worker error', {
                jobId,
                error: error.message,
                stack: error.stack,
            });

            writeJSON(path.resolve(config.paths.results, `${jobId}-status.json`), {
                status: 'failed',
                stage: 'frame_extraction',
                progress: 0,
                message: `Frame extraction failed: ${error.message}`,
            });

            throw error;
        }
    },
    {
        connection,
        concurrency: config.worker.concurrency,
        limiter: {
            max: 5,
            duration: 60000,
        },
    }
);

videoWorker.on('completed', (job) => {
    logger.info('Video processing completed', { jobId: job.data.jobId });
});

videoWorker.on('failed', (job, err) => {
    logger.error('Video processing failed', {
        jobId: job?.data?.jobId,
        error: err.message,
    });
});

module.exports = videoWorker;
