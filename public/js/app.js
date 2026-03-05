/* ═══════════════════════════════════════════════════════════════
   CrickAI — Frontend Application Logic
   ═══════════════════════════════════════════════════════════════ */

(function () {
    'use strict';

    // ─── State ───
    const state = {
        role: null,
        file: null,
        jobId: null,
        pollInterval: null,
    };

    // ─── DOM Elements ───
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    const els = {
        // Sections
        stepRole: $('#step-role'),
        stepUpload: $('#step-upload'),
        stepProcessing: $('#step-processing'),
        stepResults: $('#step-results'),
        stepError: $('#step-error'),
        // Role
        btnBatsman: $('#btn-batsman'),
        btnBowler: $('#btn-bowler'),
        btnWicketkeeper: $('#btn-wicketkeeper'),
        // Upload
        uploadZone: $('#upload-zone'),
        fileInput: $('#file-input'),
        uploadBtn: $('#upload-btn'),
        videoPreview: $('#video-preview'),
        previewPlayer: $('#preview-player'),
        previewName: $('#preview-name'),
        previewSize: $('#preview-size'),
        removeVideo: $('#remove-video'),
        analyzeBtn: $('#analyze-btn'),
        analyzeBtnText: $('.analyze-btn-text'),
        analyzeBtnLoader: $('.analyze-btn-loader'),
        // Processing
        progressFill: $('#progress-fill'),
        progressPercent: $('#progress-percent'),
        progressStage: $('#progress-stage'),
        processingMessage: $('#processing-message'),
        // Results
        overallScore: $('#overall-score'),
        overallRing: $('#overall-ring'),
        overallTitle: $('#overall-title'),
        overallSummary: $('#overall-summary'),
        metaRole: $('#meta-role'),
        metaFrames: $('#meta-frames'),
        metaTime: $('#meta-time'),
        videoContentsCard: $('#video-contents-card'),
        videoContentsText: $('#video-contents-text'),
        invalidVideoCard: $('#invalid-video-card'),
        invalidVideoMessage: $('#invalid-video-message'),
        overallCard: $('#overall-card'),
        swGrid: $('.sw-grid'),
        scoresTableSection: $('#scores-table-section'),
        scoresTableBody: $('#scores-table-body'),
        strengthsList: $('#strengths-list'),
        weaknessesList: $('#weaknesses-list'),
        recommendationsList: $('#recommendations-list'),
        categoriesGrid: $('#categories-grid'),
        newAnalysisBtn: $('#new-analysis-btn'),
        // Error
        errorMessage: $('#error-message'),
        retryBtn: $('#retry-btn'),
    };

    // ─── Add SVG gradient for score ring ───
    function addRingGradient() {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '0');
        svg.setAttribute('height', '0');
        svg.style.position = 'absolute';
        svg.innerHTML = `
      <defs>
        <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#10b981"/>
          <stop offset="100%" stop-color="#f59e0b"/>
        </linearGradient>
      </defs>
    `;
        document.body.prepend(svg);
    }

    // ─── Role Selection ───
    function initRoleSelection() {
        [els.btnBatsman, els.btnBowler, els.btnWicketkeeper].forEach((btn) => {
            if (!btn) return;
            btn.addEventListener('click', () => {
                const role = btn.dataset.role;
                state.role = role;

                $$('.role-card').forEach((c) => c.classList.remove('selected'));
                btn.classList.add('selected');

                // Show upload section
                els.stepUpload.classList.remove('hidden');
                els.stepUpload.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        });
    }

    // ─── File Upload ───
    function initUpload() {
        // Click to upload
        els.uploadZone.addEventListener('click', (e) => {
            if (e.target !== els.removeVideo && !els.removeVideo.contains(e.target)) {
                els.fileInput.click();
            }
        });

        els.uploadBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            els.fileInput.click();
        });

        // File input change
        els.fileInput.addEventListener('change', (e) => {
            if (e.target.files[0]) handleFile(e.target.files[0]);
        });

        // Drag & drop
        els.uploadZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            els.uploadZone.classList.add('dragover');
        });

        els.uploadZone.addEventListener('dragleave', () => {
            els.uploadZone.classList.remove('dragover');
        });

        els.uploadZone.addEventListener('drop', (e) => {
            e.preventDefault();
            els.uploadZone.classList.remove('dragover');
            if (e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
        });

        // Remove video
        els.removeVideo.addEventListener('click', (e) => {
            e.stopPropagation();
            clearFile();
        });

        // Analyze button
        els.analyzeBtn.addEventListener('click', submitAnalysis);
    }

    function handleFile(file) {
        if (!file.type.startsWith('video/')) {
            alert('Please upload a video file.');
            return;
        }

        if (file.size > 100 * 1024 * 1024) {
            alert('File too large. Maximum 100MB allowed.');
            return;
        }

        state.file = file;

        // Show preview
        els.previewPlayer.src = URL.createObjectURL(file);
        els.previewName.textContent = file.name;
        els.previewSize.textContent = formatBytes(file.size);
        els.videoPreview.classList.remove('hidden');
        els.uploadZone.style.display = 'none';
        els.analyzeBtn.classList.remove('hidden');
    }

    function clearFile() {
        state.file = null;
        els.fileInput.value = '';
        els.previewPlayer.src = '';
        els.videoPreview.classList.add('hidden');
        els.uploadZone.style.display = '';
        els.analyzeBtn.classList.add('hidden');
    }

    // ─── Submit Analysis ───
    async function submitAnalysis() {
        if (!state.role || !state.file) return;

        // Disable button, show loader
        els.analyzeBtn.disabled = true;
        els.analyzeBtnText.classList.add('hidden');
        els.analyzeBtnLoader.classList.remove('hidden');

        try {
            const formData = new FormData();
            formData.append('video', state.file);
            formData.append('role', state.role);

            const response = await fetch('/api/upload', {
                method: 'POST',
                body: formData,
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.error || 'Upload failed');
            }

            state.jobId = data.jobId;

            // Transition to processing view
            showSection('processing');
            startPolling();
        } catch (error) {
            showError(error.message);
        } finally {
            els.analyzeBtn.disabled = false;
            els.analyzeBtnText.classList.remove('hidden');
            els.analyzeBtnLoader.classList.add('hidden');
        }
    }

    // ─── Polling ───
    function startPolling() {
        if (state.pollInterval) clearInterval(state.pollInterval);

        updateProgress(0, 'Queued', 'Waiting in queue...');
        activateStage('queue');

        state.pollInterval = setInterval(async () => {
            try {
                const res = await fetch(`/api/status/${state.jobId}`);
                const data = await res.json();

                if (!res.ok) {
                    throw new Error(data.error || 'Status check failed');
                }

                const progress = data.progress || 0;
                const stage = data.stage || 'waiting';
                const message = data.message || '';

                updateProgress(progress, formatStage(stage), message);

                // Update stage indicators
                if (progress >= 10) activateStage('frames');
                if (progress >= 50) activateStage('ai');
                if (progress >= 100) activateStage('done');

                // Check completion
                if (data.status === 'completed') {
                    clearInterval(state.pollInterval);
                    state.pollInterval = null;
                    await fetchResults();
                }

                if (data.status === 'failed') {
                    clearInterval(state.pollInterval);
                    state.pollInterval = null;
                    showError(message || 'Analysis failed. Please try again.');
                }
            } catch (error) {
                // Don't stop polling on network errors, just log
                console.warn('Poll error:', error);
            }
        }, 2000);
    }

    function updateProgress(percent, stage, message) {
        els.progressFill.style.width = `${percent}%`;
        els.progressPercent.textContent = `${Math.round(percent)}%`;
        els.progressStage.textContent = stage;
        els.processingMessage.textContent = message;
    }

    function activateStage(name) {
        const stageMap = {
            queue: 'stage-queue',
            frames: 'stage-frames',
            ai: 'stage-ai',
            done: 'stage-done',
        };

        const orderedStages = ['queue', 'frames', 'ai', 'done'];
        const idx = orderedStages.indexOf(name);

        orderedStages.forEach((s, i) => {
            const el = $(`#${stageMap[s]} .stage-dot`);
            if (i < idx) {
                el.classList.remove('active');
                el.classList.add('completed');
            } else if (i === idx) {
                el.classList.add('active');
                el.classList.remove('completed');
            } else {
                el.classList.remove('active', 'completed');
            }
        });
    }

    function formatStage(stage) {
        const map = {
            waiting: 'Queued',
            extracting_frames: 'Extracting Frames',
            frames_extracted: 'Frames Ready',
            analyzing: 'AI Analyzing',
            ai_analysis: 'AI Analyzing',
            scoring: 'Computing Scores',
            done: 'Complete',
        };
        return map[stage] || stage;
    }

    // ─── Fetch Results ───
    async function fetchResults() {
        try {
            const res = await fetch(`/api/result/${state.jobId}`);
            const data = await res.json();

            if (!res.ok || !data.success) {
                throw new Error(data.error || 'Failed to fetch results');
            }

            renderResults(data.data);
            showSection('results');
        } catch (error) {
            showError(error.message);
        }
    }

    // ─── Render Results ───
    function renderResults(result) {
        // Treat as valid if: valid_for_role is not false, OR we have actual analysis (non-empty categories)
        const hasAnalysis = result.categories && Object.keys(result.categories).length > 0;
        const validForRole = result.valid_for_role !== false || hasAnalysis;

        // Video contents (always show when present)
        const videoContents = result.video_contents || '';
        if (videoContents) {
            els.videoContentsText.textContent = videoContents;
            els.videoContentsCard.classList.remove('hidden');
        } else {
            els.videoContentsCard.classList.add('hidden');
        }

        // Invalid video: show message only when video has no cricketing action for selected role (no analysis returned)
        if (!validForRole) {
            els.invalidVideoCard.classList.remove('hidden');
            els.invalidVideoMessage.textContent = result.message || 'Please upload a valid respective video.';
            els.overallCard.classList.add('hidden');
            els.swGrid.classList.add('hidden');
            els.categoriesGrid.classList.add('hidden');
            els.scoresTableSection.classList.add('hidden');
            return;
        }

        els.invalidVideoCard.classList.add('hidden');
        els.overallCard.classList.remove('hidden');
        els.swGrid.classList.remove('hidden');
        els.categoriesGrid.classList.remove('hidden');
        els.scoresTableSection.classList.remove('hidden');

        // Overall score
        const overall = result.overall_average || 0;
        els.overallScore.textContent = overall.toFixed(1);

        // Animate ring
        const circumference = 2 * Math.PI * 52; // r=52
        const offset = circumference - (overall / 10) * circumference;
        setTimeout(() => {
            els.overallRing.style.strokeDashoffset = offset;
        }, 100);

        // Title
        const roleLabels = { batsman: '🏏 Batsman', bowler: '🎯 Bowler', wicketkeeper: '🧤 Wicketkeeper' };
        const roleLabel = roleLabels[result.role] || result.role;
        els.overallTitle.textContent = `${roleLabel} Analysis — ${overall.toFixed(1)}/10`;

        // Summary
        els.overallSummary.textContent = result.summary || '';

        // Meta badges
        els.metaRole.textContent = result.role?.toUpperCase() || '';
        els.metaFrames.textContent = `${result.framesAnalyzed || '?'} Frames`;
        els.metaTime.textContent = result.videoMetadata?.duration
            ? `${parseFloat(result.videoMetadata.duration).toFixed(1)}s`
            : '';

        // Strengths, Weaknesses, Recommendations
        renderList(els.strengthsList, result.top_strengths);
        renderList(els.weaknessesList, result.key_weaknesses);
        renderList(els.recommendationsList, result.recommendations);

        // Categories
        renderCategories(result.categories);

        // Scores data table
        renderScoresTable(result.categories);
    }

    function renderScoresTable(categories) {
        const tbody = els.scoresTableBody;
        tbody.innerHTML = '';

        if (!categories || Object.keys(categories).length === 0) return;

        let rowIndex = 1;
        for (const [catKey, cat] of Object.entries(categories)) {
            const categoryLabel = cat.label || catKey;
            const scores = cat.scores || {};
            const scoreEntries = Object.entries(scores);

            if (scoreEntries.length === 0) {
                const tr = document.createElement('tr');
                tr.innerHTML = `
          <td class="td-num">${rowIndex++}</td>
          <td class="td-category">${escapeHtml(categoryLabel)}</td>
          <td class="td-metric" colspan="2">—</td>
          <td class="td-comment">—</td>
        `;
                tbody.appendChild(tr);
                continue;
            }

            scoreEntries.forEach(([scoreKey, data], i) => {
                const tr = document.createElement('tr');
                const score = data.score != null ? Number(data.score) : 0;
                const scoreClass = score >= 7 ? 'high' : score >= 5 ? 'mid' : 'low';
                const metricLabel = data.label || scoreKey;
                const comment = data.comment || '—';
                const isFirstInCategory = i === 0;
                const categoryCell = isFirstInCategory
                    ? `<td class="td-category" rowspan="${scoreEntries.length}">${escapeHtml(categoryLabel)}</td>`
                    : '';
                const numCell = isFirstInCategory
                    ? `<td class="td-num" rowspan="${scoreEntries.length}">${rowIndex++}</td>`
                    : '';

                tr.innerHTML = `
          ${numCell}
          ${categoryCell}
          <td class="td-metric">${escapeHtml(metricLabel)}</td>
          <td class="td-score"><span class="score-badge score-${scoreClass}">${score.toFixed(1)}</span></td>
          <td class="td-comment">${escapeHtml(comment)}</td>
        `;
                tbody.appendChild(tr);
            });
        }
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    function renderList(container, items) {
        container.innerHTML = '';
        (items || []).forEach((item) => {
            const li = document.createElement('li');
            li.textContent = item;
            container.appendChild(li);
        });
    }

    function renderCategories(categories) {
        const grid = els.categoriesGrid;
        grid.innerHTML = '';

        let index = 1;
        for (const [key, cat] of Object.entries(categories || {})) {
            const avg = cat.category_average || 0;
            const scoreClass = avg >= 7 ? 'high' : avg >= 5 ? 'mid' : 'low';

            const card = document.createElement('div');
            card.className = 'category-card';
            card.innerHTML = `
        <div class="category-header" onclick="this.parentElement.classList.toggle('expanded')">
          <div class="category-left">
            <span class="category-index">${String(index).padStart(2, '0')}</span>
            <span class="category-name">${cat.label || key}</span>
          </div>
          <div style="display:flex;align-items:center;gap:12px;">
            <span class="category-avg score-${scoreClass}">${avg.toFixed(1)}</span>
            <span class="category-chevron">▼</span>
          </div>
        </div>
        <div class="category-body">
          ${cat.category_comment ? `<div class="category-comment">${cat.category_comment}</div>` : ''}
          <div class="score-items">
            ${renderScoreItems(cat.scores)}
          </div>
        </div>
      `;

            grid.appendChild(card);
            index++;
        }
    }

    function renderScoreItems(scores) {
        if (!scores) return '';

        return Object.entries(scores)
            .map(([key, data]) => {
                const score = data.score || 0;
                const cls = score >= 7 ? 'high' : score >= 5 ? 'mid' : 'low';
                const pct = (score / 10) * 100;

                return `
          <div class="score-item">
            <div class="score-item-info">
              <span class="score-item-label">${data.label || key}</span>
              <span class="score-item-comment">${data.comment || ''}</span>
              <div class="score-item-bar">
                <div class="score-item-bar-fill ${cls}" style="width: ${pct}%"></div>
              </div>
            </div>
            <span class="score-item-value ${cls}">${score.toFixed(1)}</span>
          </div>
        `;
            })
            .join('');
    }

    // ─── Section Management ───
    function showSection(name) {
        const sections = ['stepRole', 'stepUpload', 'stepProcessing', 'stepResults', 'stepError'];
        const sectionMap = {
            role: ['stepRole'],
            upload: ['stepRole', 'stepUpload'],
            processing: ['stepProcessing'],
            results: ['stepResults'],
            error: ['stepError'],
        };

        const visible = sectionMap[name] || [];
        sections.forEach((s) => {
            els[s].classList.toggle('hidden', !visible.includes(s));
        });

        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function showError(message) {
        els.errorMessage.textContent = message;
        showSection('error');
    }

    // ─── New Analysis / Retry ───
    function initReset() {
        els.newAnalysisBtn.addEventListener('click', resetAll);
        els.retryBtn.addEventListener('click', resetAll);
    }

    function resetAll() {
        if (state.pollInterval) {
            clearInterval(state.pollInterval);
            state.pollInterval = null;
        }

        state.role = null;
        state.file = null;
        state.jobId = null;

        $$('.role-card').forEach((c) => c.classList.remove('selected'));
        clearFile();

        // Reset progress
        els.progressFill.style.width = '0%';
        els.progressPercent.textContent = '0%';

        // Reset ring
        els.overallRing.style.strokeDashoffset = 326.7;

        // Reset stages
        $$('.stage-dot').forEach((d) => {
            d.classList.remove('active', 'completed');
        });
        $('#stage-queue .stage-dot').classList.add('active');

        showSection('role');
    }

    // ─── Utilities ───
    function formatBytes(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    }

    // ─── Init ───
    function init() {
        addRingGradient();
        initRoleSelection();
        initUpload();
        initReset();
    }

    // Wait for DOM
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
