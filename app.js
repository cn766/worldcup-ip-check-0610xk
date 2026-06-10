/* ============================================================
   World Cup IP Compliance Checker - Core Logic
   Optimized with 5-Layer Growth Model
   ============================================================ */

// ==================== Sensitive Word Bank ====================
const SENSITIVE_WORDS = {
    high: [
        { word: 'FIFA', patterns: [/\bFIFA\b/g] },
        { word: '国际足联', patterns: [/国际足联/g] },
        { word: 'FIFA World Cup', patterns: [/\bFIFA\s+World\s+Cup\b/gi] },
        { word: '世界杯官方', patterns: [/世界杯官方/g] },
        { word: 'World Cup (独立词组)', patterns: [/(?<!FIFA\s)World\s+Cup/gi] },
        { word: 'Qatar 2022', patterns: [/\bQatar\s*2022\b/gi, /卡塔尔\s*2022/g] },
        { word: '2026 FIFA', patterns: [/\b2026\s*FIFA\b/gi] },
        { word: '美加墨世界杯官方', patterns: [/美加墨世界杯官方/g] },
    ],
    medium: [
        { word: '世界杯', patterns: [/世界杯/g] },
        { word: '大力神杯', patterns: [/大力神杯/g] },
        { word: 'World Cup 2026', patterns: [/\bWorld\s+Cup\s*2026\b/gi] },
        { word: '世界杯决赛', patterns: [/世界杯决赛/g] },
        { word: '世界杯冠军', patterns: [/世界杯冠军/g] },
        { word: '世界杯直播', patterns: [/世界杯直播/g] },
        { word: '世界杯转播', patterns: [/世界杯转播/g] },
    ],
    low: [
        { word: '足球盛宴', patterns: [/足球盛宴/g] },
        { word: '绿茵场', patterns: [/绿茵场/g] },
        { word: '足球狂欢', patterns: [/足球狂欢/g] },
        { word: '球王', patterns: [/球王/g] },
        { word: '足坛', patterns: [/足坛/g] },
    ],
};

// ==================== Template Definitions ====================
const TEMPLATES = [
    { name: 'FIFA 官方 Logo', file: './templates/fifa-logo.png', risk: 'high' },
    { name: '大力神杯', file: './templates/world-cup-trophy.png', risk: 'high' },
    { name: '世界杯字样图案', file: './templates/world-cup-text.png', risk: 'medium' },
];

const MATCH_THRESHOLD = 0.35;
const IMAGE_MAX_DIM = 800;

// ==================== State ====================
window.OPENCV_AVAILABLE = false;
window._detectionAborted = false;
let uploadedImageFile = null;
let uploadedImageDataUrl = null;
let imageDetectionResults = [];
let textDetectionResults = { high: [], medium: [], low: [] };
let overallScore = 100;
let detectionCount = 0;

// ==================== DOM References ====================
const dom = {
    uploadZone: document.getElementById('uploadZone'),
    fileInput: document.getElementById('fileInput'),
    uploadPreview: document.getElementById('uploadPreview'),
    previewImg: document.getElementById('previewImg'),
    fileName: document.getElementById('fileName'),
    uploadRemove: document.getElementById('uploadRemove'),
    uploadPlaceholder: document.getElementById('uploadPlaceholder'),
    textInput: document.getElementById('textInput'),
    charCount: document.getElementById('charCount'),
    btnDetect: document.getElementById('btnDetect'),
    progressContainer: document.getElementById('progressContainer'),
    progressFill: document.getElementById('progressFill'),
    progressText: document.getElementById('progressText'),
    progressUpgradeNudge: document.getElementById('progressUpgradeNudge'),
    nudgeBtn: document.getElementById('nudgeBtn'),
    results: document.getElementById('results'),
    scoreValue: document.getElementById('scoreValue'),
    scoreVerdict: document.getElementById('scoreVerdict'),
    imageDetail: document.getElementById('imageDetail'),
    textDetail: document.getElementById('textDetail'),
    btnDownload: document.getElementById('btnDownload'),
    btnCopy: document.getElementById('btnCopy'),
    toast: document.getElementById('toast'),
    shareWechat: document.getElementById('shareWechat'),
    shareWeibo: document.getElementById('shareWeibo'),
    shareCopyLink: document.getElementById('shareCopyLink'),
    floatingShare: document.getElementById('floatingShare'),
    timerCount: document.getElementById('timerCount'),
};

// ==================== Initialization ====================
document.addEventListener('DOMContentLoaded', () => {
    setupUploadZone();
    setupTextInput();
    setupDetectButton();
    setupActionButtons();
    setupQuickExperience();
    setupOpenCVLoading();
    setupFAQ();
    preloadExampleImages();
    setupShareButtons();
    setupFloatingShare();
    setupUpgradeTimer();
    setupStatCounters();
    setupNudgeButton();
    setupRandomDetectButton();   // T12
    trackEvent('page_view', { referrer: document.referrer || 'direct' }); // T09
});

