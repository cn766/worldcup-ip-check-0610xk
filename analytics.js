/* ============================================================
   Analytics Module — Minimal Frontend Event Tracking
   T09: page_view / detection_complete / report_download
   ============================================================ */

(function () {
    'use strict';

    const STORAGE_KEY = 'wc_ip_analytics_queue';
    const ENABLED = true; // Set to false to disable all tracking

    // ==================== Helpers ====================
    function getQueue() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    }

    function saveQueue(queue) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
        } catch { /* quota exceeded — silently drop */ }
    }

    function flushQueue() {
        const queue = getQueue();
        if (queue.length === 0) return;

        // Use sendBeacon for reliability during page unload
        const endpoint = '/api/analytics'; // Replace with real endpoint
        const data = JSON.stringify({ events: queue });

        if (navigator.sendBeacon) {
            try {
                navigator.sendBeacon(endpoint, data);
                saveQueue([]);
            } catch { /* endpoint unreachable — keep queue */ }
        } else {
            // Fallback: fire-and-forget fetch
            fetch(endpoint, { method: 'POST', body: data, keepalive: true })
                .then(() => saveQueue([]))
                .catch(() => { /* keep queue for next flush */ });
        }
    }

    // Flush on page unload
    window.addEventListener('beforeunload', flushQueue);
    window.addEventListener('pagehide', flushQueue);

    // ==================== Public API ====================
    function trackEvent(eventName, params) {
        if (!ENABLED) return;

        const event = {
            event: eventName,
            params: params || {},
            timestamp: Date.now(),
            url: window.location.pathname,
            userAgent: navigator.userAgent.slice(0, 200),
        };

        // Console log for debugging (T09 verification)
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            console.log('[Analytics]', eventName, params);
        }

        // Push to queue
        const queue = getQueue();
        queue.push(event);
        saveQueue(queue);

        // Auto-flush if queue grows large
        if (queue.length >= 10) flushQueue();
    }

    // Expose
    window.trackEvent = trackEvent;
    window.__flushAnalytics = flushQueue;
})();
