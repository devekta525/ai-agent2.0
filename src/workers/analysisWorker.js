const { Worker } = require('bullmq');
const IORedis = require('ioredis');
const config = require('../config');
const logger = require('../utils/logger');
const { analyzeFrames } = require('../services/openaiAnalyzer');
const { normalizeScores } = require('../services/scoringEngine');
const { writeJSON } = require('../utils/fileUtils');
const { cleanupDir } = require('../utils/fileUtils');
const path = require('path');

const connection = new IORedis({
    host: config.redis.host,
    port: config.redis.port,
    password: config.redis.password,
    maxRetriesPerRequest: null,
});

/**
 * Analysis Worker
 * 1. Receives frame paths + role from video worker
 * 2. Sends frames to OpenAI GPT-4o for analysis
 * 3. Normalizes scores via scoring engine
 * 4. Saves final result to disk
 */
const analysisWorker = new Worker(
    config.queues.analysis,
    async (job) => {
        const { framePaths, role, jobId, videoMetadata } = job.data;
        logger.info('Analysis worker started', {
            jobId,
            role,
            frameCount: framePaths.length,
        });

        try {
            // Update status
            await job.updateProgress(10);
            writeJSON(path.resolve(config.paths.results, `${jobId}-status.json`), {
                status: 'processing',
                stage: 'ai_analysis',
                progress: 60,
                message: 'Sending frames to AI for analysis...',
            });

            // Call OpenAI
            const rawResult = await analyzeFrames(framePaths, role, jobId);

            await job.updateProgress(80);
            writeJSON(path.resolve(config.paths.results, `${jobId}-status.json`), {
                status: 'processing',
                stage: 'scoring',
                progress: 85,
                message: 'Computing scores and generating report...',
            });

            // Normalize scores
            const normalizedResult = normalizeScores(rawResult);

            // Enrich with metadata — use requested role from job (user selection), not model's response
            const finalResult = {
                ...normalizedResult,
                role,
                jobId,
                videoMetadata,
                analyzedAt: new Date().toISOString(),
                framesAnalyzed: framePaths.length,
            };

            // Save result
            writeJSON(
                path.resolve(config.paths.results, `${jobId}.json`),
                finalResult
            );

            // Update status to complete
            writeJSON(path.resolve(config.paths.results, `${jobId}-status.json`), {
                status: 'completed',
                stage: 'done',
                progress: 100,
                message: 'Analysis complete!',
            });

            // Cleanup frames to save disk space
            try {
                cleanupDir(path.resolve(config.paths.frames, jobId));
            } catch (cleanupErr) {
                logger.warn('Frame cleanup failed', {
                    jobId,
                    error: cleanupErr.message,
                });
            }

            logger.info('Analysis complete', {
                jobId,
                overall_average: finalResult.overall_average,
            });

            return { success: true, overall_average: finalResult.overall_average };
        } catch (error) {
            logger.error('Analysis worker error', {
                jobId,
                error: error.message,
                stack: error.stack,
            });

            writeJSON(path.resolve(config.paths.results, `${jobId}-status.json`), {
                status: 'failed',
                stage: 'ai_analysis',
                progress: 0,
                message: `AI analysis failed: ${error.message}`,
            });

            throw error;
        }
    },
    {
        connection,
        concurrency: config.worker.concurrency,
        limiter: {
            max: 3,
            duration: 60000,
        },
        // OpenAI vision analysis can take 1–2+ minutes; prevent "could not renew lock" / "Missing lock"
        lockDuration: 600000, // 10 minutes
        lockRenewTime: 30000, // renew lock every 30s while job runs
    }
);

analysisWorker.on('completed', (job) => {
    logger.info('Analysis completed', { jobId: job.data.jobId });
});

analysisWorker.on('failed', (job, err) => {
    logger.error('Analysis failed', {
        jobId: job?.data?.jobId,
        error: err.message,
    });
});

module.exports = analysisWorker;