// ==================== Upload Zone ====================
function setupUploadZone() {
    const zone = dom.uploadZone;
    zone.addEventListener('click', (e) => { if (e.target === dom.uploadRemove) return; dom.fileInput.click(); });
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('drag-over'); });
    zone.addEventListener('dragleave', () => { zone.classList.remove('drag-over'); });
    zone.addEventListener('drop', (e) => {
        e.preventDefault(); zone.classList.remove('drag-over');
        // T10: handle multiple files — only use the first, warn if >1
        const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/'));
        if (files.length === 0) { showToast('请拖入图片文件（PNG/JPG/WebP）'); return; }
        if (files.length > 1) { showToast(`已检测到 ${files.length} 个文件，仅加载第一个`); }
        handleFile(files[0]);
    });
    dom.fileInput.addEventListener('change', (e) => { const file = e.target.files[0]; if (file) handleFile(file); });
    dom.uploadRemove.addEventListener('click', (e) => { e.stopPropagation(); removeImage(); });
}

function handleFile(file) {
    // T10: 0-byte file
    if (file.size === 0) { showToast('文件为空（0 字节），请重新选择有效文件'); return; }
    // T10: oversized file (>20MB)
    if (file.size > 20 * 1024 * 1024) { showToast('文件大小不能超过 20MB'); return; }
    // T10: unsupported format
    const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
    const allowedExts = ['.png', '.jpg', '.jpeg', '.webp'];
    const hasValidType = allowedTypes.includes(file.type);
    const hasValidExt = allowedExts.some(ext => file.name.toLowerCase().endsWith(ext));
    if (!hasValidType && !hasValidExt) {
        showToast('仅支持 PNG / JPG / WebP 格式，当前文件：' + (file.type || '未知类型'));
        return;
    }
    // T10: possibly corrupted — will be caught in img.onerror
    uploadedImageFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
        // T04: Check dimensions and compress large images
        checkAndCompressImage(e.target.result, file);
    };
    reader.onerror = () => {
        showToast('文件读取失败，文件可能已损坏，请重新选择');
    };
    reader.readAsDataURL(file);
}

// T04: Compress images larger than 1920px
function checkAndCompressImage(dataUrl, originalFile) {
    const img = new Image();
    img.onload = () => {
        const MAX_DIM = 1920;
        if (img.width <= MAX_DIM && img.height <= MAX_DIM) {
            displayUploadedImage(dataUrl, originalFile.name);
            return;
        }
        let newWidth = img.width, newHeight = img.height;
        if (img.width >= img.height && img.width > MAX_DIM) {
            newWidth = MAX_DIM;
            newHeight = Math.round(img.height * (MAX_DIM / img.width));
        } else if (img.height > MAX_DIM) {
            newHeight = MAX_DIM;
            newWidth = Math.round(img.width * (MAX_DIM / img.height));
        }
        const canvas = document.createElement('canvas');
        canvas.width = newWidth; canvas.height = newHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, newWidth, newHeight);
        const isPNG = originalFile.type === 'image/png';
        const mimeType = isPNG ? 'image/png' : 'image/jpeg';
        canvas.toBlob((blob) => {
            const compressedDataUrl = canvas.toDataURL(mimeType, isPNG ? undefined : 0.85);
            displayUploadedImage(compressedDataUrl, originalFile.name);
            showCompressionHint();
        }, mimeType, isPNG ? undefined : 0.85);
    };
    img.onerror = () => {
        // T10: corrupted image
        showToast('图片文件已损坏或无法解码，请重新选择有效图片');
        removeImage();
    };
    img.src = dataUrl;
}

function displayUploadedImage(dataUrl, fileName) {
    uploadedImageDataUrl = dataUrl;
    dom.previewImg.src = dataUrl;
    dom.fileName.textContent = fileName;
    dom.uploadPreview.classList.add('show');
    dom.uploadPlaceholder.style.display = 'none';
    dom.uploadRemove.classList.add('show');
    dom.uploadZone.classList.add('has-image');
}

function showCompressionHint() {
    let hint = document.getElementById('compressionHint');
    if (!hint) {
        hint = document.createElement('div');
        hint.id = 'compressionHint';
        hint.className = 'compression-hint';
        dom.uploadPreview.appendChild(hint);
    }
    hint.textContent = '图片已自动压缩至 1920px 以加速检测';
    hint.style.display = 'block';
    clearTimeout(hint._timeout);
    hint._timeout = setTimeout(() => { hint.style.display = 'none'; }, 3000);
}

function removeImage() {
    uploadedImageFile = null; uploadedImageDataUrl = null; imageDetectionResults = [];
    dom.previewImg.src = '';
    dom.uploadPreview.classList.remove('show');
    dom.uploadPlaceholder.style.display = '';
    dom.uploadRemove.classList.remove('show');
    dom.uploadZone.classList.remove('has-image');
    dom.fileInput.value = '';
}

// ==================== Text Input ====================
const TEXT_WARN_THRESHOLD = 4500;
const TEXT_MAX_LENGTH = 5000;

