const OpenAI = require('openai');
const fs = require('fs');
const logger = require('../utils/logger');
const config = require('../config');
const { getBatsmanPrompt } = require('../prompts/batsmanPrompt');
const { getBowlerPrompt } = require('../prompts/bowlerPrompt');
const { getWicketkeeperPrompt } = require('../prompts/wicketkeeperPrompt');

const openai = new OpenAI({ apiKey: config.openai.apiKey });

/**
 * Analyze a batch of frames using OpenAI GPT-4o Vision.
 * @param {string[]} framePaths - Array of absolute paths to frame images
 * @param {string} role - 'batsman', 'bowler', or 'wicketkeeper'
 * @param {string} jobId - Job ID for logging
 * @returns {Promise<object>} Parsed analysis JSON
 */
async function analyzeFrames(framePaths, role, jobId) {
    let systemPrompt;
    if (role === 'batsman') {
        systemPrompt = getBatsmanPrompt();
    } else if (role === 'bowler') {
        systemPrompt = getBowlerPrompt();
    } else if (role === 'wicketkeeper') {
        systemPrompt = getWicketkeeperPrompt();
    } else {
        logger.warn('Unknown role, defaulting to wicketkeeper', { role, jobId });
        systemPrompt = getWicketkeeperPrompt();
    }

    // Build image content array from frames (batch them)
    const batchSize = config.video.maxFramesPerBatch;
    const batches = [];
    for (let i = 0; i < framePaths.length; i += batchSize) {
        batches.push(framePaths.slice(i, i + batchSize));
    }

    logger.info('Starting OpenAI analysis', {
        jobId,
        role,
        totalFrames: framePaths.length,
        batches: batches.length,
    });

    // If we have a small number of frames, send all at once
    // Otherwise, send in batches and merge
    if (batches.length <= 3) {
        // Send all frames at once for better context
        return await analyzeSingleBatch(framePaths, systemPrompt, role, jobId);
    }

    // For larger videos, sample key frames and analyze
    const sampledFrames = sampleKeyFrames(framePaths, 15); // Max 15 frames
    return await analyzeSingleBatch(sampledFrames, systemPrompt, role, jobId);
}

/**
 * Sample key frames evenly from the full frame set.
 */
function sampleKeyFrames(framePaths, maxFrames) {
    if (framePaths.length <= maxFrames) return framePaths;

    const step = Math.floor(framePaths.length / maxFrames);
    const sampled = [];
    for (let i = 0; i < framePaths.length && sampled.length < maxFrames; i += step) {
        sampled.push(framePaths[i]);
    }
    return sampled;
}

/**
 * Analyze a single batch of frames via GPT-4o Vision.
 */
async function analyzeSingleBatch(framePaths, systemPrompt, role, jobId, retries = 3) {
    const imageContent = framePaths.map((fp, idx) => {
        const base64 = fs.readFileSync(fp, { encoding: 'base64' });
        return {
            type: 'image_url',
            image_url: {
                url: `data:image/jpeg;base64,${base64}`,
                detail: 'low', // Use low detail to reduce token cost
            },
        };
    });

    const roleLabel =
        role === 'batsman' ? 'batting' : role === 'bowler' ? 'bowling' : 'wicketkeeping';
    const userContent = [
        {
            type: 'text',
            text: `The user has selected ${role} analysis. Analyze ONLY ${roleLabel} action from the video; ignore batting if they chose bowler/wicketkeeper, ignore bowling if they chose batsman/wicketkeeper, etc. I am providing ${framePaths.length} frames. First describe what the video contains (video_contents). If the video does not show ${roleLabel}, respond with valid_for_role: false and message: "Please upload a valid respective video." If it does show ${roleLabel}, set valid_for_role: true and provide the full analysis as specified in the system prompt (analyzing only ${roleLabel} technique).`,
        },
        ...imageContent,
    ];

    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            logger.info(`OpenAI API call attempt ${attempt}`, {
                jobId,
                frameCount: framePaths.length,
            });

            const response = await openai.chat.completions.create({
                model: config.openai.model,
                max_tokens: config.openai.maxTokens,
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userContent },
                ],
                temperature: 0.3,
                response_format: { type: 'json_object' },
            });

            const content = response.choices[0]?.message?.content;
            if (!content) {
                throw new Error('Empty response from OpenAI');
            }

            // Parse JSON from response (handle potential markdown wrapping and refusals)
            let jsonStr = content.trim();
            if (jsonStr.startsWith('```')) {
                jsonStr = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');
            }

            if (!jsonStr.startsWith('{')) {
                const preview = jsonStr.slice(0, 80).replace(/\s+/g, ' ');
                throw new Error(
                    `OpenAI returned plain text instead of JSON (e.g. refusal or error). Response: "${preview}..."`
                );
            }

            const parsed = JSON.parse(jsonStr);
            logger.info('OpenAI analysis complete', { jobId, role });
            return parsed;
        } catch (error) {
            logger.error(`OpenAI API call failed (attempt ${attempt}/${retries})`, {
                jobId,
                error: error.message,
            });

            if (attempt === retries) {
                throw new Error(
                    `OpenAI analysis failed after ${retries} attempts: ${error.message}`
                );
            }

            // Exponential backoff
            const delay = Math.pow(2, attempt) * 1000;
            logger.info(`Retrying in ${delay}ms...`, { jobId });
            await new Promise((r) => setTimeout(r, delay));
        }
    }
}

module.exports = { analyzeFrames };
