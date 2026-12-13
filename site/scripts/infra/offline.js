// Registers the service worker (../../sw.js), so the site keeps working when the connection is lost. Used by both
// pages. Without one (blocked, private browsing, http on another host) the site works as before.

export function setUpOffline() {
    if (!navigator.serviceWorker) {
        return;
    }
    navigator.serviceWorker.register(new URL('../../sw.js', import.meta.url))
        .catch((error) => console.warn('No service worker, so no offline use: ' + error));
}
