const logger = require('../utils/logger');

logger.info('🏏 CrickAI Workers starting...');

// Import workers to start them
require('./videoWorker');
require('./analysisWorker');

logger.info('✅ All workers are running');
logger.info('   📹 Video Processing Worker: listening');
logger.info('   🤖 Analysis Worker: listening');

// Graceful shutdown
process.on('SIGINT', () => {
    logger.info('Workers shutting down...');
    process.exit(0);
});

process.on('SIGTERM', () => {
    logger.info('Workers shutting down...');
    process.exit(0);
});
