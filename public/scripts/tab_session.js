const TabSession = (function() {
    const storageKey = "comp4021.sessionScope";

    function getScope() {
        return sessionStorage.getItem(storageKey);
    }

    function setScope(scope) {
        sessionStorage.setItem(storageKey, scope);
    }

    function clear() {
        sessionStorage.removeItem(storageKey);
    }

    function request(url) {
        return fetch(url, { headers: { "X-Game-Session": getScope() || "" } });
    }

    function gameUrl(page = "") {
        return "/game/session/" + encodeURIComponent(getScope()) + "/" + page;
    }

    return { getScope, setScope, clear, request, gameUrl };
})();
