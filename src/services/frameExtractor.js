const ffmpeg = require('fluent-ffmpeg');
const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');
const { ensureDir } = require('../utils/fileUtils');
const config = require('../config');

/**
 * Extract frames from a video at a given FPS rate.
 * @param {string} videoPath - Absolute path to the video file
 * @param {string} jobId - Unique job identifier
 * @param {number} fps - Frames per second to extract (default from config)
 * @returns {Promise<{frames: string[], duration: number, resolution: string}>}
 */
function extractFrames(videoPath, jobId, fps = config.video.framesPerSecond) {
    return new Promise((resolve, reject) => {
        const outputDir = path.resolve(config.paths.frames, jobId);
        ensureDir(outputDir);

        const outputPattern = path.join(outputDir, 'frame-%04d.jpg');

        logger.info(`Starting frame extraction`, { jobId, videoPath, fps });

        // First get video metadata
        ffmpeg.ffprobe(videoPath, (err, metadata) => {
            if (err) {
                logger.error('FFprobe error', { jobId, error: err.message });
                return reject(new Error(`Failed to probe video: ${err.message}`));
            }

            const videoStream = metadata.streams.find((s) => s.codec_type === 'video');
            const duration = parseFloat(metadata.format.duration) || 0;
            const resolution = videoStream
                ? `${videoStream.width}x${videoStream.height}`
                : 'unknown';

            logger.info('Video metadata', { jobId, duration, resolution });

            // Extract frames
            ffmpeg(videoPath)
                .outputOptions([
                    `-vf fps=${fps}`,
                    '-q:v 2', // high quality JPEG
                    '-frames:v 120', // cap at 120 frames max
                ])
                .output(outputPattern)
                .on('start', (cmd) => {
                    logger.debug('FFmpeg command', { jobId, cmd });
                })
                .on('progress', (progress) => {
                    logger.debug('Frame extraction progress', {
                        jobId,
                        percent: progress.percent,
                    });
                })
                .on('end', () => {
                    const frames = fs
                        .readdirSync(outputDir)
                        .filter((f) => f.endsWith('.jpg'))
                        .sort()
                        .map((f) => path.join(outputDir, f));

                    logger.info(`Frame extraction complete`, {
                        jobId,
                        frameCount: frames.length,
                    });

                    resolve({ frames, duration, resolution });
                })
                .on('error', (ffmpegErr) => {
                    logger.error('FFmpeg error', {
                        jobId,
                        error: ffmpegErr.message,
                    });
                    reject(
                        new Error(`Frame extraction failed: ${ffmpegErr.message}`)
                    );
                })
                .run();
        });
    });
}

module.exports = { extractFrames };
