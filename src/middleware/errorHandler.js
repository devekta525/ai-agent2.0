const logger = require('../utils/logger');

function errorHandler(err, req, res, _next) {
    logger.error('Unhandled error', {
        message: err.message,
        stack: err.stack,
        path: req.path,
        method: req.method,
    });

    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
            success: false,
            error: 'File too large. Maximum allowed size is 100MB.',
        });
    }

    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return res.status(400).json({
            success: false,
            error: 'Unexpected file field.',
        });
    }

    const status = err.statusCode || err.status || 500;
    res.status(status).json({
        success: false,
        error: status === 500 ? 'Internal server error' : err.message,
    });
}

module.exports = errorHandler;
