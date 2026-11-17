/** FrenchSun — configuration commune, chargée avant script.js. */
(function () {
    'use strict';
    // Une page ouverte depuis le disque utilise également les services locaux.
    const isLocal = window.location.protocol === 'file:' ||
        ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);

    // En production, les routes ci-dessous doivent être servies par votre
    // serveur ou un reverse proxy. Pour des services sur un autre domaine,
    // remplacez les valeurs de production par leurs URL publiques HTTPS.
    const development = {
        API_BASE_URL: 'http://localhost:3000',
        GEOSERVER_URL: 'http://localhost:8080/geoserver/gwc/service/wms'
    };
    const production = {
        API_BASE_URL: '', // Même domaine : /api/france, /api/contact, etc.
        GEOSERVER_URL: '/geoserver/gwc/service/wms'
    };

    window.FRENCHSUN_CONFIG = Object.freeze({
        ...(isLocal ? development : production),
        MAPBOX_TOKEN: 'pk.eyJ1Ijoid2xhZmFyZ2UiLCJhIjoiY21xZ3h2dzEwMDVsdjJxczJjbDI5Zmw2MCJ9.4zFmdn_0mUF67nWrfpkx0g',
        ENABLE_DARK_THEME: false,
        PAGES_DIRECTORY: './pages/',
        DEFAULT_PAGE: 'accueil'
    });
})();
