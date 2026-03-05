const fs = require('fs');
const path = require('path');

function ensureDir(dirPath) {
    const resolved = path.resolve(dirPath);
    if (!fs.existsSync(resolved)) {
        fs.mkdirSync(resolved, { recursive: true });
    }
    return resolved;
}

function cleanupDir(dirPath) {
    const resolved = path.resolve(dirPath);
    if (fs.existsSync(resolved)) {
        fs.rmSync(resolved, { recursive: true, force: true });
    }
}

function getFilesInDir(dirPath) {
    const resolved = path.resolve(dirPath);
    if (!fs.existsSync(resolved)) return [];
    return fs.readdirSync(resolved)
        .map((f) => path.join(resolved, f))
        .filter((f) => fs.statSync(f).isFile());
}

function readJSON(filePath) {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) return null;
    const raw = fs.readFileSync(resolved, 'utf-8');
    return JSON.parse(raw);
}

function writeJSON(filePath, data) {
    const resolved = path.resolve(filePath);
    ensureDir(path.dirname(resolved));
    fs.writeFileSync(resolved, JSON.stringify(data, null, 2), 'utf-8');
}

module.exports = { ensureDir, cleanupDir, getFilesInDir, readJSON, writeJSON };