function setupTextInput() {
    dom.textInput.addEventListener('input', () => {
        const len = dom.textInput.value.length;
        dom.charCount.textContent = `${len} / ${TEXT_MAX_LENGTH} 字`;

        // T11: 4500 字橙色预警
        if (len >= TEXT_WARN_THRESHOLD && len < TEXT_MAX_LENGTH) {
            dom.charCount.classList.add('warning');
            dom.charCount.classList.remove('danger');
        } else if (len >= TEXT_MAX_LENGTH) {
            // T11: 5000 字红色闪烁 + 截断
            dom.charCount.classList.remove('warning');
            dom.charCount.classList.add('danger');
            dom.textInput.value = dom.textInput.value.slice(0, TEXT_MAX_LENGTH);
            showToast(`文案已达 ${TEXT_MAX_LENGTH} 字上限，已自动截断`);
        } else {
            dom.charCount.classList.remove('warning', 'danger');
        }
    });
}

// ==================== Detect Button ====================
function setupDetectButton() {
    dom.btnDetect.addEventListener('click', async () => {
        const hasImage = !!uploadedImageFile;
        const hasText = dom.textInput.value.trim().length > 0;
        if (!hasImage && !hasText) { showToast('请至少上传一张图片或粘贴一段文案'); return; }
        if (dom.btnDetect.disabled) return;
        dom.results.classList.remove('show');
        dom.btnDetect.disabled = true;

        // T03: 10-second detection timeout
        let timedOut = false;
        const timeoutId = setTimeout(() => {
            timedOut = true;
            window._detectionAborted = true;
            showToast('⚠️ 检测超时（超过 10 秒），请尝试压缩图片后重试。大图片（>4000px）建议缩小至 2000px 以内。');
            dom.btnDetect.disabled = false;
            dom.progressContainer.classList.remove('show');
            dom.progressUpgradeNudge.classList.remove('show');
            imageDetectionResults = [];
            textDetectionResults = { high: [], medium: [], low: [] };
        }, 10000);

        try {
            await runDetection(hasImage, hasText);
        } catch (err) {
            console.error('Detection failed:', err);
            if (!timedOut) showToast('检测过程出错，请重试');
        } finally {
            clearTimeout(timeoutId);
            window._detectionAborted = false;
            if (!timedOut) dom.btnDetect.disabled = false;
        }
    });
}

// ==================== Detection Pipeline ====================
async function runDetection(hasImage, hasText) {
    const steps = [];
    // T01: Skip image step if OpenCV is unavailable
    if (hasImage && window.OPENCV_AVAILABLE) steps.push('image');
    if (hasText) steps.push('text');
    steps.push('report');

    dom.progressContainer.classList.add('show');
    dom.progressUpgradeNudge.classList.remove('show');
    imageDetectionResults = [];
    textDetectionResults = { high: [], medium: [], low: [] };

    // Show upgrade nudge after 1.5s delay (Layer 4: catch users at peak pain)
    const nudgeTimeout = setTimeout(() => {
        dom.progressUpgradeNudge.classList.add('show');
    }, 1500);

    for (let i = 0; i < steps.length; i++) {
        // T03: Abort check
        if (window._detectionAborted) break;
        const step = steps[i];
        const progressPct = Math.round(((i + 1) / steps.length) * 100);
        updateProgress(progressPct, getStepLabel(step));
        if (step === 'image') { await detectImages(); }
        else if (step === 'text') { detectText(); }
        else if (step === 'report') { await sleep(400); }
    }

    clearTimeout(nudgeTimeout);
    dom.progressUpgradeNudge.classList.remove('show');

    // T03: If aborted, don't show results
    if (window._detectionAborted) { dom.progressContainer.classList.remove('show'); return; }

    detectionCount++;
    calculateScore();
    renderResults();
    dom.progressContainer.classList.remove('show');

    // Show floating share button after first detection (Layer 2)
    if (detectionCount === 1 && dom.floatingShare) {
        dom.floatingShare.classList.add('show');
    }
}

function getStepLabel(step) {
    switch (step) {
        case 'image': return '正在分析图片中的 FIFA 受保护元素...';
        case 'text': return '正在扫描文案中的敏感词汇...';
        case 'report': return '正在生成风险报告...';
        default: return '处理中...';
    }
}

function updateProgress(pct, text) { dom.progressFill.style.width = pct + '%'; dom.progressText.textContent = text; }
function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

// ==================== Image Detection (OpenCV.js) ====================
async function waitForOpenCV(timeoutMs = 15000) {
    if (typeof cv !== 'undefined' && cv.Mat) return;
    return new Promise((resolve, reject) => {
        const startTime = Date.now();
        const check = setInterval(() => {
            if (typeof cv !== 'undefined' && cv.Mat) { clearInterval(check); resolve(); }
            else if (Date.now() - startTime > timeoutMs) { clearInterval(check); reject(new Error('OpenCV.js load timeout')); }
        }, 200);
    });
}

