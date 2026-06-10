/* ============================================================
   Payment Module — Pro Upgrade Skeleton
   T07: "即将上线" overlay, activatePro() placeholder
   ============================================================ */

(function () {
    'use strict';

    const PRO_STORAGE_KEY = 'wc_ip_pro_token';
    const PRO_TARGET_DATE = '2026-07-01'; // T07: expected launch date

    // ==================== State ====================
    let proActivated = false;

    function checkProStatus() {
        try {
            const token = localStorage.getItem(PRO_STORAGE_KEY);
            if (token && token.length > 10) {
                proActivated = true;
            }
        } catch { /* ignore */ }
        return proActivated;
    }

    // ==================== Activate Pro (Skeleton) ====================
    function activatePro(token) {
        if (!token || typeof token !== 'string') {
            console.warn('[Pro] Invalid token');
            return false;
        }

        // TODO: Replace with real server verification
        // Expected flow:
        // 1. POST /api/verify-token with { token }
        // 2. Server returns { valid: true, expiresAt: '...' }
        // 3. On success: localStorage.setItem(PRO_STORAGE_KEY, token)
        // 4. Reload page or update UI to reflect pro status

        try {
            localStorage.setItem(PRO_STORAGE_KEY, token.trim());
            proActivated = true;
            applyProUI();
            return true;
        } catch {
            return false;
        }
    }

    // ==================== Pro UI Updates ====================
    function applyProUI() {
        if (!proActivated) return;

        // Remove overlay
        const overlay = document.querySelector('.pro-overlay');
        if (overlay) overlay.style.display = 'none';

        // Update upgrade card CTA
        const ctaRow = document.querySelector('.upgrade-cta-row');
        if (ctaRow) {
            ctaRow.innerHTML = '<div style="color:var(--accent-green);font-weight:700;font-size:14px;">✅ 专业版已激活，感谢支持！</div>';
        }

        // Remove nudge
        const nudge = document.getElementById('progressUpgradeNudge');
        if (nudge) nudge.remove();
    }

    // ==================== Overlay: "即将上线" ====================
    function injectOverlay() {
        const upgradeCard = document.getElementById('upgradeCard');
        if (!upgradeCard) return;

        // Avoid duplicate
        if (document.querySelector('.pro-overlay')) return;

        const overlay = document.createElement('div');
        overlay.className = 'pro-overlay';
        overlay.innerHTML = `
            <div class="pro-overlay-inner">
                <div class="pro-overlay-badge">🚀 专业版即将上线</div>
                <div class="pro-overlay-date">预计 ${PRO_TARGET_DATE} 开放购买</div>
                <div class="pro-overlay-hint">扫码关注，上线第一时间通知你</div>
            </div>
        `;

        const inner = upgradeCard.querySelector('.upgrade-card-inner');
        if (inner) inner.appendChild(overlay);
    }

    // ==================== Disable Payment Buttons ====================
    function disablePayment() {
        // Disable all buttons that would trigger payment
        const nudgeBtn = document.getElementById('nudgeBtn');
        if (nudgeBtn) {
            nudgeBtn.disabled = true;
            nudgeBtn.style.opacity = '0.5';
            nudgeBtn.style.cursor = 'not-allowed';
            nudgeBtn.title = '专业版即将上线，敬请期待';
        }
    }

    // ==================== Init ====================
    function init() {
        checkProStatus();
        if (proActivated) {
            applyProUI();
        } else {
            // Delay to ensure DOM is ready
            setTimeout(() => {
                injectOverlay();
                disablePayment();
            }, 100);
        }
    }

    // Expose
    window.activatePro = activatePro;
    window.checkProStatus = checkProStatus;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
