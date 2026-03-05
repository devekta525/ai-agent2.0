const logger = require('../utils/logger');

/**
 * Category display name mapping
 */
const CATEGORY_LABELS = {
    // Batsman
    setup_and_stance: 'Setup & Stance',
    backlift_mechanics: 'Backlift Mechanics',
    trigger_movement: 'Trigger Movement',
    footwork: 'Footwork',
    shot_execution: 'Shot Execution',
    decision_making: 'Decision Making',
    timing_and_coordination: 'Timing & Coordination',
    // Bowler
    run_up: 'Run-Up',
    pre_delivery_gather: 'Pre-Delivery Gather',
    load_up_position: 'Load-Up Position',
    release_mechanics: 'Release Mechanics',
    follow_through: 'Follow Through',
    variations: 'Variations',
    line_and_length_control: 'Line & Length Control',
    // Wicketkeeper
    stance_and_readiness: 'Stance & Readiness',
    glove_work_and_collection: 'Glove Work & Collection',
    catching: 'Catching',
    stumping: 'Stumping',
    diving_and_extension: 'Diving & Extension',
};

/**
 * Validate and normalize the analysis result from OpenAI.
 * Ensures all scores are 1-10, computes averages if missing.
 * @param {object} rawResult - Raw parsed JSON from OpenAI
 * @returns {object} Normalized result with guaranteed structure
 */
function normalizeScores(rawResult) {
    if (!rawResult) {
        throw new Error('Invalid analysis result: missing result');
    }

    const validForRole = rawResult.valid_for_role !== false;
    const normalized = {
        role: rawResult.role || 'unknown',
        video_contents: rawResult.video_contents || '',
        valid_for_role: validForRole,
        message: rawResult.message || '',
        summary: rawResult.summary || 'Analysis complete.',
        categories: {},
        overall_average: 0,
        top_strengths: rawResult.top_strengths || [],
        key_weaknesses: rawResult.key_weaknesses || [],
        recommendations: rawResult.recommendations || [],
    };

    if (!validForRole) {
        normalized.summary = rawResult.summary || '';
        logger.info('Video not valid for selected role', {
            role: normalized.role,
            video_contents: (normalized.video_contents || '').slice(0, 80),
        });
        return normalized;
    }

    if (!rawResult.categories || typeof rawResult.categories !== 'object') {
        throw new Error('Invalid analysis result: missing categories');
    }

    let totalScore = 0;
    let totalPoints = 0;

    for (const [categoryKey, categoryData] of Object.entries(rawResult.categories)) {
        const cat = {
            label: CATEGORY_LABELS[categoryKey] || categoryKey,
            scores: {},
            category_average: 0,
            category_comment: categoryData.category_comment || '',
        };

        let catTotal = 0;
        let catCount = 0;

        if (categoryData.scores) {
            for (const [scoreKey, scoreData] of Object.entries(categoryData.scores)) {
                const score = clampScore(scoreData?.score);
                cat.scores[scoreKey] = {
                    score,
                    label: formatLabel(scoreKey),
                    comment: scoreData?.comment || 'N/A',
                };
                catTotal += score;
                catCount++;
            }
        }

        cat.category_average =
            catCount > 0 ? parseFloat((catTotal / catCount).toFixed(1)) : 0;
        totalScore += catTotal;
        totalPoints += catCount;

        normalized.categories[categoryKey] = cat;
    }

    normalized.overall_average =
        totalPoints > 0 ? parseFloat((totalScore / totalPoints).toFixed(1)) : 0;

    logger.info('Scores normalized', {
        role: normalized.role,
        overall_average: normalized.overall_average,
        categories: Object.keys(normalized.categories).length,
        totalPoints,
    });

    return normalized;
}

/**
 * Clamp a score to 1-10 range.
 */
function clampScore(score) {
    const num = parseFloat(score);
    if (isNaN(num)) return 5;
    return Math.min(10, Math.max(1, Math.round(num * 10) / 10));
}

/**
 * Convert snake_case key to Title Case label.
 */
function formatLabel(key) {
    return key
        .replace(/_/g, ' ')
        .replace(/\bvs\b/g, 'vs.')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

module.exports = { normalizeScores, CATEGORY_LABELS };