function loadImageToMat(src) {
    return new Promise((resolve, reject) => {
        const img = new Image(); img.crossOrigin = 'anonymous';
        img.onload = () => { const mat = cv.imread(img); resolve({ mat, width: img.width, height: img.height }); };
        img.onerror = () => reject(new Error('Failed to load image: ' + src));
        img.src = src;
    });
}

async function detectImages() {
    if (!uploadedImageDataUrl) return;
    // T01: Skip if OpenCV is unavailable
    if (!window.OPENCV_AVAILABLE) {
        imageDetectionResults.push({ name: '图片检测', confidence: 0, matched: false, risk: 'low', error: '未执行（OpenCV.js 未加载）' });
        return;
    }
    try { await waitForOpenCV(); } catch {
        imageDetectionResults.push({ name: 'OpenCV.js 加载失败', confidence: 0, matched: false, risk: 'high', error: '无法加载 OpenCV.js，请检查网络连接后刷新页面' });
        return;
    }
    let sourceMat = null;
    try {
        const { mat, width, height } = await loadImageToMat(uploadedImageDataUrl);
        sourceMat = mat;
        if (Math.max(width, height) > IMAGE_MAX_DIM) {
            const scale = IMAGE_MAX_DIM / Math.max(width, height);
            const newSize = new cv.Size(Math.round(width * scale), Math.round(height * scale));
            const resized = new cv.Mat(); cv.resize(sourceMat, resized, newSize, 0, 0, cv.INTER_AREA);
            sourceMat.delete(); sourceMat = resized;
        }
        for (const tpl of TEMPLATES) {
            try { const result = await detectTemplate(sourceMat, tpl); imageDetectionResults.push(result); }
            catch (err) { imageDetectionResults.push({ name: tpl.name, confidence: 0, matched: false, risk: tpl.risk, error: '模板加载失败: ' + tpl.file }); }
        }
    } catch (err) {
        imageDetectionResults.push({ name: '图片解析失败', confidence: 0, matched: false, risk: 'high', error: '无法解析上传的图片，请确认文件未损坏' });
    } finally { if (sourceMat) sourceMat.delete(); }
}

async function detectTemplate(sourceMat, templateDef) {
    let tplMat = null, srcGray = null, tplGray = null, effectiveTpl = null, resultMat = null, maskMat = null;
    try {
        const { mat } = await loadImageToMat(templateDef.file); tplMat = mat;
        srcGray = new cv.Mat(); tplGray = new cv.Mat();
        cv.cvtColor(sourceMat, srcGray, cv.COLOR_RGBA2GRAY);
        cv.cvtColor(tplMat, tplGray, cv.COLOR_RGBA2GRAY);
        effectiveTpl = tplGray;
        if (tplGray.rows > srcGray.rows || tplGray.cols > srcGray.cols) {
            const scale = Math.min(srcGray.rows / tplGray.rows, srcGray.cols / tplGray.cols) * 0.85;
            effectiveTpl = new cv.Mat();
            const newSize = new cv.Size(Math.max(1, Math.round(tplGray.cols * scale)), Math.max(1, Math.round(tplGray.rows * scale)));
            cv.resize(tplGray, effectiveTpl, newSize, 0, 0, cv.INTER_AREA);
        }
        resultMat = new cv.Mat(); maskMat = new cv.Mat();
        cv.matchTemplate(srcGray, effectiveTpl, resultMat, cv.TM_CCOEFF_NORMED, maskMat);
        const minMax = cv.minMaxLoc(resultMat, maskMat);
        return { name: templateDef.name, confidence: minMax.maxVal, matched: minMax.maxVal >= MATCH_THRESHOLD, risk: templateDef.risk };
    } finally {
        if (tplMat) tplMat.delete(); if (srcGray) srcGray.delete(); if (tplGray) tplGray.delete();
        if (resultMat) resultMat.delete(); if (maskMat) maskMat.delete();
        if (effectiveTpl && effectiveTpl !== tplGray) effectiveTpl.delete();
    }
}

// ==================== Text Detection ====================
function detectText() {
    const text = dom.textInput.value.trim();
    if (!text) return;
    for (const [level, words] of Object.entries(SENSITIVE_WORDS)) {
        for (const entry of words) {
            for (const pattern of entry.patterns) {
                pattern.lastIndex = 0; let match; const positions = [];
                while ((match = pattern.exec(text)) !== null) { positions.push(match.index); }
                if (positions.length > 0) { textDetectionResults[level].push({ word: entry.word, count: positions.length, positions }); }
            }
        }
    }
    deduplicateTextResults();
}

function deduplicateTextResults() {
    const highWords = textDetectionResults.high.map((r) => r.word);
    textDetectionResults.medium = textDetectionResults.medium.filter((item) => {
        return !highWords.some((hw) => hw.includes(item.word) || item.word.includes(hw));
    });
    textDetectionResults.low = textDetectionResults.low.filter((item) => {
        const allHigher = [...textDetectionResults.high, ...textDetectionResults.medium];
        return !allHigher.some((h) => h.word.includes(item.word) || item.word.includes(h.word));
    });
}

// ==================== Risk Scoring ====================
function calculateScore() {
    let deductions = 0;
    for (const item of textDetectionResults.high) { deductions += Math.min(item.count * 25, 50); }
    for (const item of textDetectionResults.medium) { deductions += Math.min(item.count * 12, 30); }
    for (const item of textDetectionResults.low) { deductions += Math.min(item.count * 3, 10); }
    deductions = Math.min(deductions, 70);
    const imgHigh = imageDetectionResults.filter((r) => r.matched && r.risk === 'high').length;
    const imgMedium = imageDetectionResults.filter((r) => r.matched && r.risk === 'medium').length;
    deductions += imgHigh * 25 + imgMedium * 15;
    deductions = Math.min(deductions, 100);
    overallScore = Math.max(0, 100 - deductions);
}

function getScoreLevel() { if (overallScore < 60) return 'risk-high'; if (overallScore < 80) return 'risk-medium'; return 'risk-low'; }
function getScoreVerdict() { if (overallScore < 60) return '高风险 — 强烈建议修改后再发布'; if (overallScore < 80) return '中风险 — 建议谨慎检查并调整'; return '低风险 — 合规性较好，可以发布'; }

// ==================== Render Results ====================
function renderResults() {
    const level = getScoreLevel();
    dom.scoreValue.textContent = overallScore;
    dom.scoreValue.className = 'score-value ' + level;
    dom.scoreVerdict.textContent = getScoreVerdict();
    dom.scoreVerdict.className = 'score-verdict ' + level;
    renderImageDetails();
    renderTextDetails();
    dom.results.classList.add('show');
    dom.results.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // T09: track detection_complete
    trackEvent('detection_complete', {
        score: overallScore,
        level: level.replace('risk-', ''),
        hasImage: !!uploadedImageFile,
        textLength: dom.textInput.value.length,
    });
}

function renderImageDetails() {
    const container = dom.imageDetail; container.innerHTML = '';
    if (imageDetectionResults.length === 0) { container.innerHTML = '<div class="empty-result">未上传图片</div>'; return; }
    const hasError = imageDetectionResults.some((r) => r.error);
    const hasMatch = imageDetectionResults.some((r) => r.matched);
    if (hasError && !hasMatch) {
        imageDetectionResults.forEach((r) => { if (r.error) { container.innerHTML += `<div class="risk-item risk-high"><span class="risk-icon">⚠️</span><div class="risk-content"><div class="risk-label">${escapeHtml(r.name)}: ${escapeHtml(r.error)}</div></div></div>`; } });
        return;
    }
    imageDetectionResults.forEach((r) => {
        if (r.error) return;
        const riskClass = r.matched ? r.risk : 'low';
        const icon = r.matched ? (riskClass === 'high' ? '🔴' : '🟠') : '🟢';
        const statusText = r.matched ? `检测到匹配 (置信度: ${(r.confidence * 100).toFixed(1)}%)` : '未检测到匹配';
        const confidencePct = Math.round(r.confidence * 100);
        container.innerHTML += `<div class="risk-item risk-${riskClass}"><span class="risk-icon">${icon}</span><div class="risk-content"><div class="risk-label">${escapeHtml(r.name)}<span class="confidence-bar"><span class="confidence-fill risk-${riskClass}" style="width:${Math.min(confidencePct, 100)}%"></span></span>${confidencePct}%</div><div class="risk-detail">${statusText}</div></div></div>`;
    });
}

function renderTextDetails() {
    const container = dom.textDetail; container.innerHTML = '';
    const allEmpty = textDetectionResults.high.length === 0 && textDetectionResults.medium.length === 0 && textDetectionResults.low.length === 0;
    if (allEmpty && !dom.textInput.value.trim()) { container.innerHTML = '<div class="empty-result">未输入文案</div>'; return; }
    if (allEmpty) { container.innerHTML = '<div class="empty-result">未检测到敏感词汇，合规性良好</div>'; return; }
    const sections = [
        { key: 'high', label: '高风险', cls: 'risk-high', icon: '🔴' },
        { key: 'medium', label: '中风险', cls: 'risk-medium', icon: '🟠' },
        { key: 'low', label: '低风险', cls: 'risk-low', icon: '🟢' },
    ];
    for (const sec of sections) {
        const items = textDetectionResults[sec.key]; if (items.length === 0) continue;
        for (const item of items) {
            container.innerHTML += `<div class="risk-item ${sec.cls}"><span class="risk-icon">${sec.icon}</span><div class="risk-content"><div class="risk-label">"${escapeHtml(item.word)}" — 出现 ${item.count} 次</div><div class="risk-detail">${sec.label}敏感词 · 位置: ${item.positions.slice(0, 3).map((p) => '第' + (p + 1) + '字').join(', ')}${item.positions.length > 3 ? ' ...' : ''}</div></div></div>`;
        }
    }
}

function escapeHtml(str) { const div = document.createElement('div'); div.textContent = str; return div.innerHTML; }

// ==================== Action Buttons ====================
function setupActionButtons() {
    dom.btnDownload.addEventListener('click', downloadReport);
    dom.btnCopy.addEventListener('click', copyReport);
}

async function downloadReport() {
    const reportEl = document.getElementById('reportCapture'); if (!reportEl) return;
    const originalText = dom.btnDownload.innerHTML; dom.btnDownload.disabled = true; dom.btnDownload.textContent = '正在生成...';
    try {
        const canvas = await html2canvas(reportEl, { backgroundColor: '#0b0b1a', scale: 2, useCORS: true, logging: false });
        const ctx = canvas.getContext('2d');
        const fontSize = Math.max(14, Math.round(canvas.width * 0.022));
        ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)'; ctx.textAlign = 'center';
        ctx.fillText('世界杯IP合规检测 · World Cup IP Compliance Check', canvas.width / 2, canvas.height - fontSize - 16);
        const link = document.createElement('a');
        link.download = `世界杯IP合规检测报告_${new Date().toISOString().slice(0, 10)}.png`;
        link.href = canvas.toDataURL('image/png'); link.click();
        showToast('报告长图已下载');
        // T09: track report_download
        trackEvent('report_download', { score: overallScore });
    } catch (err) { showToast('生成失败，请重试'); console.error('html2canvas error:', err); }
    finally { dom.btnDownload.disabled = false; dom.btnDownload.innerHTML = originalText; }
}

async function copyReport() {
    const lines = [];
    lines.push('========================================'); lines.push('  世界杯 IP 合规检测报告'); lines.push('========================================'); lines.push('');
    lines.push(`风险评分: ${overallScore} / 100 — ${getScoreVerdict()}`); lines.push(`检测时间: ${new Date().toLocaleString('zh-CN')}`); lines.push('');
    lines.push('--- 图片检测结果 ---');
    if (imageDetectionResults.length === 0) { lines.push('  未上传图片'); }
    else { imageDetectionResults.forEach((r) => { if (r.error) { lines.push(`  [错误] ${r.name}: ${r.error}`); } else { const status = r.matched ? `检测到匹配 (${(r.confidence * 100).toFixed(1)}%)` : '未检测到匹配'; lines.push(`  [${r.matched ? '匹配' : '安全'}] ${r.name}: ${status}`); } }); }
    lines.push(''); lines.push('--- 文案检测结果 ---');
    const allEmpty = textDetectionResults.high.length === 0 && textDetectionResults.medium.length === 0 && textDetectionResults.low.length === 0;
    if (allEmpty && !dom.textInput.value.trim()) { lines.push('  未输入文案'); }
    else if (allEmpty) { lines.push('  未检测到敏感词汇'); }
    else { for (const [level, label] of [['high', '高风险'], ['medium', '中风险'], ['low', '低风险']]) { for (const item of textDetectionResults[level]) { lines.push(`  [${label}] "${item.word}" — 出现 ${item.count} 次`); } } }
    lines.push(''); lines.push('---'); lines.push('检测结果仅供参考，不构成法律意见。'); lines.push('世界杯IP合规检测 · World Cup IP Compliance Check');
    const text = lines.join('\n');
    try { await navigator.clipboard.writeText(text); showToast('报告文本已复制到剪贴板'); } catch { showToast('复制失败，请手动复制'); }
}

// ==================== Toast ====================
function showToast(message) {
    dom.toast.textContent = message; dom.toast.classList.add('show');
    clearTimeout(dom.toast._timeout); dom.toast._timeout = setTimeout(() => { dom.toast.classList.remove('show'); }, 2500);
}

// ==================== Quick Experience ====================
const EXAMPLE_DATA = {
    'fifa-poster': { imagePath: './examples/fifa-poster.png', fileName: 'fifa-poster.jpg', text: '世界杯决赛即将开始！FIFA官方授权纪念品限时特惠，大力神杯同款钥匙扣、世界杯主题T恤，球迷必入！' },
    'football-safe': { imagePath: './examples/football-safe.png', fileName: 'football-safe.jpg', text: '昨晚的比赛太精彩了！绿茵场上的每一个瞬间都让人热血沸腾，足球盛宴果然名不虚传。分享几张现场照片。' },
    'wc-merchandise': { imagePath: './examples/wc-merchandise.png', fileName: 'wc-merchandise.jpg', text: 'World Cup 2026纪念版T恤全新上架！世界杯冠军同款设计，限量发售，错过再等四年！' },
};

function preloadExampleImages() { Object.values(EXAMPLE_DATA).forEach((data) => { const img = new Image(); img.src = data.imagePath; }); }

function setupQuickExperience() {
    const cards = document.querySelectorAll('.qe-card');
    cards.forEach((card) => {
        card.addEventListener('click', () => {
            const exampleKey = card.dataset.example; if (!exampleKey) return;
            const data = EXAMPLE_DATA[exampleKey]; if (!data) return;
            cards.forEach((c) => c.classList.remove('qe-active')); card.classList.add('qe-active');
            loadPresetExample(data.imagePath, data.fileName, data.text);
            const mainTool = document.getElementById('mainTool');
            if (mainTool) { mainTool.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        });
    });
}

async function loadPresetExample(imagePath, fileName, presetText) {
    try {
        const response = await fetch(imagePath); if (!response.ok) throw new Error('Failed to fetch');
        const blob = await response.blob();
        const file = new File([blob], fileName, { type: blob.type || 'image/png' });
        uploadedImageFile = file;
        const reader = new FileReader();
        reader.onload = (e) => {
            uploadedImageDataUrl = e.target.result;
            dom.previewImg.src = uploadedImageDataUrl; dom.fileName.textContent = fileName;
            dom.uploadPreview.classList.add('show'); dom.uploadPlaceholder.style.display = 'none';
            dom.uploadRemove.classList.add('show'); dom.uploadZone.classList.add('has-image');
            dom.textInput.value = presetText; dom.textInput.dispatchEvent(new Event('input'));
            setTimeout(() => { dom.btnDetect.click(); }, 150);
        };
        reader.readAsDataURL(blob);
    } catch (err) { console.error('Failed to load preset example:', err); showToast('示例加载失败，请手动上传'); }
}

// ==================== T12: Random Detect Button ====================
const EXAMPLE_KEYS = Object.keys(EXAMPLE_DATA);

function setupRandomDetectButton() {
    // Inject button into qe-header if not already present
    const header = document.querySelector('.qe-header');
    if (!header) return;
    if (document.getElementById('qeRandomBtn')) return; // already added

    const btn = document.createElement('button');
    btn.id = 'qeRandomBtn';
    btn.className = 'qe-random-btn';
    btn.innerHTML = '<span class="random-icon">🎲</span> 随机检测';
    header.appendChild(btn);

    btn.addEventListener('click', () => {
        const randomKey = EXAMPLE_KEYS[Math.floor(Math.random() * EXAMPLE_KEYS.length)];
        const data = EXAMPLE_DATA[randomKey];
        if (!data) return;

        // Highlight the corresponding card
        const cards = document.querySelectorAll('.qe-card');
        cards.forEach((c) => {
            if (c.dataset.example === randomKey) {
                c.classList.add('qe-active');
                c.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            } else {
                c.classList.remove('qe-active');
            }
        });

        loadPresetExample(data.imagePath, data.fileName, data.text);
        const mainTool = document.getElementById('mainTool');
        if (mainTool) { mainTool.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

        trackEvent('random_example_click', { example: randomKey });
    });
}

// ==================== OpenCV Loading State ====================
function setupOpenCVLoading() {
    const cvLoading = document.getElementById('cvLoading');

    // Already loaded
    if (typeof cv !== 'undefined' && cv.Mat) {
        window.OPENCV_AVAILABLE = true;
        if (cvLoading) cvLoading.classList.remove('show');
        return;
    }

    if (cvLoading) cvLoading.classList.add('show');

    // T01: Poll every 200ms, max 40 tries = 8 seconds
    let pollCount = 0;
    const maxPolls = 40;

    const poll = setInterval(() => {
        pollCount++;
        if (typeof cv !== 'undefined' && cv.Mat) {
            clearInterval(poll);
            window.OPENCV_AVAILABLE = true;
            if (cvLoading) cvLoading.classList.remove('show');
            return;
        }
        if (pollCount >= maxPolls) {
            clearInterval(poll);
            window.OPENCV_AVAILABLE = false;
            if (cvLoading) cvLoading.classList.remove('show');
            applyOpenCVDegradation();
        }
    }, 200);
}

// T01: Apply degradation UI
function applyOpenCVDegradation() {
    dom.uploadZone.classList.add('upload-disabled');

    const warningBar = document.createElement('div');
    warningBar.id = 'cvDegradationWarning';
    warningBar.className = 'cv-degradation-warning';
    warningBar.innerHTML = '<span>⚠️ 图片检测功能暂时不可用（OpenCV.js 加载超时），您仍可使用文案合规检测。</span><button id="cvRetryBtn" class="cv-retry-btn">重试加载</button>';

    const panel = dom.uploadZone.parentElement;
    panel.insertBefore(warningBar, dom.uploadZone);

    document.getElementById('cvRetryBtn').addEventListener('click', retryOpenCVLoad);
}

// T01: Retry loading OpenCV.js
function retryOpenCVLoad() {
    const warningBar = document.getElementById('cvDegradationWarning');
    const retryBtn = document.getElementById('cvRetryBtn');
    if (retryBtn) {
        retryBtn.disabled = true;
        retryBtn.textContent = '加载中...';
    }

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://docs.opencv.org/4.x/opencv.js';

    let pollCount = 0;
    const maxPolls = 40;
    const poll = setInterval(() => {
        pollCount++;
        if (typeof cv !== 'undefined' && cv.Mat) {
            clearInterval(poll);
            window.OPENCV_AVAILABLE = true;
            dom.uploadZone.classList.remove('upload-disabled');
            if (warningBar) warningBar.remove();
            showToast('OpenCV.js 加载成功，图片检测功能已恢复');
        } else if (pollCount >= maxPolls) {
            clearInterval(poll);
            if (retryBtn) {
                retryBtn.disabled = false;
                retryBtn.textContent = '重试加载';
            }
            showToast('OpenCV.js 加载仍然超时，请检查网络后刷新页面');
        }
    }, 200);

    document.head.appendChild(script);
}

// ==================== FAQ Accordion ====================
function setupFAQ() {
    const faqItems = document.querySelectorAll('.faq-item');
    faqItems.forEach((item) => {
        const question = item.querySelector('.faq-question'); if (!question) return;
        question.addEventListener('click', () => {
            const isOpen = item.classList.contains('open');
            faqItems.forEach((i) => i.classList.remove('open'));
            if (!isOpen) { item.classList.add('open'); }
        });
    });
}

// ==================== Layer 2: Share Buttons ====================
function setupShareButtons() {
    // WeChat: copy link
    if (dom.shareWechat) {
        dom.shareWechat.addEventListener('click', () => {
            copyPageLink('链接已复制，打开微信发送给朋友');
        });
    }
    // Weibo: open share URL
    if (dom.shareWeibo) {
        dom.shareWeibo.addEventListener('click', () => {
            const text = `我刚用世界杯IP合规检测工具测了一下我的内容，风险评分${overallScore}分！快来测测你的内容是否合规 →`;
            const url = window.location.href;
            window.open(`https://service.weibo.com/share/share.php?title=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank', 'width=600,height=400');
        });
    }
    // Copy link
    if (dom.shareCopyLink) {
        dom.shareCopyLink.addEventListener('click', () => {
            copyPageLink('链接已复制到剪贴板');
        });
    }
}

function copyPageLink(message) {
    const url = window.location.href;
    if (navigator.clipboard) {
        navigator.clipboard.writeText(url).then(() => { showToast(message); }).catch(() => { fallbackCopy(url, message); });
    } else { fallbackCopy(url, message); }
}

function fallbackCopy(text, message) {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); showToast(message); } catch { showToast('复制失败'); }
    document.body.removeChild(ta);
}

// ==================== Layer 2: Floating Share Button ====================
function setupFloatingShare() {
    if (!dom.floatingShare) return;
    dom.floatingShare.addEventListener('click', () => {
        copyPageLink('链接已复制，分享给朋友吧！');
    });
}

// ==================== Layer 4: Upgrade Timer ====================
function setupUpgradeTimer() {
    if (!dom.timerCount) return;
    // Use localStorage to persist timer across page loads
    const TIMER_KEY = 'wc-ip-timer-end';
    let endTime;
    try {
        endTime = localStorage.getItem(TIMER_KEY);
    } catch {
        endTime = null;
    }
    if (!endTime || parseInt(endTime) < Date.now()) {
        // Reset to 24 hours from now
        endTime = Date.now() + 24 * 60 * 60 * 1000;
        try { localStorage.setItem(TIMER_KEY, endTime.toString()); } catch { /* localStorage unavailable */ }
    }
    endTime = parseInt(endTime);

    function updateTimer() {
        const remaining = endTime - Date.now();
        if (remaining <= 0) {
            dom.timerCount.textContent = '00:00:00';
            // Reset for next cycle
            endTime = Date.now() + 24 * 60 * 60 * 1000;
            try { localStorage.setItem(TIMER_KEY, endTime.toString()); } catch { /* localStorage unavailable */ }
            return;
        }
        const hours = Math.floor(remaining / 3600000);
        const mins = Math.floor((remaining % 3600000) / 60000);
        const secs = Math.floor((remaining % 60000) / 1000);
        dom.timerCount.textContent = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    updateTimer();
    window._upgradeTimerInterval = setInterval(updateTimer, 1000);
}

// ==================== Layer 4: Nudge Button ====================
function setupNudgeButton() {
    if (!dom.nudgeBtn) return;
    dom.nudgeBtn.addEventListener('click', () => {
        const upgradeCard = document.getElementById('upgradeCard');
        if (upgradeCard) {
            upgradeCard.classList.add('show');
            upgradeCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    });
}

// ==================== Layer 3: Stat Counter Animation ====================
function setupStatCounters() {
    const statNumbers = document.querySelectorAll('.stat-number[data-target]');
    if (!statNumbers.length) return;

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                animateCounter(entry.target);
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.5 });

    statNumbers.forEach((el) => observer.observe(el));
}

function animateCounter(element) {
    const target = parseInt(element.dataset.target);
    const duration = 1500;
    const startTime = performance.now();

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        // Ease out cubic
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(target * eased);
        element.textContent = current;
        if (progress < 1) { requestAnimationFrame(update); }
        else { element.textContent = target; }
    }

    requestAnimationFrame(update);
}

// ==================== Show Upgrade & SEO after Results ====================
const originalRenderResults = renderResults;
renderResults = function () {
    originalRenderResults();
    const upgradeCard = document.getElementById('upgradeCard');
    if (upgradeCard) { setTimeout(() => { upgradeCard.classList.add('show'); }, 300); }
};
