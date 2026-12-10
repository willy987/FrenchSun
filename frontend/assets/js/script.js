'use strict';

/* =========================================================
   1. CONFIGURATION ET DONNÉES
   ========================================================= */

const FRENCHSUN_CONFIG = window.FRENCHSUN_CONFIG;

const MONTHS = [
    'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin',
    'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'
];

const MONTH_NAMES = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre',
    'Décembre'
];

const DEFAULT_IRRADIANCE = 1200;

const ORIENTATION_FACTORS = {
    sud: 1,
    'sud-est': 0.95,
    'sud-ouest': 0.95,
    est: 0.85,
    ouest: 0.85,
    nord: 0.55,
    'nord-est': 0.60,
    'nord-ouest': 0.60
};

const INCLINATION_FACTORS = {
    '0': 0.75,
    '5': 0.82,
    '10': 0.88,
    '15': 0.95,
    '20': 0.98,
    '25': 0.99,
    '30': 1,
    '35': 0.98,
    '40': 0.95,
    '45': 0.90,
    '50': 0.85,
    '60': 0.75,
    '70': 0.65,
    '80': 0.55,
    '90': 0.40
};

const EXPLORER_PRODUCTS = {
    GHI: {
        label: 'Énergie solaire',
        rasterPrefix: 'GTI_REAL',
        labelPrefix: 'GHI_REAL'
    },
    Ensol: {
        label: 'Ensoleillement',
        rasterPrefix: 'ENSOL',
        labelPrefix: 'ENSOL'
    },
    temp: {
        label: 'Température',
        rasterPrefix: 'TEMPERATURE',
        labelPrefix: 'TEMPERATURE'
    }
};

const LEGEND_DEFINITIONS = {
    GHI: {
        title: 'Énergie solaire (kWh/m²)',
        values: [
            20, 40, 60, 80, 100, 120,
            140, 160, 180, 200, 220, 240
        ],
        barId: 'ghi-legend-bar'
    },
    temp: {
        title: 'Température (°C)',
        values: [
            2, 4, 6, 8, 10, 12,
            14, 16, 18, 20, 22, 24
        ],
        barId: 'temp-legend-bar'
    },
    Ensol: {
        title: 'Ensoleillement',
        values: [],
        barId: 'ensol-legend-bar'
    }
};

/* =========================================================
   2. GRAPHIQUES D’EXPLORER
   ========================================================= */

const CHART_DEFINITIONS = [
    {
        key: 'solarPotential',
        field: 'rss',
        type: 'line',
        label: 'Irradiance globale',
        color: '#FFB000',
        border: '#E59400',
        unitLabel: 'kWh/m²',
        tooltipSuffix: ' kWh/m²'
    },
    {
        key: 'sunshine',
        field: 'ens',
        type: 'bar',
        label: 'Jours ensoleillés',
        color: '#f39c12',
        border: '#e67e22',
        unitLabel: 'Jours',
        tooltipSuffix: ' jours'
    },
    {
        key: 'temperature',
        field: 'tmp',
        type: 'line',
        label: 'Température moyenne',
        color: '#e74c3c',
        border: '#e74c3c',
        unitLabel: 'Température (°C)',
        tooltipSuffix: ' °C'
    }
];

const EXPLORER_CHART_PRODUCTS = {
    GHI: {
        key: 'solarPotential',
        title: "Évolution de l'énergie solaire dans la commune",
        monthlyTitle:
            "Moyenne mensuelle de l'énergie solaire dans la commune"
    },
    Ensol: {
        key: 'sunshine',
        title: "Évolution de l'ensoleillement dans la commune",
        monthlyTitle:
            "Moyenne mensuelle de l'ensoleillement dans la commune"
    },
    temp: {
        key: 'temperature',
        title: 'Évolution de la température dans la commune',
        monthlyTitle:
            'Moyenne mensuelle de la température dans la commune'
    }
};

const EXPLORER_CHART_YEARS = {
    GHI: Array.from({ length: 9 }, (_, index) => 2018 + index),
    Ensol: Array.from({ length: 9 }, (_, index) => 2018 + index),
    temp: Array.from({ length: 27 }, (_, index) => 2000 + index)
};

/* =========================================================
   3. ROUTES ET ÉTAT DE L’APPLICATION
   ========================================================= */

const PAGE_ROUTES = Object.freeze({
    accueil: {
        file: 'accueil.html',
        key: 'home',
        bodyClass: 'page-home',
        title: 'FrenchSun — Potentiel solaire en France'
    },
    calculateur: {
        file: 'calculateur.html',
        key: 'calculator',
        bodyClass: 'page-calculateur',
        title: 'Calculateur solaire — FrenchSun'
    },
    explorer: {
        file: 'explorer.html',
        key: 'explorer',
        bodyClass: 'page-explorer',
        title: 'Explorer les données — FrenchSun'
    },
    blog: {
        file: 'blog.html',
        key: 'blog',
        bodyClass: 'page-blog',
        title: 'Blog — FrenchSun'
    },
    contact: {
        file: 'contact.html',
        key: 'contact',
        bodyClass: 'page-contact',
        title: 'Contact — FrenchSun'
    }
});

let elements = {};

let currentRoute = null;
let currentPageKey = 'other';

let pageVersion = 0;
let navigationVersion = 0;

let pageAbortController = null;
let navigationAbortController = null;

let map = null;
let calculatorMap = null;
let addressMarker = null;

let explorerStyleReady = false;
let explorerResizeObserver = null;
let appliedExplorerSelection = '';

let currentLegendProduct = null;
let currentTheme = 'light';
let previousModalFocus = null;

let selectedCommune = null;
let selectedExplorerCommune = null;

let calculatorCommuneSearch = null;
let explorerCommuneSearch = null;

let addressSearchVersion = 0;
let legendRequestVersion = 0;

const pageObservers = new Set();
const legendCache = new Map();
const dismissibleDropdowns = new Map();
const calculatorDropdownControllers = new Map();

// Cache des séries annuelles reçues de PostgreSQL (GHI et température).
const explorerAnnualCache = new Map();
let explorerAnnualRequestVersion = 0;
// Cache et protection contre les réponses tardives du graphique mensuel.
const explorerMonthlyCache = new Map();
let explorerMonthlyRequestVersion = 0;

const EXPLORER_MAIN_SOURCE = 'explorer-data-source';
const EXPLORER_MAIN_LAYER = 'explorer-data-layer';


/* =========================================================
   4. UTILITAIRES
   ========================================================= */

function byId(id) {
    return document.getElementById(id);
}

function setText(id, text) {
    const element = byId(id);

    if (element) {
        element.textContent = text;
    }
}

function getCurrentPage() {
    return currentPageKey;
}

function debounce(callback, delay = 250) {
    let timer;

    return (...args) => {
        window.clearTimeout(timer);

        const version = pageVersion;

        timer = window.setTimeout(() => {
            if (version === pageVersion) {
                callback(...args);
            }
        }, delay);
    };
}

function numericValue(id, fallback) {
    const raw = byId(id)?.value;

    if (raw === undefined || raw === '') {
        return fallback;
    }

    const value = Number(raw);

    return Number.isFinite(value) ? value : fallback;
}

function dataNumber(value) {
    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

function apiUrl(path, parameters = {}) {
    const base =
        FRENCHSUN_CONFIG.API_BASE_URL.replace(/\/+$/, '');

    const url = new URL(
        `${base}${path}`,
        window.location.href
    );

    Object.entries(parameters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
            url.searchParams.set(key, String(value));
        }
    });

    return url.href;
}

async function fetchJson(url, options = {}) {
    const signal =
        options.signal || pageAbortController?.signal;

    const response = await fetch(url, {
        ...options,
        signal
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    if (signal?.aborted) {
        throw new DOMException(
            'Requête annulée.',
            'AbortError'
        );
    }

    return data;
}

function collectElements() {
    elements = {
        globalLoading: byId('global-loading'),

        hamburgerBtn: byId('hamburgerBtn'),
        mobileNav: byId('mobileNav'),
        themeToggle: byId('theme-toggle'),

        errorModal: byId('error-modal'),
        errorMessage: byId('error-message'),
        errorClose: byId('error-close'),

        mapLoading: byId('map-loading'),
        mapSkeleton: byId('map-skeleton'),

        solarCalculatorForm: byId('solarCalculatorForm'),
        calculatorResults: byId('calculatorResults'),
        calculatorChart: byId('calculatorChart'),

        contactForm: byId('contactForm')
    };
}

/* =========================================================
   5. THÈME
   ========================================================= */

function initTheme() {
    let savedTheme = null;

    try {
        savedTheme =
            localStorage.getItem('frenchsun-theme');
    } catch (error) {
        console.warn(
            'Préférence de thème indisponible.',
            error
        );
    }

    currentTheme = ['light', 'dark'].includes(savedTheme)
        ? savedTheme
        : FRENCHSUN_CONFIG.ENABLE_DARK_THEME
            ? 'dark'
            : 'light';

    document.body.dataset.theme = currentTheme;

    updateThemeToggleIcon();
    positionThemeToggleInHeader();
    window.addEventListener('resize', positionThemeToggleInHeader);
}

/* Positionner l'interrupteur juste avant « Accueil » sur ordinateur.
   Sur mobile, le conserver visible dans l'en-tête à côté du menu. */
function positionThemeToggleInHeader() {
    const button = byId('theme-toggle');
    const header = document.querySelector('header .header-container');
    if (!button || !header) return;

    const nav = header.querySelector('.desktop-nav');
    const list = nav?.querySelector('ul');
    const accueil = list?.querySelector('a[data-page="accueil"], a[href*="accueil"]')
        || list?.querySelector('a');
    const desktop = window.matchMedia('(min-width: 993px)').matches;

    if (desktop && list && accueil?.closest('li')) {
        let item = list.querySelector('.fs-theme-nav-item');
        if (!item) {
            item = document.createElement('li');
            item.className = 'fs-theme-nav-item';
        }
        item.appendChild(button);
        list.insertBefore(item, accueil.closest('li'));
    } else {
        // Éviter de laisser l'interrupteur dans une navigation masquée.
        const hamburger = header.querySelector('.hamburger');
        if (hamburger) header.insertBefore(button, hamburger);
        else header.appendChild(button);
    }
}

function updateThemeToggleIcon() {
    const button = elements.themeToggle;
    if (!button) return;

    // Conserver le bouton #theme-toggle et son gestionnaire de clic existant.
    // Construire l'interrupteur une seule fois, même après navigation interne.
    if (!button.querySelector('.fs-theme-switch-track')) {
        button.replaceChildren();
        const track = document.createElement('span');
        track.className = 'fs-theme-switch-track';
        track.setAttribute('aria-hidden', 'true');

        const thumb = document.createElement('span');
        thumb.className = 'fs-theme-switch-thumb';
        const icon = document.createElement('i');
        icon.className = 'fas fa-sun';
        thumb.appendChild(icon);
        track.appendChild(thumb);
        button.appendChild(track);
    }

    const isDark = currentTheme === 'dark';
    button.classList.add('fs-theme-switch');
    button.classList.toggle('is-dark', isDark);
    button.setAttribute('type', 'button');
    button.setAttribute('role', 'switch');
    button.setAttribute('aria-checked', String(isDark));
    button.setAttribute('aria-label', isDark
        ? 'Mode sombre activé — passer en mode clair'
        : 'Mode clair activé — passer en mode sombre');
    button.setAttribute('title', isDark
        ? 'Passer en mode clair'
        : 'Passer en mode sombre');

    const icon = button.querySelector('.fs-theme-switch-thumb i');
    if (icon) icon.className = isDark ? 'fas fa-moon' : 'fas fa-sun';
}

function toggleTheme() {
    currentTheme = currentTheme === 'light'
        ? 'dark'
        : 'light';

    document.body.dataset.theme = currentTheme;

    try {
        localStorage.setItem(
            'frenchsun-theme',
            currentTheme
        );
    } catch (error) {
        console.warn(
            'Enregistrement du thème indisponible.',
            error
        );
    }

    updateThemeToggleIcon();
    FrenchSunEnergy.redraw();

    if (getCurrentPage() === 'explorer') {
        updateExplorerChart();
    }

    if (
        getCurrentPage() === 'calculator' &&
        typeof Chart !== 'undefined'
    ) {
        const canvas = byId('calculatorChart');

        const chart = canvas
            ? Chart.getChart(canvas)
            : null;

        if (chart) {
            const { textColor, gridColor } =
                getChartColors();

            chart.options.scales.x.ticks.color = textColor;
            chart.options.scales.x.grid.color = gridColor;

            chart.options.scales.y.ticks.color = textColor;
            chart.options.scales.y.grid.color = gridColor;
            chart.options.scales.y.title.color = textColor;

            chart.update();
        }
    }
}

/* =========================================================
   6. NAVIGATION COMMUNE ET MESSAGES
   ========================================================= */

function highlightActiveNavLink() {
    document.querySelectorAll(
        '.desktop-nav a, .mobile-nav a'
    ).forEach(link => {
        const active =
            link.dataset.page === currentRoute;

        link.classList.toggle('active', active);

        if (active) {
            link.setAttribute('aria-current', 'page');
        } else {
            link.removeAttribute('aria-current');
        }
    });
}

function closeMobileMenu() {
    elements.hamburgerBtn?.classList.remove('active');
    elements.mobileNav?.classList.remove('active');

    elements.hamburgerBtn?.setAttribute(
        'aria-expanded',
        'false'
    );
}

function showError(message) {
    if (
        !elements.errorModal ||
        !elements.errorMessage ||
        !elements.errorClose
    ) {
        console.error(message);
        return;
    }

    previousModalFocus = document.activeElement;

    elements.errorMessage.textContent = message;
    elements.errorModal.classList.add('visible');

    elements.errorModal.setAttribute(
        'aria-hidden',
        'false'
    );

    elements.errorClose.focus();
}

function hideError() {
    elements.errorModal?.classList.remove('visible');

    elements.errorModal?.setAttribute(
        'aria-hidden',
        'true'
    );

    previousModalFocus?.focus?.();
    previousModalFocus = null;
}

function setupCommonEventListeners() {
    highlightActiveNavLink();

    /*
       Gestionnaire permanent pour le bouton Nouveau calcul.
       Il fonctionne après chaque chargement du calculateur.
    */
    document.addEventListener(
        'click',
        handleNewCalculation
    );

    elements.hamburgerBtn?.addEventListener('click', () => {
        const open =
            !elements.hamburgerBtn.classList.contains('active');

        elements.hamburgerBtn.classList.toggle('active', open);
        elements.mobileNav?.classList.toggle('active', open);

        elements.hamburgerBtn.setAttribute(
            'aria-expanded',
            String(open)
        );
    });

    document.querySelectorAll(
        '.mobile-nav a, .desktop-nav a'
    ).forEach(link => {
        link.addEventListener('click', closeMobileMenu);
    });

    elements.themeToggle?.addEventListener(
        'click',
        toggleTheme
    );

    elements.errorClose?.addEventListener(
        'click',
        hideError
    );

    elements.errorModal?.addEventListener('click', event => {
        if (event.target === elements.errorModal) {
            hideError();
        }
    });

    // Avant le clic sur un autre contrôle (bouton, formulaire, carte),
    // afin que la première suggestion soit déjà validée.
    document.addEventListener('pointerdown', event => {
        dismissibleDropdowns.forEach((close, container) => {
            if (!container.contains(event.target)) {
                close();
            }
        });
    });

    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;

        dismissibleDropdowns.forEach(close => close());
        closeMobileMenu();

        if (
            elements.errorModal?.classList.contains('visible')
        ) {
            hideError();
        }
    });
}

/* =========================================================
   7. MENUS DÉROULANTS
   ========================================================= */

function registerDismissible(container, close) {
    if (container) {
        dismissibleDropdowns.set(container, close);
    }
}

function setupDropdown(
    wrapper,
    input,
    onChange = () => {}
) {
    const display =
        wrapper?.querySelector('[role="combobox"]');

    const results =
        wrapper?.querySelector('[role="listbox"]');

    if (!wrapper || !input || !display || !results) {
        return null;
    }

    const options = [
        ...results.querySelectorAll('[role="option"]')
    ];

    const arrow =
        wrapper.querySelector('.dropdown-arrow i');

    options.forEach(option => {
        option.tabIndex = 0;
    });

    function setOpen(open) {
        results.style.display =
            open ? 'block' : 'none';

        display.setAttribute(
            'aria-expanded',
            String(open)
        );

        if (arrow) {
            arrow.classList.toggle(
                'fa-chevron-down',
                !open
            );

            arrow.classList.toggle(
                'fa-chevron-up',
                open
            );
        }
    }

    function sync() {
        options.forEach(option => {
            const selected =
                option.dataset.value === input.value;

            option.setAttribute(
                'aria-selected',
                String(selected)
            );

            if (selected) {
                display.textContent =
                    option.textContent.trim();
            }
        });
    }

    function choose(option) {
        const previousValue = input.value;

        input.value =
            option.dataset.value || '';

        sync();
        setOpen(false);
        display.focus();

        if (input.value !== previousValue) {
            onChange(input.value);
        }
    }

    display.addEventListener('click', () => {
        const open =
            display.getAttribute('aria-expanded') === 'true';

        setOpen(!open);
    });

    display.addEventListener('keydown', event => {
        if (
            !['Enter', ' ', 'ArrowDown', 'ArrowUp']
                .includes(event.key)
        ) {
            return;
        }

        event.preventDefault();
        setOpen(true);

        const selected = options.find(
            option =>
                option.dataset.value === input.value
        );

        (selected || options[0])?.focus();
    });

    options.forEach((option, index) => {
        option.addEventListener('click', () => {
            choose(option);
        });

        option.addEventListener('keydown', event => {
            if (
                event.key === 'Enter' ||
                event.key === ' '
            ) {
                event.preventDefault();
                choose(option);
                return;
            }

            if (
                event.key === 'ArrowDown' ||
                event.key === 'ArrowUp'
            ) {
                event.preventDefault();

                const direction =
                    event.key === 'ArrowDown' ? 1 : -1;

                const next =
                    (index + direction + options.length) %
                    options.length;

                options[next]?.focus();
            }

            if (event.key === 'Escape') {
                setOpen(false);
                display.focus();
            }
        });
    });

    registerDismissible(
        wrapper,
        () => setOpen(false)
    );

    setOpen(false);
    sync();

    return {
        sync,
        close: () => setOpen(false)
    };
}

/* =========================================================
   8. RECHERCHE DE COMMUNE PARTAGÉE
   ========================================================= */

function createSearchOption(label, onSelect) {
    const option =
        document.createElement('div');

    option.textContent = label;
    option.tabIndex = 0;
    option.setAttribute('role', 'option');

    option.addEventListener('click', onSelect);

    option.addEventListener('keydown', event => {
        if (
            event.key === 'Enter' ||
            event.key === ' '
        ) {
            event.preventDefault();
            onSelect();
        }
    });

    return option;
}

/*
 * Navigation partagée pour les suggestions de communes et d'adresses.
 * La sélection reste dans le champ de saisie (aria-activedescendant).
 */
function setupSearchKeyboard(input, results) {
    let activeIndex = -1;

    function options() {
        return [...results.querySelectorAll('[role="option"]')];
    }

    function reset() {
        activeIndex = -1;
        input.removeAttribute('aria-activedescendant');
        options().forEach(option => {
            option.setAttribute('aria-selected', 'false');
            option.classList.remove('autocomplete-active');
            option.style.removeProperty('background-color');
            option.style.removeProperty('color');
        });
    }

    function highlight(index) {
        const items = options();
        if (!items.length) return;

        activeIndex = (index + items.length) % items.length;
        items.forEach((option, i) => {
            const active = i === activeIndex;
            option.setAttribute('aria-selected', String(active));
            option.classList.toggle('autocomplete-active', active);
            // Surlignage visible au clavier, indépendamment du CSS chargé.
            // La couleur primaire reste celle du thème FrenchSun.
            if (active) {
                option.style.backgroundColor = 'var(--primary-color)';
                option.style.color = '#FFFFFF';
            } else {
                option.style.removeProperty('background-color');
                option.style.removeProperty('color');
            }
        });

        const active = items[activeIndex];
        input.setAttribute('aria-activedescendant', active.id);
        active.scrollIntoView({ block: 'nearest' });
    }

    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-controls', results.id);
    input.setAttribute('aria-expanded', 'false');
    results.setAttribute('role', 'listbox');

    input.addEventListener('keydown', event => {
        const items = options();
        const open = results.style.display !== 'none' && items.length > 0;

        if (event.key === 'Escape') {
            if (open) {
                event.preventDefault();
                results.style.display = 'none';
                input.setAttribute('aria-expanded', 'false');
                reset();
            }
            return;
        }

        if (!open) return;

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            highlight(activeIndex + 1);
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            highlight(activeIndex < 0 ? items.length - 1 : activeIndex - 1);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            items[activeIndex >= 0 ? activeIndex : 0].click();
        }
    });

    return { reset };
}

function setupCommuneAutocomplete({
    inputId,
    resultsId,
    containerId = null,
    onSelect = () => {},
    onInput = () => {}
}) {
    const input = byId(inputId);
    const results = byId(resultsId);
    const container = containerId
        ? byId(containerId)
        : input?.parentElement;

    if (!input || !results || !container) return null;

    const keyboard = setupSearchKeyboard(input, results);
    let searchVersion = 0;

    function closeResults() {
        results.style.display = 'none';
        input.setAttribute('aria-expanded', 'false');
        keyboard.reset();
    }

    function cancel() {
        searchVersion++;
        closeResults();
    }

    function selectCommune(commune) {
        searchVersion++;
        input.value = `${commune.nom_com} (${commune.nom_dep})`;
        closeResults();
        onSelect({ ...commune });
    }

    const search = debounce(async (query, version) => {
        if (query.length < 2 || version !== searchVersion) return;

        try {
            const response = await fetchJson(
                apiUrl('/api/communes', { q: query })
            );
            if (version !== searchVersion || !input.isConnected) return;

            const communes = response.data || response;
            results.replaceChildren();
            keyboard.reset();

            if (!Array.isArray(communes)) {
                closeResults();
                return;
            }

            communes.slice(0, 10).forEach((commune, index) => {
                const label = `${commune.nom_com} (${commune.nom_dep})`;
                const option = createSearchOption(
                    label,
                    () => selectCommune(commune)
                );
                option.id = `${results.id}-option-${index}`;
                option.setAttribute('aria-selected', 'false');
                option.tabIndex = -1;
                results.appendChild(option);
            });

            const visible = results.children.length > 0;
            results.style.display = visible ? 'block' : 'none';
            input.setAttribute('aria-expanded', String(visible));
        } catch (error) {
            if (version !== searchVersion) return;
            closeResults();
            console.error('Recherche de communes :', error);
        }
    });

    input.addEventListener('input', () => {
        const version = ++searchVersion;
        results.replaceChildren();
        closeResults();
        onInput(input.value.trim());
        search(input.value.trim(), version);
    });

    // Le gestionnaire global de clic appelle cette fermeture
    // uniquement si le clic a lieu en dehors du champ et des résultats.
    registerDismissible(container, () => {
        if (results.style.display !== 'none') {
            const first = results.querySelector('[role="option"]');
            if (first) {
                first.click();
                return;
            }
        }
        cancel();
    });

    return { cancel, close: closeResults };
}

/* =========================================================
   9. COMPTEURS ET ACCUEIL
   ========================================================= */

function animateCounter(element) {
    const version = pageVersion;
    const target =
        Number(element.dataset.target) || 0;

    const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    ).matches;

    if (reducedMotion) {
        element.textContent =
            Number.isInteger(target)
                ? String(target)
                : target.toFixed(1);

        return;
    }

    const start = performance.now();

    function update(now) {
        if (
            version !== pageVersion ||
            !element.isConnected
        ) {
            return;
        }

        const progress = Math.min(
            (now - start) / 2000,
            1
        );

        const eased =
            1 - Math.pow(1 - progress, 4);

        const value = target * eased;

        element.textContent =
            Number.isInteger(target)
                ? String(Math.round(value))
                : value.toFixed(1);

        if (progress < 1) {
            requestAnimationFrame(update);
        }
    }

    requestAnimationFrame(update);
}

function initCounters() {
    const counters = document.querySelectorAll(
        '.stat-number.counter'
    );

    if (!('IntersectionObserver' in window)) {
        counters.forEach(animateCounter);
        return;
    }

    const observer = new IntersectionObserver(
        entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) {
                    return;
                }

                animateCounter(entry.target);
                observer.unobserve(entry.target);
            });
        },
        {
            threshold: 0.5
        }
    );

    pageObservers.add(observer);

    counters.forEach(counter => {
        observer.observe(counter);
    });
}


async function loadFranceStats() {
    try {
        const response = await fetch(
            apiUrl("/api/france")
        );

        if (!response.ok) {
            throw new Error(`Erreur HTTP ${response.status}`);
        }

        const result = await response.json();

        if (!result.success || !result.data) {
            throw new Error("Données France indisponibles");
        }

        const data = result.data;

        document.querySelectorAll(
            ".stats-grid .counter[data-stat]"
        ).forEach(counter => {

            const key = counter.dataset.stat;
            const value = Number(data[key]);

            if (!Number.isFinite(value)) return;

            counter.dataset.target = String(value);

            counter.textContent = value.toLocaleString("fr-FR", {
                minimumFractionDigits:
                    key === "ghi_power_france" ? 2 : 0,
                maximumFractionDigits:
                    key === "ghi_power_france" ? 2 : 0
            });
        });

    } catch (error) {
        console.error(
            "Erreur chargement statistiques France :",
            error
        );
    }
}


async function initAccueilPage() {
    const version = pageVersion;

    await loadFranceStats();

    if (version === pageVersion) {
        initCounters();
    }
}

/* =========================================================
   10. GRAPHIQUES : OPTIONS PARTAGÉES
   ========================================================= */

function getChartColors() {
    const styles =
        getComputedStyle(document.body);

    return {
        textColor:
            styles
                .getPropertyValue('--chart-text-color')
                .trim() || '#555',

        gridColor:
            styles
                .getPropertyValue('--chart-grid-color')
                .trim() || '#ddd'
    };
}

function buildChartOptions({
    textColor,
    gridColor,
    yMin,
    yMax,
    unitLabel,
    tooltipSuffix = '',
    stepSize,
    xAutoSkip = true
}) {
    return {
        responsive: true,
        maintainAspectRatio: false,

        plugins: {
            legend: {
                display: false
            },

            tooltip: {
                enabled: true,
                displayColors: false, // Masquer le carré de couleur dans les infobulles
                mode: 'nearest',
                intersect: true,
                filter: context => !context.dataset.isTrend,
                callbacks: {
                    title: items => {
                        const label = String(items[0]?.label ?? '');
                        return /^\d{4}$/.test(label) ? `Année ${label}` : label;
                    },
                    label: context => {
                        const value = Number(context.parsed.y);
                        const formatted = Number.isFinite(value)
                            ? value.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
                            : context.formattedValue;
                        return `${context.dataset.label} : ${formatted}${tooltipSuffix}`;
                    }
                }
            }
        },

        interaction: { mode: 'nearest', intersect: true },

        scales: {
            y: {
                beginAtZero: false,

                min: yMin,
                max: yMax,

                grace: '5%',

                ticks: {
                    color: textColor,
                    stepSize
                },

                grid: {
                    color: gridColor
                },

                title: {
                    display: true,
                    text: unitLabel,
                    color: textColor
                }
            },

            x: {
                ticks: {
                    color: textColor,
                    autoSkip: xAutoSkip,
                    maxRotation: 45,
                    minRotation: 45
                },

                grid: {
                    color: gridColor
                }
            }
        }
    };
}

function createChartDataset(definition, values) {
    const line =
        definition.type === 'line';

    return {
        label: definition.label,
        data: values,

        backgroundColor: line
            ? `${definition.color}1a`
            : definition.color,

        borderColor: line
            ? definition.color
            : (definition.border || definition.color),

        borderWidth: line ? 2 : 1,
        fill: line,
        tension: line ? 0.4 : undefined,
        pointRadius: line ? 4 : undefined,
        pointHoverRadius: line ? 7 : undefined,
        pointHitRadius: line ? 12 : undefined,

        pointBackgroundColor: line
            ? definition.color
            : undefined,

        pointBorderColor: line
            ? '#fff'
            : undefined,

        pointBorderWidth: line
            ? 2
            : undefined
    };
}

// Étiquette de tendance : pastille colorée et texte blanc, à droite de la courbe.
const explorerTrendLabelPlugin = {
    id: 'explorerTrendLabel',
    afterDatasetsDraw(chart, args, options) {
        if (!options?.enabled) return;
        const index = chart.data.datasets.findIndex(ds => ds.isTrend);
        if (index < 0) return;
        const meta = chart.getDatasetMeta(index);
        const values = chart.data.datasets[index].data;
        let lastIndex = -1;
        for (let i = values.length - 1; i >= 0; i--) {
            if (values[i] != null && Number.isFinite(Number(values[i]))) {
                lastIndex = i;
                break;
            }
        }
        if (lastIndex < 0 || !meta.data[lastIndex]) return;
        const point = meta.data[lastIndex];
        const label = options.label;
        if (!label) return;
        const unit = options.unit || '';
        const temperatureInline = options.inlineUnit === true;
        const ctx = chart.ctx;
        const horizontalPadding = 9;
        const verticalPadding = 7;
        const lineHeight = 16;
        const lines = 1; // Pastille de tendance toujours sur une seule ligne.

        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 12px sans-serif';
        const fullLabel = temperatureInline ? `${label}${unit}` : `${label}${unit ? ` ${unit}` : ''}`;
        const width = ctx.measureText(fullLabel).width + horizontalPadding * 2;
        const height = lines * lineHeight + verticalPadding * 2;
        const left = Math.max(2, Math.min(point.x + 12, chart.width - width - 4));
        const top = Math.max(2, Math.min(point.y - height / 2, chart.height - height - 2));
        const radius = height / 2;

        ctx.fillStyle = options.color || '#FFB000';
        ctx.beginPath();
        ctx.roundRect(left, top, width, height, radius);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        const centerX = left + width / 2;
        const centerY = top + height / 2;
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(fullLabel, centerX, centerY);
        ctx.restore();
    }
};

// Tendance linéaire calculée à partir de data_tdan (variation annuelle).
// La tendance GHI commence en 2018 et se prolonge jusqu’en 2026.
function buildExplorerTrend(years, values, product, apiData) {
    const slope = dataNumber(apiData?.data_tdan);
    if (slope === null) return null;
    const startYear = product === 'GHI' ? 2018 : 2000;
    const firstIndex = values.findIndex((v, i) => years[i] >= startYear && v !== null);
    if (firstIndex < 0) return null;
    const anchorYear = years[firstIndex];
    const anchorValue = values[firstIndex];
    // Prolonger la tendance jusqu'en 2026, meme sans mesure annuelle en 2026.
    const lastYear = 2026;
    return years.map(year => year < startYear || year > lastYear
        ? null
        : anchorValue + slope * (year - anchorYear));
}

function renderChart(canvasId, definition, chartData) {
    const canvas = byId(canvasId);

    if (
        !canvas ||
        typeof Chart === 'undefined'
    ) {
        return null;
    }

    const dataset = createChartDataset(
        definition,
        chartData.data
    );

    const datasets = [dataset];
    if (chartData.monthly) {
        const selectedIndex = chartData.monthly.selectedIndex;
        dataset.backgroundColor = chartData.data.map((_, index) =>
            index === selectedIndex ? definition.color : `${definition.color}1A`
        );
        // Contour blanc de 2 px uniquement sur la barre du mois sélectionné.
        dataset.borderColor = chartData.data.map((_, index) =>
            index === selectedIndex ? '#FFFFFF' : `${definition.color}1A`
        );
        dataset.borderWidth = chartData.data.map((_, index) =>
            index === selectedIndex ? 2 : 0
        );
        dataset.borderSkipped = false;
        dataset.borderRadius = 3;
        dataset.maxBarThickness = 40;
    }
    if (chartData.trend) {
        datasets.push({
            label: 'Tendance moyenne',
            isTrend: true,
            type: 'line',
            data: chartData.trend,
            borderColor: `${definition.color}80`, // 50 % d'opacité
            backgroundColor: 'transparent',
            borderWidth: 3,
            borderDash: [8, 5],
            pointRadius: 0,
            pointHoverRadius: 0,
            pointHitRadius: 0,
            tension: 0,
            fill: false,
            spanGaps: false
        });
    }

    const options = buildChartOptions({
        ...getChartColors(),

        yMin:
            chartData.yMin ?? definition.yMin,

        yMax:
            chartData.yMax ?? definition.yMax,

        unitLabel:
            definition.unitLabel,

        tooltipSuffix:
            definition.tooltipSuffix,

        stepSize:
            definition.stepSize,

        xAutoSkip:
            chartData.xAutoSkip ?? true
    });

    options.plugins.explorerTrendLabel = {
        enabled: Boolean(chartData.trend && chartData.totalChange !== null),
        label: chartData.totalChange === null || chartData.totalChange === undefined
            ? ''
            : `${chartData.totalChange > 0 ? '+' : ''}${Number(chartData.totalChange).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}`,
        unit: definition.key === 'temperature' ? '°C' : definition.key === 'solarPotential' ? 'kWh/m²' : '',
        inlineUnit: definition.key === 'temperature',
        color: definition.color
    };
    if (chartData.trend) {
        // Adapter la marge droite à la largeur de la pastille sur une ligne.
        // La dernière année occupe ainsi toute la largeur disponible, sans espace superflu.
        const measureContext = canvas.getContext('2d');
        let labelWidth = 48;
        if (measureContext) {
            measureContext.save();
            measureContext.font = 'bold 12px sans-serif';
            const trendLabel = options.plugins.explorerTrendLabel;
            if (trendLabel.inlineUnit) {
                // Largeur réelle de « +3.5°C » sur une seule ligne.
                labelWidth = measureContext.measureText(
                    `${trendLabel.label}${trendLabel.unit}`.trim()
                ).width;
            } else {
                labelWidth = measureContext.measureText(
                    `${trendLabel.label}${trendLabel.unit ? ` ${trendLabel.unit}` : ''}`
                ).width;
            }
            measureContext.restore();
        }
        // 12 px après la tendance, 18 px de rembourrage dans la pastille et 4 px de marge.
        options.layout = { padding: { right: Math.ceil(labelWidth) + 34, top: 12 } };
    }
    if (chartData.monthly) {
        const monthly = chartData.monthly;
        // Laisser de l'espace pour le texte au-dessus de la plus haute barre.
        options.scales.y.grace = '18%';
        options.scales.y.beginAtZero = definition.key === 'solarPotential';
        options.scales.x.ticks.maxRotation = 0;
        options.scales.x.ticks.minRotation = 0;
        // Afficher le nom complet du mois uniquement dans l’infobulle.
        options.plugins.tooltip.callbacks.title = items =>
            MONTH_NAMES[items[0]?.dataIndex] || String(items[0]?.label ?? '');
        options.plugins.tooltip.callbacks.afterLabel = context => {
            const deviation = dataNumber(monthly.deviations?.[context.dataIndex]);
            return deviation === null ? '' :
                `Écart-type : ±${deviation.toLocaleString('fr-FR')}${definition.tooltipSuffix}`;
        };
    }

    if (chartData.fullMonthTooltip) {
        // Calculateur : mois en entier dans les infobulles uniquement.
        // Les abréviations de l’axe X restent inchangées.
        options.plugins.tooltip.callbacks.title = items =>
            MONTH_NAMES[items[0]?.dataIndex] || String(items[0]?.label ?? '');
    }

    const existingChart =
        Chart.getChart(canvas);

    if (
        existingChart &&
        existingChart.config.type === definition.type
    ) {
        existingChart.data.labels =
            chartData.labels;

        existingChart.data.datasets = datasets;

        existingChart.options = options;
        existingChart.update();

        return existingChart;
    }

    existingChart?.destroy();

    return new Chart(
        canvas.getContext('2d'),
        {
            type: definition.type,

            data: {
                labels: chartData.labels,
                datasets
            },

            plugins: [explorerTrendLabelPlugin],
            options
        }
    );
}

/* =========================================================
   11. EXPLORER : INITIALISATION
   ========================================================= */

function initExplorerPage() {
    setupMapLegendEvents();
    updateLegend();

    setupDropdown(
        byId('product-dropdown'),
        byId('product'),
        refreshExplorerLayers
    );

    setupExplorerCommuneSearch();
    syncExplorerCommuneAvailability();

    initPeriodPicker();
    updateExplorerChart();
    initMap();
}

function initPeriodPicker() {
    const slider = byId('years-slider');

    if (!slider) return;

    // Sélectionner automatiquement le mois en cours
    slider.value = new Date().getMonth() + 1;

    function sync() {
        const month = Number(slider.value);

        const fill = document.querySelector('.month-fill');

        if (fill) {
            fill.style.width =
                `${((month - 1) / 11) * 100}%`;
        }

        document.querySelectorAll('.month-step')
            .forEach((step, index) => {
                step.classList.toggle(
                    'active',
                    index === month - 1
                );
            });

        slider.setAttribute(
            'aria-valuetext',
            MONTH_NAMES[month - 1] || ''
        );

        refreshExplorerLayers();
    }

    slider.addEventListener('input', sync);
    sync();
}

function getExplorerSelection() {
    const product =
        byId('product')?.value;

    const month =
        Number(byId('years-slider')?.value);

    if (
        !EXPLORER_PRODUCTS[product] ||
        !Number.isInteger(month) ||
        month < 1 ||
        month > 12
    ) {
        return null;
    }

    return {
        product,
        month,
        period:
            String(month).padStart(2, '0')
    };
}

function getExplorerLayerName(product, period) {
    const definition =
        EXPLORER_PRODUCTS[product];

    if (!definition) {
        throw new Error(
            'Produit cartographique inconnu.'
        );
    }

    return `FrenchSun:${definition.rasterPrefix}_WGS84_${period}`;
}

/* =========================================================
   12. EXPLORER : RECHERCHE DE COMMUNE
   ========================================================= */

// La recherche de commune n'est accessible qu'après le choix d'une donnée.
// Les graphiques restent visibles, même lorsque la recherche est verrouillée.
function syncExplorerCommuneAvailability() {
    const enabled = Boolean(EXPLORER_PRODUCTS[byId('product')?.value]);
    const input = byId('explorer-commune-input');
    const clearButton = byId('explorer-commune-clear');
    const results = byId('explorer-commune-results');
    const container = byId('explorer-commune-search');

    if (!input) return;
    input.placeholder = enabled
        ? 'Rechercher une commune ...'
        : "Sélectionnez d'abord une donnée ...";
    input.disabled = !enabled;
    input.setAttribute('aria-disabled', String(!enabled));
    if (container) {
        container.classList.toggle('is-disabled', !enabled);
        container.setAttribute('aria-disabled', String(!enabled));
    }
    if (clearButton) clearButton.disabled = !enabled;

    if (!enabled) {
        explorerCommuneSearch?.cancel();
        input.value = '';
        selectedExplorerCommune = null;
        if (clearButton) clearButton.hidden = true;
        if (results) {
            results.replaceChildren();
            results.style.display = 'none';
        }
        input.setAttribute('aria-expanded', 'false');
    }
}

function setupExplorerCommuneSearch() {
    const input =
        byId('explorer-commune-input');

    const clearButton =
        byId('explorer-commune-clear');

    const results =
        byId('explorer-commune-results');

    if (!input) return;

    function updateClearButton() {
        if (clearButton) {
            clearButton.hidden =
                input.value.length === 0;
        }
    }

    explorerCommuneSearch = setupCommuneAutocomplete({
        inputId: 'explorer-commune-input',
        resultsId: 'explorer-commune-results',
        containerId: 'explorer-commune-search',

        onInput() {
            selectedExplorerCommune = null;

            updateClearButton();
            updateExplorerChart();
        },

        onSelect(commune) {
            selectedExplorerCommune = commune;

            updateClearButton();
            updateExplorerChart();
        }
    });

    clearButton?.addEventListener('click', () => {
        explorerCommuneSearch?.cancel();

        input.value = '';

        input.setAttribute(
            'aria-expanded',
            'false'
        );

        selectedExplorerCommune = null;

        if (results) {
            results.replaceChildren();
            results.style.display = 'none';
        }

        updateClearButton();
        updateExplorerChart();

        input.focus();
    });

    updateClearButton();
}

/* =========================================================
   13. EXPLORER : GRAPHIQUES
   ========================================================= */

function getExplorerChartProduct() {
    // Affichage initial des deux graphiques sans sélectionner de donnée cartographique.
    // Le menu déroulant reste vide et la carte n'active aucune couche par défaut.
    return EXPLORER_CHART_PRODUCTS[byId('product')?.value]
        ? byId('product').value
        : 'GHI';
}

function updateExplorerChartTitle() {
    const product =
        getExplorerChartProduct();

    const settings =
        EXPLORER_CHART_PRODUCTS[product];

    const month = Number(
        byId('years-slider')?.value || 1
    );

    if (
        !settings ||
        !Number.isInteger(month) ||
        month < 1 ||
        month > 12
    ) {
        setText(
            'explorer-chart-title',
            'Évolution dans la commune'
        );

        return;
    }

    setText(
        'explorer-chart-title',
        `${settings.title} | ${MONTH_NAMES[month - 1]}`
    );
}

async function renderExplorerChart() {
    // Chaque actualisation invalide les réponses des requêtes précédentes.
    const requestVersion = ++explorerAnnualRequestVersion;
    const currentPageVersion = pageVersion;
    const canvas = byId('explorerChart');
    if (!canvas) return;

    const block = canvas.closest('.explorer-chart');
    const wrapper = canvas.closest('.chart-wrapper');
    const selection = getExplorerSelection();
    const product = getExplorerChartProduct();
    const month = selection?.month || Number(byId('years-slider')?.value) || 1;
    const settings = EXPLORER_CHART_PRODUCTS[product];
    const visible = Boolean(settings);

    block?.classList.remove('hidden');
    wrapper?.classList.remove('hidden');

    if (!visible) {
        if (typeof Chart !== 'undefined') {
            Chart.getChart(canvas)?.destroy();
        }
        return;
    }

    const definition = CHART_DEFINITIONS.find(
        chart => chart.key === settings.key
    );
    if (!definition) return;

    const years = EXPLORER_CHART_YEARS[product];
    const emptyValues = () => Array(years.length).fill(null);
    const draw = (values, apiData = null) => {
        if (
            requestVersion !== explorerAnnualRequestVersion ||
            currentPageVersion !== pageVersion ||
            !canvas.isConnected
        ) return;

        renderChart('explorerChart', definition, {
            labels: years,
            data: values,
            trend: apiData && ['GHI', 'temp'].includes(product)
                ? buildExplorerTrend(years, values, product, apiData)
                : null,
            totalChange: dataNumber(apiData?.data_tdto),
            yMin: undefined,
            yMax: undefined,
            xAutoSkip: product !== 'GHI'
        });
    };

    // L'API commune_graphique ne gère pas encore l'ensoleillement.
    // Aucune commune sélectionnée : pas de données inventées.
    const commune = selectedExplorerCommune;
    if (
        !commune ||
        !['GHI', 'temp'].includes(product) ||
        commune.code_dep == null ||
        commune.code_com == null
    ) {
        draw(emptyValues());
        return;
    }

    // Les codes de commune sont utilisés tels que fournis par /api/communes.
    // Ne pas ajouter de zéro devant code_com (ex. Challans : 47).
    const params = {
        type: product === 'GHI' ? 'ghi' : 'temp',
        mois: month,
        code_dep: commune.code_dep,
        code_com: commune.code_com
    };
    const cacheKey = JSON.stringify(params);
    const cached = explorerAnnualCache.get(cacheKey);
    if (cached) {
        draw(years.map(year => dataNumber(cached[`data_${year}`])), cached);
        return;
    }

    // Effacer les données de la sélection précédente pendant le chargement.
    draw(emptyValues());

    try {
        const response = await fetchJson(
            apiUrl('/api/commune_graphique', params)
        );

        if (
            requestVersion !== explorerAnnualRequestVersion ||
            currentPageVersion !== pageVersion ||
            !canvas.isConnected
        ) return;

        if (!response.success || !response.data) {
            throw new Error('Réponse climatique invalide.');
        }

        explorerAnnualCache.set(cacheKey, response.data);
        draw(years.map(year => dataNumber(response.data[`data_${year}`])), response.data);
    } catch (error) {
        if (error.name === 'AbortError') return;
        if (
            requestVersion !== explorerAnnualRequestVersion ||
            currentPageVersion !== pageVersion
        ) return;
        console.error('Erreur du graphique annuel Explorer :', error);
        draw(emptyValues());
    }
}

async function renderExplorerMonthlyChart() {
    const requestVersion = ++explorerMonthlyRequestVersion;
    const currentPageVersion = pageVersion;
    const canvas = byId('explorerMonthlyChart');
    if (!canvas || typeof Chart === 'undefined') return;

    const selection = getExplorerSelection();
    const product = getExplorerChartProduct();
    const month = selection?.month || Number(byId('years-slider')?.value) || 1;
    const settings = EXPLORER_CHART_PRODUCTS[product];
    if (!settings) {
        Chart.getChart(canvas)?.destroy();
        return;
    }
    setText('explorer-monthly-chart-title', settings.monthlyTitle);
    const definition = CHART_DEFINITIONS.find(chart => chart.key === settings.key);
    if (!definition) return;

    // Le graphique mensuel est un histogramme ; l'annuel garde son type original.
    const monthlyDefinition = { ...definition, type: 'bar' };
    const selectedIndex = month - 1;
    const empty = Array(12).fill(null);
    const stillCurrent = () =>
        requestVersion === explorerMonthlyRequestVersion &&
        currentPageVersion === pageVersion && canvas.isConnected;

    const draw = (means, deviations) => {
        if (!stillCurrent()) return;
        renderChart('explorerMonthlyChart', monthlyDefinition, {
            labels: MONTHS, // Abréviations conservées sur l’axe X.
            data: means,
            xAutoSkip: false,
            monthly: { selectedIndex, deviations }
        });
    };

    const commune = selectedExplorerCommune;
    if (!commune || commune.code_dep == null || commune.code_com == null) {
        draw(empty, empty);
        return;
    }

    // La fonction PostgreSQL mensuelle gère GHI et température.
    // L'ensoleillement conserve les données ens_XX de /api/communes.
    if (!['GHI', 'temp'].includes(product)) {
        draw(MONTHS.map((_, i) => dataNumber(
            commune[`${definition.field}_${String(i + 1).padStart(2, '0')}`]
        )), empty);
        return;
    }

    const params = {
        type: product === 'GHI' ? 'ghi' : 'temp',
        code_dep: commune.code_dep,
        code_com: commune.code_com
    };
    const cacheKey = JSON.stringify(params);
    const parseMonthly = data => ({
        means: MONTHS.map((_, i) => dataNumber(
            data[`data_${String(i + 1).padStart(2, '0')}_mean`]
        )),
        deviations: MONTHS.map((_, i) => dataNumber(
            data[`data_${String(i + 1).padStart(2, '0')}_ecty`]
        ))
    });
    const cached = explorerMonthlyCache.get(cacheKey);
    if (cached) {
        const values = parseMonthly(cached);
        draw(values.means, values.deviations);
        return;
    }

    draw(empty, empty);
    try {
        // Route HTTP du serveur Express : elle appelle public.commune_graphique_mensuel.
        const response = await fetchJson(
            apiUrl('/api/commune_graphique_mois', params)
        );
        if (!stillCurrent()) return;
        if (!response.success || !response.data) {
            throw new Error('Réponse mensuelle invalide.');
        }
        explorerMonthlyCache.set(cacheKey, response.data);
        const values = parseMonthly(response.data);
        draw(values.means, values.deviations);
    } catch (error) {
        if (error.name === 'AbortError' || !stillCurrent()) return;
        console.error('Erreur du graphique mensuel Explorer :', error);
        draw(empty, empty);
    }
}

function updateExplorerChart() {
    updateExplorerChartTitle();
    renderExplorerChart();
    renderExplorerMonthlyChart();
}

/* =========================================================
   14. EXPLORER : CARTE
   ========================================================= */

function initMap() {
    const container =
        byId('explorer-map');

    if (!container) return;

    if (typeof mapboxgl === 'undefined') {
        showError(
            'La bibliothèque Mapbox n’a pas pu être chargée.'
        );

        elements.mapSkeleton?.classList.add('hidden');
        return;
    }

    mapboxgl.accessToken =
        FRENCHSUN_CONFIG.MAPBOX_TOKEN;

    map = new mapboxgl.Map({
        container,

        style:
            'mapbox://styles/wlafarge/cmwwb2k3s00qu01s64clsa15v',

        center: [2.3522, 46.6034],
        zoom: 5,
        minZoom: 5,
        maxZoom: 8,
        alpha: true
    });

    map.addControl(
        new mapboxgl.NavigationControl(),
        'top-right'
    );

    const instance = map;

    map.on('style.load', () => {
        if (map !== instance) return;

        explorerStyleReady = true;
        appliedExplorerSelection = '';

        refreshExplorerLayers();
    });

    map.on('load', () => {
        if (map !== instance) return;

        elements.mapSkeleton?.classList.add('hidden');
        map.resize();
    });

    map.on('idle', () => {
        if (map !== instance) return;

        elements.mapLoading?.classList.add('hidden');
    });

    map.on('error', event => {
        if (map === instance) {
            handleMapError(event);
        }
    });

    const parent =
        byId('heatmap-container');

    if (
        parent &&
        'ResizeObserver' in window
    ) {
        explorerResizeObserver =
            new ResizeObserver(() => {
                map?.resize();
            });

        explorerResizeObserver.observe(parent);
    }
}

function handleMapError(event) {
    console.error(
        'Erreur cartographique :',
        event.error || event
    );

    elements.mapLoading?.classList.add('hidden');

    if (event.sourceId) return;

    elements.mapSkeleton?.classList.add('hidden');

    showError(
        'Impossible de charger la carte. Vérifiez le service Mapbox, le style et le jeton.'
    );
}

/* =========================================================
   15. EXPLORER : COUCHES WMS
   ========================================================= */

function buildWmsTileUrl(layerName) {
    const url = new URL(
        FRENCHSUN_CONFIG.GEOSERVER_URL,
        window.location.href
    );

    const parameters = {
        SERVICE: 'WMS',
        VERSION: '1.1.0',
        REQUEST: 'GetMap',
        LAYERS: layerName,
        STYLES: '',
        BBOX: '{bbox-epsg-3857}',
        WIDTH: '256',
        HEIGHT: '256',
        SRS: 'EPSG:3857',
        FORMAT: 'image/png',
        TRANSPARENT: 'true'
    };

    Object.entries(parameters).forEach(([key, value]) => {
        url.searchParams.set(key, value);
    });

    return url.href.replace(
        /%7Bbbox-epsg-3857%7D/gi,
        '{bbox-epsg-3857}'
    );
}

function removeRasterLayer(layerId, sourceId) {
    if (!map) return;

    if (map.getLayer(layerId)) {
        map.removeLayer(layerId);
    }

    if (map.getSource(sourceId)) {
        map.removeSource(sourceId);
    }
}

function addRasterLayer(
    layerName,
    sourceId,
    layerId
) {
    removeRasterLayer(layerId, sourceId);

    map.addSource(sourceId, {
        type: 'raster',
        tiles: [buildWmsTileUrl(layerName)],
        tileSize: 256
    });

    // Placer GeoServer sous toutes les couches du style Mapbox.
    // Les éléments opaques de Mapbox peuvent masquer les données WMS.
    const firstMapboxLayerId = map.getStyle()?.layers?.[0]?.id;

    map.addLayer({
        id: layerId,
        type: 'raster',
        source: sourceId,

        paint: {
            'raster-opacity': 1,
            'raster-fade-duration': 0
        }
    }, firstMapboxLayerId);
}

function loadGhiLayer(layerName) {
    if (!map || !explorerStyleReady) return;

    addRasterLayer(
        layerName,
        EXPLORER_MAIN_SOURCE,
        EXPLORER_MAIN_LAYER
    );
}

function refreshExplorerLayers() {
    syncExplorerCommuneAvailability();
    updateExplorerChart();

    const selection =
        getExplorerSelection();

    if (!selection) {
        if (currentLegendProduct !== null) {
            currentLegendProduct = null;
            updateLegend();
        }

        return;
    }

    const {
        product,
        period,
        month
    } = selection;

    /*
       Palette et valeurs actualisées uniquement
       lors d’un changement de donnée.
    */
    if (product !== currentLegendProduct) {
        currentLegendProduct = product;

        updateLegend(product);
        loadGeoServerLegendColors(period, product);
    }

    setText(
        'period-legend-title',
        `${LEGEND_DEFINITIONS[product].title} | ${MONTH_NAMES[month - 1]}`
    );

    if (!map || !explorerStyleReady) return;

    const selectionKey =
        `${product}:${period}`;

    if (selectionKey === appliedExplorerSelection) {
        return;
    }

    elements.mapLoading?.classList.remove('hidden');

    try {
        loadGhiLayer(
            getExplorerLayerName(product, period)
        );

        appliedExplorerSelection =
            selectionKey;
    } catch (error) {
        appliedExplorerSelection = '';

        elements.mapLoading?.classList.add('hidden');

        console.error(
            'Erreur de chargement des couches :',
            error
        );

        showError(
            'Impossible d’ajouter les couches cartographiques. Vérifiez GeoServer et les noms des couches.'
        );
    }
}

/* =========================================================
   16. LÉGENDE : STRUCTURE ET VALEURS
   ========================================================= */

function ensureEnsolLegendBar() {
    const scale =
        byId('period-legend-scale');

    if (
        !scale ||
        byId('ensol-legend-bar')
    ) {
        return;
    }

    const bar =
        document.createElement('div');

    bar.id = 'ensol-legend-bar';
    bar.className = 'legend-bar';
    bar.setAttribute('aria-hidden', 'true');

    scale.appendChild(bar);
}

function setupMapLegendEvents() {
    ensureEnsolLegendBar();

    const legend =
        byId('period-legend');

    if (!legend) return;

    [
        'click',
        'dblclick',
        'pointerdown',
        'touchstart',
        'wheel'
    ].forEach(type => {
        legend.addEventListener(type, event => {
            event.stopPropagation();
        });
    });
}

function hideLegendBars() {
    [
        'null-legend-bar',
        'ghi-legend-bar',
        'temp-legend-bar',
        'ensol-legend-bar'
    ].forEach(id => {
        const bar = byId(id);

        if (bar) {
            bar.style.display = 'none';
        }
    });
}

function renderLegendValues(
    values,
    min = null,
    max = null
) {
    const container =
        byId('period-legend-labels');

    if (!container) return;

    container.replaceChildren();

    const positioned =
        Number.isFinite(min) &&
        Number.isFinite(max) &&
        max > min;

    container.style.display =
        positioned ? 'block' : 'grid';

    container.style.position =
        positioned ? 'relative' : '';

    container.style.height =
        positioned ? '16px' : '';

    values.forEach(value => {
        if (
            positioned &&
            (value < min || value > max)
        ) {
            return;
        }

        const span =
            document.createElement('span');

        span.textContent = String(value);

        if (positioned) {
            const position =
                (value - min) / (max - min) * 100;

            span.style.position = 'absolute';
            span.style.left = `${position}%`;
            span.style.bottom = '0';

            span.style.transform =
                position === 0
                    ? 'none'
                    : position === 100
                        ? 'translateX(-100%)'
                        : 'translateX(-50%)';
        }

        container.appendChild(span);
    });
}

function renderClassLegendValues(
    values,
    classCount
) {
    const container =
        byId('period-legend-labels');

    if (!container) return false;

    container.replaceChildren();

    container.style.display = 'block';
    container.style.position = 'relative';
    container.style.height = '16px';

    if (values.length !== classCount - 1) {
        return false;
    }

    values.forEach((value, index) => {
        const span =
            document.createElement('span');

        span.textContent = String(value);
        span.style.position = 'absolute';

        span.style.left =
            `${(index + 1) / classCount * 100}%`;

        span.style.bottom = '0';
        span.style.transform = 'translateX(-50%)';

        container.appendChild(span);
    });

    return true;
}

function updateLegend(product = null) {
    const legend =
        byId('period-legend');

    if (legend) {
        legend.classList.toggle(
            'hidden',
            !EXPLORER_PRODUCTS[product]
        );
    }

    ensureEnsolLegendBar();
    hideLegendBars();

    legendRequestVersion++;

    const definition =
        LEGEND_DEFINITIONS[product];

    const scale =
        byId('period-legend-scale');

    if (!definition) {
        setText(
            'period-legend-title',
            'Légende'
        );

        setText(
            'legend-status',
            'Sélectionnez une donnée à afficher.'
        );

        renderLegendValues([]);

        if (scale) {
            scale.style.display = 'none';
        }

        return;
    }

    setText(
        'period-legend-title',
        definition.title
    );

    setText('legend-status', '');

    if (scale) {
        scale.style.display = '';
    }

    renderLegendValues(
        definition.values
    );

    const bar =
        byId(definition.barId);

    if (bar) {
        bar.style.display = 'block';
        bar.style.backgroundImage = 'none';
    }
}

/* =========================================================
   17. LÉGENDE : COULEURS GEOSERVER
   ========================================================= */

function getLegendServiceUrl() {
    if (
        FRENCHSUN_CONFIG.GEOSERVER_LEGEND_URL
    ) {
        return FRENCHSUN_CONFIG.GEOSERVER_LEGEND_URL;
    }

    return FRENCHSUN_CONFIG.GEOSERVER_URL.replace(
        /\/gwc\/service\/wms(?=\?|$)/i,
        '/wms'
    );
}

function parseSldLegend(xmlText) {
    const xml =
        new DOMParser().parseFromString(
            xmlText,
            'application/xml'
        );

    function nodes(parent, name) {
        return [
            ...parent.getElementsByTagNameNS('*', name)
        ];
    }

    if (nodes(xml, 'parsererror').length) {
        throw new Error(
            'Le style reçu n’est pas un XML valide.'
        );
    }

    const exception =
        nodes(xml, 'ServiceException')[0] ||
        nodes(xml, 'ExceptionText')[0];

    if (exception) {
        throw new Error(
            exception.textContent.trim()
        );
    }

    const styles =
        nodes(xml, 'UserStyle');

    const defaultStyle = styles.find(style => {
        const flag =
            nodes(style, 'IsDefault')[0]
                ?.textContent.trim();

        return flag === '1' || flag === 'true';
    }) || styles[0];

    if (!defaultStyle) {
        throw new Error(
            'Aucun style trouvé dans la réponse.'
        );
    }

    const colorMaps =
        nodes(defaultStyle, 'ColorMap');

    if (colorMaps.length !== 1) {
        throw new Error(
            'Le style doit contenir une seule palette raster.'
        );
    }

    const colorMap =
        colorMaps[0];

    const type = (
        colorMap.getAttribute('type') || 'ramp'
    ).toLowerCase();

    const entries = nodes(
        colorMap,
        'ColorMapEntry'
    )
        .map(entry => ({
            color:
                entry.getAttribute('color'),

            quantity:
                Number(entry.getAttribute('quantity')),

            opacity:
                Number(
                    entry.getAttribute('opacity') || '1'
                )
        }))
        .filter(entry =>
            /^#[0-9a-f]{6}$/i.test(entry.color || '') &&
            Number.isFinite(entry.quantity) &&
            Number.isFinite(entry.opacity) &&
            entry.opacity > 0
        )
        .sort(
            (a, b) => a.quantity - b.quantity
        );

    if (entries.length < 2) {
        throw new Error(
            'La palette du style est incomplète.'
        );
    }

    function cssColor(entry) {
        const opacity = Math.max(
            0,
            Math.min(1, entry.opacity)
        );

        const alpha =
            Math.round(opacity * 255)
                .toString(16)
                .padStart(2, '0');

        return `${entry.color}${alpha}`;
    }

    if (
        type === 'values' ||
        type === 'intervals'
    ) {
        const classCount =
            entries.length;

        const stops = entries.flatMap((entry, index) => {
            const start =
                index / classCount * 100;

            const end =
                (index + 1) / classCount * 100;

            const color =
                cssColor(entry);

            return [
                `${color} ${start}%`,
                `${color} ${end}%`
            ];
        });

        return {
            type: 'discrete',
            classCount,

            gradient:
                `linear-gradient(to right, ${stops.join(', ')})`
        };
    }

    if (type === 'ramp') {
        const min =
            entries[0].quantity;

        const max =
            entries[entries.length - 1].quantity;

        if (max <= min) {
            throw new Error(
                'Plage de couleurs invalide.'
            );
        }

        const stops = entries.map(entry => {
            const position =
                (entry.quantity - min) /
                (max - min) *
                100;

            return `${cssColor(entry)} ${position}%`;
        });

        return {
            type: 'ramp',
            min,
            max,

            gradient:
                `linear-gradient(to right, ${stops.join(', ')})`
        };
    }

    throw new Error(
        `Le type de palette "${type}" n’est pas pris en charge.`
    );
}

async function fetchGeoServerLegend(layerName) {
    const url = new URL(
        getLegendServiceUrl(),
        window.location.href
    );

    url.searchParams.set('SERVICE', 'WMS');
    url.searchParams.set('VERSION', '1.1.1');
    url.searchParams.set('REQUEST', 'GetStyles');
    url.searchParams.set('LAYERS', layerName);

    const cacheKey =
        url.href;

    if (legendCache.has(cacheKey)) {
        return legendCache.get(cacheKey);
    }

    const response = await fetch(
        url.href,
        {
            signal:
                pageAbortController?.signal
        }
    );

    if (!response.ok) {
        throw new Error(
            `GeoServer : HTTP ${response.status}`
        );
    }

    const palette =
        parseSldLegend(
            await response.text()
        );

    legendCache.set(
        cacheKey,
        palette
    );

    return palette;
}

async function loadGeoServerLegendColors(
    period,
    product
) {
    const requestVersion =
        ++legendRequestVersion;

    const definition =
        LEGEND_DEFINITIONS[product];

    const bar =
        byId(definition?.barId);

    if (!definition || !bar) return;

    setText('legend-status', '');

    try {
        const palette =
            await fetchGeoServerLegend(
                getExplorerLayerName(
                    product,
                    period
                )
            );

        if (
            requestVersion !== legendRequestVersion ||
            product !== currentLegendProduct
        ) {
            return;
        }

        bar.style.backgroundImage =
            palette.gradient;

        if (!definition.values.length) {
            renderLegendValues([]);

            setText(
                'legend-status',
                'Les valeurs de cette légende restent à définir dans le JavaScript.'
            );

            return;
        }

        if (palette.type === 'discrete') {
            const valid =
                renderClassLegendValues(
                    definition.values,
                    palette.classCount
                );

            setText(
                'legend-status',
                valid
                    ? ''
                    : 'Le nombre de valeurs du JS ne correspond pas aux séparations entre les classes.'
            );

            return;
        }

        renderLegendValues(
            definition.values,
            palette.min,
            palette.max
        );

        const outsideRange =
            definition.values.some(
                value =>
                    value < palette.min ||
                    value > palette.max
            );

        setText(
            'legend-status',
            outsideRange
                ? 'Certaines valeurs du JS sont hors de la plage du style.'
                : ''
        );
    } catch (error) {
        if (
            requestVersion !== legendRequestVersion ||
            product !== currentLegendProduct
        ) {
            return;
        }

        bar.style.backgroundImage = 'none';

        setText(
            'legend-status',
            'Impossible de lire les couleurs du style GeoServer.'
        );

        console.error(
            'Erreur légende SLD :',
            error
        );
    }
}

/* =========================================================
   18. CALCULATEUR : MENUS
   ========================================================= */

const CALCULATOR_DROPDOWNS = [
    {
        id: 'installationType',
        defaultValue: 'toit',
        options: [
            ['toit', 'Toiture'],
            ['sol', 'Au sol'],
            ['balcon', 'Balcon']
        ]
    },
    {
        id: 'roofOrientation',
        defaultValue: 'sud',
        options: [
            ['sud', 'Sud'],
            ['sud-est', 'Sud-Est'],
            ['sud-ouest', 'Sud-Ouest'],
            ['est', 'Est'],
            ['ouest', 'Ouest'],
            ['nord', 'Nord'],
            ['nord-est', 'Nord-Est'],
            ['nord-ouest', 'Nord-Ouest']
        ]
    },
    {
        id: 'panelEfficiency',
        defaultValue: '18',
        options: [
            ['18', '18%'],
            ['20', '20%']
        ]
    },
    {
        id: 'roofInclination',
        defaultValue: '30',
        options: [
            ['0', '0° (plat)'],
            ['5', '5°'],
            ['10', '10°'],
            ['15', '15°'],
            ['20', '20°'],
            ['25', '25°'],
            ['30', '30° (optimal)'],
            ['35', '35°'],
            ['40', '40°'],
            ['45', '45°'],
            ['50', '50°'],
            ['60', '60°'],
            ['70', '70°'],
            ['80', '80°'],
            ['90', '90° (vertical)']
        ]
    },
    {
        id: 'shading',
        defaultValue: '0',
        options: [
            ['0', 'Aucune'],
            ['10', 'Faible (10%)']
        ]
    }
];

function updateCalculatorFactorDisplays() {
    const orientation =
        byId('roofOrientationValue')?.value;

    const inclination =
        byId('roofInclinationValue')?.value;

    const orientationFactor =
        ORIENTATION_FACTORS[orientation];

    const inclinationFactor =
        INCLINATION_FACTORS[inclination];

    if (orientationFactor !== undefined) {
        setText(
            'orientationFactorDisplay',
            orientationFactor.toFixed(2)
        );
    }

    if (inclinationFactor !== undefined) {
        setText(
            'inclinationFactorDisplay',
            inclinationFactor.toFixed(2)
        );
    }
}

function initCalculatorDropdowns() {
    CALCULATOR_DROPDOWNS.forEach(definition => {
        const wrapper =
            byId(definition.id);

        const input =
            byId(`${definition.id}Value`);

        const results =
            wrapper?.querySelector('[role="listbox"]');

        if (!wrapper || !input || !results) {
            return;
        }

        results.replaceChildren();

        definition.options.forEach(([value, label]) => {
            const option =
                document.createElement('div');

            option.dataset.value = value;
            option.textContent = label;
            option.setAttribute('role', 'option');

            results.appendChild(option);
        });

        if (
            !definition.options.some(
                ([value]) => value === input.value
            )
        ) {
            input.value =
                definition.defaultValue;
        }

        const controller =
            setupDropdown(
                wrapper,
                input,
                updateCalculatorFactorDisplays
            );

        calculatorDropdownControllers.set(
            definition.id,
            controller
        );
    });

    updateCalculatorFactorDisplays();
}

function resetCalculatorDropdowns() {
    CALCULATOR_DROPDOWNS.forEach(definition => {
        const input =
            byId(`${definition.id}Value`);

        if (!input) return;

        input.value =
            definition.defaultValue;

        const controller =
            calculatorDropdownControllers.get(
                definition.id
            );

        controller?.sync();
        controller?.close();
    });

    updateCalculatorFactorDisplays();
}

/* Sauvegarde du formulaire photovoltaïque, indépendante du simulateur énergétique. */
const CALCULATOR_STORAGE_KEY = 'frenchsun-calculator-v1';
let calculatorRestoring = false;

function saveCalculatorState() {
    if (calculatorRestoring || getCurrentPage() !== 'calculator') return;
    const form = elements.solarCalculatorForm;
    if (!form) return;
    const fields = {};
    form.querySelectorAll('input, select, textarea').forEach(el => {
        if (!el.id || el.type === 'button' || el.type === 'submit') return;
        fields[el.id] = (el.type === 'checkbox' || el.type === 'radio')
            ? el.checked : el.value;
    });
    // Les sélections d'autocomplétion doivent conserver leurs métadonnées API.
    const state = {
        version: 1,
        fields,
        commune: selectedCommune ? { ...selectedCommune } : null
    };
    try { localStorage.setItem(CALCULATOR_STORAGE_KEY, JSON.stringify(state)); }
    catch (error) { console.warn('Sauvegarde du calculateur indisponible', error); }
}

function clearCalculatorSavedState() {
    try { localStorage.removeItem(CALCULATOR_STORAGE_KEY); } catch (error) {}
}

function restoreCalculatorState() {
    let state;
    try { state = JSON.parse(localStorage.getItem(CALCULATOR_STORAGE_KEY) || 'null'); }
    catch (error) { return; }
    if (!state || state.version !== 1 || !state.fields || typeof state.fields !== 'object') return;
    calculatorRestoring = true;
    try {
        Object.entries(state.fields).forEach(([id, value]) => {
            const el = byId(id);
            if (!el || !elements.solarCalculatorForm?.contains(el)) return;
            if (el.type === 'checkbox' || el.type === 'radio') el.checked = Boolean(value);
            else if (typeof value === 'string' || typeof value === 'number') el.value = String(value);
        });
        selectedCommune = state.commune && typeof state.commune === 'object'
            ? { ...state.commune } : null;
        const communeInput = byId('searchInput');
        if (communeInput && selectedCommune?.nom_com && selectedCommune?.nom_dep)
            communeInput.value = `${selectedCommune.nom_com} (${selectedCommune.nom_dep})`;
        const addressInput = byId('address');
        if (addressInput) {
            addressInput.disabled = !selectedCommune;
            addressInput.placeholder = selectedCommune
                ? 'Recherchez une adresse...' : 'Sélectionnez d’abord une commune...';
            addressInput.value = selectedCommune?.selectedAddress || '';
        }
        CALCULATOR_DROPDOWNS.forEach(def => {
            calculatorDropdownControllers.get(def.id)?.sync();
        });
        updateCalculatorFactorDisplays();
        updateSelectedLocationDisplay();
        updateCalculatorCommuneClearButton();
        if (Number.isFinite(Number(selectedCommune?.lon)) &&
            Number.isFinite(Number(selectedCommune?.lat)) &&
            selectedCommune?.selectedAddress) {
            centerMapOnAddress(Number(selectedCommune.lon), Number(selectedCommune.lat));
        }
    } finally { calculatorRestoring = false; }
}

/* =========================================================
   19. CALCULATEUR : COMMUNES ET ADRESSES
   ========================================================= */

function updateCalculatorCommuneClearButton() {
    const input =
        byId('searchInput');

    const button =
        byId('clearBtn-commune1');

    if (button) {
        button.hidden =
            !input || input.value.length === 0;
    }
}

function updateSelectedLocationDisplay() {
    setText(
        'selected-location',
        selectedCommune?.selectedAddress || ''
    );

    setText(
        'statistics-location',
        selectedCommune?.nom_com &&
        selectedCommune?.nom_dep
            ? `${selectedCommune.nom_com} (${selectedCommune.nom_dep})`
            : ''
    );
}

function resetAddressAndMap() {
    addressSearchVersion++;

    const input =
        byId('address');

    const results =
        byId('addressResults');

    if (input) {
        input.value = '';
        input.disabled = true;

        input.placeholder =
            'Sélectionnez d’abord une commune...';
    }

    if (results) {
        results.replaceChildren();
        results.style.display = 'none';
    }
    input?.setAttribute('aria-expanded', 'false');
    input?.removeAttribute('aria-activedescendant');

    addressMarker?.remove();
    addressMarker = null;

    calculatorMap?.flyTo({
        center: [2.3522, 46.6034],
        zoom: 4.5
    });
}

function clearCalculatorCommune() {
    calculatorCommuneSearch?.cancel();

    const input =
        byId('searchInput');

    const results =
        byId('communeResults');

    if (input) {
        input.value = '';

        input.setAttribute(
            'aria-expanded',
            'false'
        );
    }

    if (results) {
        results.replaceChildren();
        results.style.display = 'none';
    }

    selectedCommune = null;

    resetAddressAndMap();
    updateSelectedLocationDisplay();
    updateCalculatorCommuneClearButton();

    elements.calculatorResults
        ?.classList.add('hidden');

    saveCalculatorState();
    input?.focus();
}

function setupCommuneSearch() {
    if (!byId('searchInput')) return;

    calculatorCommuneSearch =
        setupCommuneAutocomplete({
            inputId: 'searchInput',
            resultsId: 'communeResults',

            onInput() {
                selectedCommune = null;

                resetAddressAndMap();
                updateSelectedLocationDisplay();
                updateCalculatorCommuneClearButton();

                elements.calculatorResults
                    ?.classList.add('hidden');
                saveCalculatorState();
            },

            onSelect(commune) {
                resetAddressAndMap();

                selectedCommune = commune;

                const address =
                    byId('address');

                if (address) {
                    address.disabled = false;

                    address.placeholder =
                        'Recherchez une adresse...';
                }

                updateSelectedLocationDisplay();
                updateCalculatorCommuneClearButton();
                saveCalculatorState();
            }
        });

    byId('clearBtn-commune1')?.addEventListener(
        'click',
        clearCalculatorCommune
    );

    updateCalculatorCommuneClearButton();
}

function setupAddressSearch() {
    const input = byId('address');
    const results = byId('addressResults');
    if (!input || !results) return;

    const keyboard = setupSearchKeyboard(input, results);

    function closeResults() {
        results.style.display = 'none';
        input.setAttribute('aria-expanded', 'false');
        keyboard.reset();
    }

    function selectAddress(address) {
        addressSearchVersion++;
        input.value = address.adresse;

        selectedCommune = {
            ...selectedCommune,
            lon: address.lon,
            lat: address.lat,
            selectedAddress: address.adresse,
            zone: address.zone,
            sid: address.sid
        };

        centerMapOnAddress(Number(address.lon), Number(address.lat));
        closeResults();
        updateSelectedLocationDisplay();
        saveCalculatorState();
    }

    const search = debounce(async (query, version, commune) => {
        if (
            query.length < 2 ||
            !commune ||
            version !== addressSearchVersion
        ) return;

        try {
            const response = await fetchJson(
                apiUrl('/api/adresse', {
                    code_dep: commune.code_dep,
                    code_com: commune.code_com,
                    q: query
                })
            );

            if (
                version !== addressSearchVersion ||
                !input.isConnected ||
                selectedCommune?.code_com !== commune.code_com ||
                selectedCommune?.code_dep !== commune.code_dep
            ) return;

            const addresses = response.data || [];
            results.replaceChildren();
            keyboard.reset();

            if (!Array.isArray(addresses)) {
                closeResults();
                return;
            }

            addresses.slice(0, 10).forEach((address, index) => {
                const option = createSearchOption(
                    String(address.adresse),
                    () => selectAddress(address)
                );
                option.id = `${results.id}-option-${index}`;
                option.setAttribute('aria-selected', 'false');
                option.tabIndex = -1;
                results.appendChild(option);
            });

            const visible = results.children.length > 0;
            results.style.display = visible ? 'block' : 'none';
            input.setAttribute('aria-expanded', String(visible));
        } catch (error) {
            if (version !== addressSearchVersion) return;
            closeResults();
            console.error('Recherche d’adresses :', error);
        }
    });

    input.addEventListener('input', () => {
        const version = ++addressSearchVersion;
        results.replaceChildren();
        closeResults();

        if (selectedCommune) {
            delete selectedCommune.selectedAddress;
            delete selectedCommune.zone;
            delete selectedCommune.sid;
            delete selectedCommune.lon;
            delete selectedCommune.lat;
        }

        addressMarker?.remove();
        addressMarker = null;
        updateSelectedLocationDisplay();
        saveCalculatorState();

        search(
            input.value.trim(),
            version,
            selectedCommune ? { ...selectedCommune } : null
        );
    });

    registerDismissible(input.parentElement, () => {
        if (results.style.display !== 'none') {
            const first = results.querySelector('[role="option"]');
            if (first) {
                first.click();
                return;
            }
        }
        addressSearchVersion++;
        closeResults();
    });
}

/* =========================================================
   20. CALCULATEUR : CARTE
   ========================================================= */

function initMapbox() {
    if (!byId('calculator-map')) return;

    if (typeof mapboxgl === 'undefined') {
        console.error(
            'Mapbox indisponible pour le calculateur.'
        );

        return;
    }

    mapboxgl.accessToken =
        FRENCHSUN_CONFIG.MAPBOX_TOKEN;

    calculatorMap = new mapboxgl.Map({
        container: 'calculator-map',

        style:
            'mapbox://styles/wlafarge/cm9l5ymw800ww01r30f5g0wrs',

        center: [2.3522, 46.6034],
        zoom: 4.5
    });

    calculatorMap.addControl(
        new mapboxgl.NavigationControl(),
        'top-right'
    );

    calculatorMap.on('click', event => {
        const { lng, lat } =
            event.lngLat;

        centerMapOnAddress(lng, lat);
    });

    calculatorMap.on('error', event => {
        console.error(
            'Carte du calculateur :',
            event.error
        );
    });
}

function centerMapOnAddress(lon, lat) {
    if (
        !calculatorMap ||
        !Number.isFinite(lon) ||
        !Number.isFinite(lat)
    ) {
        return;
    }

    addressMarker?.remove();

    addressMarker =
        new mapboxgl.Marker({
            color: '#FF0000'
        })
            .setLngLat([lon, lat])
            .addTo(calculatorMap);

    calculatorMap.flyTo({
        center: [lon, lat],
        zoom: 17.5
    });
}

/* =========================================================
   21. CALCULATEUR : ESTIMATIONS ET NOUVEAU CALCUL
   ========================================================= */

async function getCalculatorGhiData(
    commune = selectedCommune
) {
    if (!commune?.zone || !commune?.sid) {
        console.error(
            'Aucune adresse valide sélectionnée.'
        );
        return null;
    }

    try {
        const response = await fetchJson(
            apiUrl('/api/adresse_solaire', {
                zone: commune.zone,
                sid: commune.sid
            })
        );

        if (
            response.success &&
            response.data
        ) {
            return response.data;
        }

        console.error(
            'Données solaires indisponibles pour cette adresse.'
        );

        return null;

    } catch (error) {
        if (error.name === 'AbortError') {
            throw error;
        }

        console.error(
            'Erreur récupération des données solaires :',
            error
        );

        return null;
    }
}


async function calculateSolarPotential() {
    const version = pageVersion;
    const commune = selectedCommune;

    const surfaceArea =
        numericValue('surfaceArea', 20);

    const panelEfficiency =
        numericValue('panelEfficiencyValue', 18);

    const shading =
        numericValue('shadingValue', 0);

    const consumption =
        numericValue('consumption', 0);

    const electricityPrice =
        numericValue('electricityPrice', 0.20);

    const orientation =
        byId('roofOrientationValue')?.value || 'sud';

    const inclination =
        byId('roofInclinationValue')?.value || '30';

    const orientationFactor =
        ORIENTATION_FACTORS[orientation] ?? 1;

    const inclinationFactor =
        INCLINATION_FACTORS[inclination] ?? 1;

    const shadingFactor =
        1 - shading / 100;

    const ghiData =
        await getCalculatorGhiData(commune);

    if (
        version !== pageVersion ||
        commune !== selectedCommune
    ) {
        return;
    }

const annualIrradiance =
    dataNumber(ghiData?.total_annuel_real);

if (
    annualIrradiance === null ||
    annualIrradiance <= 0
) {
    throw new Error(
        "Aucune donnée solaire annuelle valide pour cette adresse."
    );
}

const baseIrradiance = annualIrradiance;

    /*
       Modèle d’estimation conservé depuis le script initial.
    */

    const systemPower =
        surfaceArea *
        panelEfficiency / 100;

    const annualProduction =
        systemPower *
        baseIrradiance *
        orientationFactor *
        inclinationFactor *
        shadingFactor;

    const annualSavings =
        annualProduction * electricityPrice;

    const co2Saved =
        annualProduction * 0.05;

    const autonomyRate = consumption > 0
        ? Math.min(
            annualProduction / consumption * 100,
            100
        )
        : 0;

    elements.calculatorResults
        ?.classList.remove('hidden');

    setText(
        'annualProduction',
        `${Math.round(annualProduction)} kWh/an`
    );

    setText(
        'annualSavings',
        `${Math.round(annualSavings)} €/an`
    );

    setText(
        'co2Saved',
        `${Math.round(co2Saved)} kg`
    );

    setText(
        'autonomyRate',
        `${Math.round(autonomyRate)}%`
    );

    renderCalculatorChart(
        annualProduction,
        baseIrradiance,
        ghiData,
        { surfaceArea, panelEfficiency, orientation, inclination, shading }
    );

    const counters = document.querySelectorAll(
        '.stats-section .stat-number.counter'
    );

    const values = [annualProduction, annualSavings, co2Saved];

    if (counters.length >= values.length) {
        values.forEach((value, index) => {
            counters[index].dataset.target =
                String(Math.round(value));

            animateCounter(counters[index]);
        });
    }

    updateSelectedLocationDisplay();
}

function renderCalculatorChart(
    annualProduction,
    baseIrradiance,
    ghiData = null,
    solarSettings = null
) {
    // L'API /api/adresse_solaire expose directement les colonnes
    // real_01 à real_12 de public.adresse_solar_data().
    // Elles servent uniquement à répartir la production annuelle :
    // les facteurs d'orientation, d'inclinaison et d'ombrage ont déjà
    // été appliqués dans calculateSolarPotential().
    const monthlyData = ghiData
        ? MONTHS.map((_, index) => {
            const key = String(index + 1).padStart(2, '0');
            return dataNumber(ghiData[`real_${key}`]);
        })
        : [];

    const validMonthlyData =
        monthlyData.length === 12 &&
        monthlyData.every(value => value !== null && value >= 0) &&
        monthlyData.some(value => value > 0);

    if (!validMonthlyData) {
        // Ne pas substituer silencieusement des coefficients saisonniers
        // à des données mensuelles absentes ou invalides.
        throw new Error(
            'Production mensuelle indisponible : champs real_01 à real_12 manquants ou invalides.'
        );
    }

    const clearData = MONTHS.map((_, index) => {
        const key = String(index + 1).padStart(2, '0');
        return dataNumber(ghiData?.[`clear_${key}`]);
    });
    const validClearData = clearData.every(value => value !== null && value >= 0)
        && clearData.some(value => value > 0);
    if (!validClearData) {
        throw new Error('Production ciel clair indisponible : champs clear_01 à clear_12 manquants ou invalides.');
    }

    const realTotal = monthlyData.reduce((sum, value) => sum + value, 0);
    const production = monthlyData.map(value =>
        Math.round(annualProduction * value / realTotal)
    );
    // Même modèle photovoltaïque et mêmes paramètres utilisateur que
    // la production réelle ; seule l'irradiation mensuelle change.
    const annualClear = clearData.reduce((sum, value) => sum + value, 0);
    const annualReal = dataNumber(ghiData?.total_annuel_real);
    const clearAnnualProduction = annualProduction * annualClear / annualReal;
    const clearProduction = clearData.map(value =>
        Math.round(clearAnnualProduction * value / annualClear)
    );
    FrenchSunEnergy.setProduction(production, clearProduction, solarSettings);
}

function resetCalculatorForm() {
    clearCalculatorSavedState();
    FrenchSunEnergy.reset();
    /*
       Actualiser les références après un chargement dynamique.
    */
    collectElements();

    calculatorCommuneSearch?.cancel();
    addressSearchVersion++;

    elements.solarCalculatorForm?.reset();

    elements.calculatorResults
        ?.classList.add('hidden');

    selectedCommune = null;

    const input =
        byId('searchInput');

    const results =
        byId('communeResults');

    if (input) {
        input.value = '';

        input.setAttribute(
            'aria-expanded',
            'false'
        );
    }

    if (results) {
        results.replaceChildren();
        results.style.display = 'none';
    }

    resetCalculatorDropdowns();
    resetAddressAndMap();
    updateSelectedLocationDisplay();
    updateCalculatorCommuneClearButton();

    document.querySelectorAll(
        '.stats-section .stat-number.counter'
    ).forEach(counter => {
        counter.dataset.target = '0';
        counter.textContent = '0';
    });

    if (typeof Chart !== 'undefined') {
        const canvas =
            byId('calculatorChart');

        if (canvas) {
            Chart.getChart(canvas)?.destroy();
        }
    }

    window.monthlyChart = null;
}

function handleNewCalculation(event) {
    const button =
        event.target.closest?.('#newCalculation');

    if (
        !button ||
        getCurrentPage() !== 'calculator'
    ) {
        return;
    }

    event.preventDefault();

    resetCalculatorForm();

    window.scrollTo({
        top: 0,
        behavior: 'smooth'
    });
}

function setupCalculatorEventListeners() {
    // Délégation : couvre aussi les menus personnalisés du calculateur.
    const form = elements.solarCalculatorForm;
    form?.addEventListener('input', saveCalculatorState);
    form?.addEventListener('change', saveCalculatorState);
    form?.addEventListener('click', event => {
        if (event.target.closest('[role="option"], [data-value]'))
            queueMicrotask(saveCalculatorState);
    });
    elements.solarCalculatorForm?.addEventListener(
        'submit',
        async event => {
            event.preventDefault();

            const button =
                event.submitter;

            if (button) {
                button.disabled = true;
            }

            try {
                await calculateSolarPotential();
            } catch (error) {
                if (error.name === 'AbortError') {
                    return;
                }

                console.error(
                    'Erreur de calcul :',
                    error
                );

                // Diagnostic visible : ne pas masquer la cause réelle de l'échec.
                const detail = error instanceof Error
                    ? error.message
                    : String(error);
                showError(
                    `Impossible de terminer le calcul : ${detail}`
                );
            } finally {
                if (button) {
                    button.disabled = false;
                }
            }
        }
    );

    byId('resetBtn')?.addEventListener(
        'click',
        event => {
            event.preventDefault();
            resetCalculatorForm();
        }
    );

    /*
       Le bouton #newCalculation est géré par
       handleNewCalculation(), enregistré une seule fois.
    */
}

function initCalculatorPage() {
    initCalculatorDropdowns();

    setupCommuneSearch();
    setupAddressSearch();
    setupCalculatorEventListeners();

    initCounters();
    initMapbox();
    restoreCalculatorState();
    FrenchSunEnergy.init();
}

/* =========================================================
   21 bis. SIMULATEUR ÉNERGÉTIQUE FRENCHSUN
   ========================================================= */

/* FrenchSun — simulateur énergétique. Fonctionne aussi dans le routage SPA. */
const FrenchSunEnergy = (function () {
  'use strict';
  const MONTHS=['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
  const SHORT=['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'];
  const DAYS=[31,28,31,30,31,30,31,31,30,31,30,31];
  const currentMonth=()=>new Date().getMonth();
  const START=[
    {id:'light',name:'Éclairage',watts:10,qty:1,days:7,slots:[18,19,20,21,22],on:false},
    {id:'tv',name:'Téléviseur',watts:100,qty:1,days:7,slots:[19,20,21,22],on:false},
    {id:'computer',name:'Informatique',watts:150,qty:1,days:7,slots:[9,10,11,14,15,16],on:false},
    {id:'internet',name:'Box Internet',watts:15,qty:1,days:7,slots:Array.from({length:24},(_,i)=>i),on:false},
    {id:'tvbox',name:'Box TV',watts:10,qty:1,days:7,slots:[19,20,21,22],on:false},
    {id:'ventilation',name:'Ventilation / VMC',watts:40,qty:1,days:7,slots:Array.from({length:24},(_,i)=>i),on:false},
    {id:'fridge',name:'Réfrigérateur',watts:140,qty:1,days:7,slots:Array.from({length:24},(_,i)=>i),on:false},
    {id:'freezer',name:'Congélateur',watts:140,qty:1,days:7,slots:Array.from({length:24},(_,i)=>i),on:false},
    {id:'fridgefreezer',name:'Réfrigérateur-congélateur',watts:175,qty:1,days:7,slots:Array.from({length:24},(_,i)=>i),on:false},
    {id:'dishwasher',name:'Lave-vaisselle',watts:1800,qty:1,days:4,slots:[20,21],on:false},
    {id:'wash',name:'Lave-linge',watts:2000,qty:1,days:2,slots:[9,10,11],on:false},
    {id:'dryer',name:'Sèche-linge',watts:2400,qty:1,days:2,slots:[14,15],on:false},
    {id:'waterheater',name:'Chauffe-eau électrique',watts:2000,qty:1,days:7,slots:[2,3,4],on:false},
    {id:'heatpumpwater',name:'Chauffe-eau thermodynamique',watts:600,qty:1,days:7,slots:[12,13,14],on:false},
    {id:'smallheater',name:'Petit chauffage d’appoint',watts:1000,qty:1,days:4,slots:[18,19],on:false},
    {id:'radiator',name:'Radiateur électrique',watts:1500,qty:1,days:7,slots:[18,19,20,21],on:false},
  ];
  const validSlots=v=>Array.isArray(v)?[...new Set(v.map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<24))].sort((a,b)=>a-b):null;
  const safeDays=v=>Math.max(1,Math.min(7,Math.round(Number(v)||7)));
  // Sauvegarde locale versionnée, limitée aux données du simulateur.
  const STORAGE_KEY='frenchsun-energy-v1';
  function readSaved(){
    try {const raw=window.localStorage.getItem(STORAGE_KEY);return raw?JSON.parse(raw):null;}
    catch(e){console.warn('FrenchSun : restauration indisponible',e);return null;}
  }
  function writeSaved(state){
    try {window.localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}
    catch(e){console.warn('FrenchSun : sauvegarde indisponible',e);}
  }
  function clearSaved(){try{window.localStorage.removeItem(STORAGE_KEY);}catch(e){}}
  const number=v=>Math.max(0,Number(v)||0);
  const format=n=>Number(n).toLocaleString('fr-FR',{maximumFractionDigits:1});
  const clone=()=>START.map(d=>({...d,slots:[...d.slots]}));
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function init(root){
    if(!root || root.dataset.fsReady==='1')return;
    root.dataset.fsReady='1';
    let devices=clone(),month=currentMonth(),nextId=1,production=Array(12).fill(0),clearProduction=Array(12).fill(0),hasProduction=false;
    const saved=readSaved();
    if(saved && [1,2,3].includes(saved.version)){
      // Le mois actuel est choisi à chaque ouverture ; le choix manuel reste libre pendant la session.
      if(Array.isArray(saved.devices)){
        const presets=new Map(saved.devices.filter(d=>d&&typeof d.id==='string'&&!d.custom).map(d=>[d.id,d]));
        const legacyWatts={tv:100,light:60,wash:500,fridge:45};
        devices=clone().map(d=>{
          const v=presets.get(d.id);if(!v)return d;
          const slots=validSlots(v.slots) || (v.unit==='day'?Array.from({length:Math.min(24,Math.round(number(v.hours)))},(_,i)=>i):d.slots);
          return {...d,qty:Math.min(999,Math.floor(number(v.qty))),watts:(saved.version<=2 && Object.hasOwn(legacyWatts,d.id) && number(v.watts)===legacyWatts[d.id])?d.watts:Math.min(100000,number(v.watts)),days:v.days? safeDays(v.days):d.days,slots,on:v.on===true};
        });
        const customs=saved.devices.filter(d=>d&&d.custom===true&&typeof d.name==='string'&&d.name.trim()).slice(0,100);
        customs.forEach((v,i)=>devices.push({id:'custom'+(i+1),name:v.name.slice(0,120),qty:Math.min(999,Math.floor(number(v.qty))),watts:Math.min(100000,number(v.watts)),days:safeDays(v.days||7),slots:validSlots(v.slots)||Array.from({length:Math.min(24,Math.round(number(v.hours)))},(_,j)=>j),on:v.on===true,custom:true}));
        nextId=customs.length+1;
      }
      // Le graphique attend un nouveau calcul avec les deux séries.
    }
    // Au chargement, aucune sélection active, même si une session précédente a été sauvegardée.
    devices.forEach(d => { d.on = false; });
    function persist(){writeSaved({version:3,month,devices,production:hasProduction?production:null});}
    let destroyed=false;
    let productionAnimation=null;
    let productionObserver=null;
    let productionPending=false;
    let productionAnimated=false;
    const el=id=>root.querySelector('#'+id);
    const monthSelect=el('fs-energy-month');
    MONTHS.forEach((name,i)=>monthSelect.add(new Option(name,String(i))));monthSelect.value=String(month);
    // Le select natif reste la source de vérité pour le simulateur, mais il
    // n'est jamais présenté à l'utilisateur : le menu est celui de FrenchSun.
    // Création automatique également si l'ancien fragment HTML est en cache.
    let monthWrapper = el('fs-energy-month-dropdown');
    if (!monthWrapper) {
      monthWrapper = document.createElement('div');
      monthWrapper.id = 'fs-energy-month-dropdown';
      monthWrapper.className = 'dropdown-wrapper fs-energy-month-dropdown';
      monthWrapper.innerHTML = `
        <div class="dropdown-arrow" aria-hidden="true"><i class="fas fa-chevron-down"></i></div>
        <div class="search-input" role="combobox" aria-label="Mois d'analyse"
             aria-expanded="false" aria-haspopup="listbox"
             aria-controls="fs-energy-month-options" tabindex="0">Juillet</div>
        <div class="dropdown-results" id="fs-energy-month-options" role="listbox"></div>`;
      monthSelect.parentNode.insertBefore(monthWrapper, monthSelect);
    }
    const monthOptions = monthWrapper.querySelector('[role="listbox"]');
    if (monthOptions) {
      monthOptions.innerHTML = MONTHS.map((name, i) =>
        `<div role="option" data-value="${i}" tabindex="0">${name}</div>`
      ).join('');
    }
    monthSelect.hidden = true;
    monthSelect.tabIndex = -1;
    monthSelect.classList.add('fs-energy-month-native');
    const monthDropdown = setupDropdown(
      monthWrapper, monthSelect,
      () => monthSelect.dispatchEvent(new Event('change', { bubbles: true }))
    );
    monthDropdown?.sync();
    const consumption=(d,i)=>d.watts*d.slots.length*d.qty*d.days*DAYS[i]/7000;
    const total=i=>devices.reduce((sum,d)=>sum+(d.on?consumption(d,i):0),0);
    // Profil horaire : mois UI 0..11, mois PostgreSQL 1..12.
    const hourlyCanvas=el('fs-energy-hourly-chart');
    const hourlyStatus=el('fs-energy-hourly-status');
    let hourlyChart=null;
    let hourlyRequest=0;
    let hourlyController=null;
    const hourlyCache=new Map();
    let hourlySolarSettings=null;
    let lastHourlyData=null;
    const setHourlyStatus=message=>{if(hourlyStatus)hourlyStatus.textContent=message;};
    function updateAutonomy(consumptionKwh=null,coveredKwh=null,missingCount=0){
      const value=id=>el(id);
      const consumption=value('fs-energy-consumption-day');
      const covered=value('fs-energy-covered-day');
      const rate=value('fs-energy-coverage');
      const solar=value('fs-energy-solar-share');
      const grid=value('fs-energy-grid-share');
      const progress=value('fs-energy-progress');
      const note=value('fs-energy-autonomy-note');
      const valid=Number.isFinite(consumptionKwh)&&Number.isFinite(coveredKwh)&&consumptionKwh>0;
      // Les calculs restent en kWh ; seule l'unité d'affichage s'adapte aux petites valeurs.
      const formatDailyEnergy=kwh=>{
        if(!Number.isFinite(kwh))return '—';
        if(kwh===0)return '0 Wh';
        if(Math.abs(kwh)<1){
          const wh=kwh*1000;
          return wh.toLocaleString('fr-FR',{maximumFractionDigits:wh<1?3:1})+' Wh';
        }
        return format(kwh)+' kWh';
      };
      if(consumption)consumption.textContent=formatDailyEnergy(consumptionKwh);
      if(covered)covered.textContent=formatDailyEnergy(coveredKwh);
      const pct=valid?Math.max(0,Math.min(100,coveredKwh/consumptionKwh*100)):(consumptionKwh===0?0:null);
      if(rate)rate.textContent=pct===null?'—':format(pct)+' %';
      if(solar)solar.textContent=pct===null?'— solaire':format(pct)+' % solaire';
      if(grid)grid.textContent=pct===null?'— réseau':format(consumptionKwh===0?0:100-pct)+' % réseau';
      if(progress)progress.style.width=(pct??0)+'%';
      if(note)note.textContent=!Number.isFinite(consumptionKwh)
        ?'En attente du profil solaire horaire pour le mois sélectionné.'
        :consumptionKwh<=0?'Activez au moins un équipement consommant de l’électricité pour calculer l’autonomie.'
        :'Estimation pour une journée représentative du mois sélectionné, en conditions de ciel clair et sans batterie.';
    }
    function clearHourly(message){
      updateAutonomy();
      hourlyRequest++;
      hourlyController?.abort();
      hourlyController=null;
      if(hourlyChart){hourlyChart.destroy();hourlyChart=null;}
      lastHourlyData=null;
      setHourlyStatus(message);
    }
    function drawHourly(data){
      lastHourlyData=data;
      if(!hourlyCanvas?.isConnected || !window.Chart){
        setHourlyStatus('Chart.js est nécessaire pour afficher la production horaire.');
        return;
      }
      if(!hourlySolarSettings){
        clearHourly('Lancez une simulation pour calculer la production horaire.');
        return;
      }
      const hours=Array.from({length:24},(_,i)=>String(i).padStart(2,'0')+'h');
      // Les colonnes REAL de PostgreSQL peuvent contenir NULL. Une valeur
      // manquante ne doit pas faire échouer toute la simulation.
      // On conserve néanmoins un avertissement visible pour éviter de présenter
      // un profil incomplet comme une mesure intégralement disponible.
      const missing=[];
      const invalid=[];
      const series=prefix=>hours.map((_,i)=>{
        const field=prefix+String(i).padStart(2,'0');
        const raw=data && typeof data==='object' ? data[field] : undefined;
        if(raw===undefined || raw===null || raw===''){
          missing.push(field);
          return 0;
        }
        const value=Number(raw);
        if(!Number.isFinite(value) || value<0){
          invalid.push(field);
          return 0;
        }
        return value;
      });
      const dni=series('dni_shade_clear_h');
      const dhi=series('dhi_shade_clear_h');
      if(missing.length+invalid.length===48){
        console.error('FrenchSun : aucun profil DNI/DHI exploitable',{
          champsRecus:Object.keys(data||{}),manquants:missing,invalides:invalid
        });
        clearHourly('Profil horaire inexploitable : aucune des 48 valeurs DNI/DHI n’est valide. Vérifiez la réponse de /api/adresse_solaire_profil.');
        return;
      }
      if(missing.length || invalid.length){
        console.warn('FrenchSun : valeurs solaires horaires remplacées par 0',{
          manquants:missing,invalides:invalid
        });
      }
      const {surfaceArea,panelEfficiency,orientation,inclination,shading}=hourlySolarSettings;
      // Même modèle simplifié que la production mensuelle :
      // puissance système = surface × rendement × 0,35 ; mêmes coefficients.
      // DNI et DHI horaires supposés en W/m² (moyennes sur une heure).
      // Leur somme / 1000 correspond à une irradiation horaire en kWh/m².
      const systemPower=surfaceArea*(panelEfficiency/100)*0.35;
      const orientationFactor=ORIENTATION_FACTORS[orientation] ?? 1;
      const inclinationFactor=INCLINATION_FACTORS[inclination] ?? 1;
      const shadingFactor=1-shading/100;
      const hourlyProduction=dni.map((value,i)=>
        Math.max(0,(value+dhi[i])/1000*systemPower*
          orientationFactor*inclinationFactor*shadingFactor)
      );
      // Consommation d'une heure de journée type : W × quantité × fréquence / 7 / 1000.
      // On conserve exactement la logique de fréquence hebdomadaire du bilan mensuel.
      const hourlyConsumption=Array.from({length:24},(_,hour)=>
        devices.reduce((sum,d)=>sum+(d.on && d.slots.includes(hour)
          ? d.watts*d.qty*d.days/7000 : 0),0)
      );
      // Autonomie : chaque heure, seule la part min(production, consommation)
      // couvre les besoins. Le surplus ne compense jamais les heures déficitaires.
      const dayConsumption=hourlyConsumption.reduce((a,b)=>a+b,0);
      const dayCovered=hourlyProduction.reduce((sum,p,i)=>sum+Math.min(p,hourlyConsumption[i]),0);
      updateAutonomy(dayConsumption,dayCovered,missing.length+invalid.length);
      if(hourlyChart){hourlyChart.destroy();hourlyChart=null;}
      const {textColor,gridColor}=getChartColors();
      // Les données et les calculs restent en kWh ; seule l'unité affichée change.
      // Jusqu'à 1000 Wh (1 kWh), l'axe est en Wh ; au-delà, en kWh.
      const hourlyMax=Math.max(0,...hourlyProduction,...hourlyConsumption);
      const hourlyAxisInWh=hourlyMax<=1;
      const formatHourlyEnergy=(kwh,axis=false)=>{
        const value=Number(kwh)||0;
        // Une seule unité pour toutes les graduations de l'axe Y.
        // Les infobulles restent adaptatives, valeur par valeur.
        if(axis){
          return hourlyAxisInWh
            ? `${(value*1000).toLocaleString('fr-FR',{maximumFractionDigits:1})} Wh`
            : `${value.toLocaleString('fr-FR',{maximumFractionDigits:3})} kWh`;
        }
        if(value<1){
          return `${(value*1000).toLocaleString('fr-FR',{maximumFractionDigits:1})} Wh`;
        }
        return `${value.toLocaleString('fr-FR',{maximumFractionDigits:3})} kWh`;
      };
      // Les zéros restent dans les données et les infobulles, mais seuls les
      // deux zéros qui encadrent la période de production sont dessinés.
      const firstSolarHour=hourlyProduction.findIndex(value=>value>0);
      const lastSolarHour=hourlyProduction.findLastIndex(value=>value>0);
      const solarStart=firstSolarHour>0?firstSolarHour-1:firstSolarHour;
      const solarEnd=lastSolarHour>=0?Math.min(23,lastSolarHour+1):-1;
      const showSolarPoint=index=>solarStart>=0 && index>=solarStart && index<=solarEnd;
      hourlyChart=new Chart(hourlyCanvas,{
        type:'bar',
        data:{labels:hours,datasets:[{
          type:'bar',
          label:'Consommation électrique',
          data:hourlyConsumption,
          borderColor:'#38A6D8',backgroundColor:'rgba(56,166,216,.75)',
          borderWidth:1,borderRadius:3,barPercentage:.85,categoryPercentage:.9,
          order:2
        },{
          type:'line',
          label:'Production photovoltaïque — ciel clair',
          data:hourlyProduction,
          borderColor:'#FFB000',
          // Remplissage dégradé entre la courbe solaire et l'axe des abscisses.
          backgroundColor:context=>{
            const {chart}=context;
            const area=chart.chartArea;
            if(!area)return 'rgba(255,176,0,.16)';
            const gradient=chart.ctx.createLinearGradient(0,area.top,0,area.bottom);
            gradient.addColorStop(0,'rgba(255,176,0,.34)');
            gradient.addColorStop(1,'rgba(255,176,0,.035)');
            return gradient;
          },
          fill:'origin',tension:.35,cubicInterpolationMode:'default',
          // Masquer les segments horizontaux nocturnes sans supprimer les zéros.
          segment:{borderColor:context=>
            solarStart>=0 && context.p0DataIndex>=solarStart && context.p1DataIndex<=solarEnd
              ? '#FFB000' : 'rgba(255,176,0,0)'},
          borderWidth:3,
          pointRadius:context=>showSolarPoint(context.dataIndex)?4:0,
          pointHoverRadius:context=>showSolarPoint(context.dataIndex)?6:0,
          pointHitRadius:context=>showSolarPoint(context.dataIndex)?8:0,
          pointBackgroundColor:'#FFB000',pointBorderColor:'#FFFFFF',pointBorderWidth:1.5,
          pointHoverBackgroundColor:'#FFB000',pointHoverBorderColor:'#FFFFFF',
          // Chart.js dessine les datasets d'ordre faible en dernier :
          // la courbe, ses points et son aire passent devant les barres bleues.
          order:1
        }]},
        options:{responsive:true,maintainAspectRatio:false,
          interaction:{mode:'index',intersect:false},
          plugins:{legend:{display:true,position:'bottom',align:'center',labels:{color:textColor}},tooltip:{mode:'index',intersect:false,
            callbacks:{label:context=>`${context.dataset.label} : ${formatHourlyEnergy(context.parsed.y)}`}}},
          scales:{x:{ticks:{color:textColor,maxRotation:0,autoSkip:true,maxTicksLimit:12},grid:{color:gridColor}},
            y:{beginAtZero:true,ticks:{color:textColor,callback:value=>formatHourlyEnergy(value,true)},grid:{color:gridColor},
              title:{display:true,text:`Énergie par heure (${hourlyAxisInWh?'Wh':'kWh'})`,color:textColor}}}
        }
      });
      setHourlyStatus('Production en ciel clair et consommation moyenne horaire des équipements actifs en '+MONTH_NAMES[month].toLowerCase()+'.');
    }
    async function updateHourly(){
      const address=selectedCommune;
      const zone=Number(address?.zone),sid=Number(address?.sid);
      if(!hasProduction || !Number.isInteger(zone) || !Number.isInteger(sid)){
        clearHourly('Sélectionnez une adresse et lancez la simulation.');
        return;
      }
      const monthNumber=month+1;
      const key=`${zone}:${sid}:${monthNumber}`;
      const request=++hourlyRequest;
      hourlyController?.abort();
      hourlyController=new AbortController();
      if(hourlyCache.has(key)){
        drawHourly(hourlyCache.get(key));
        return;
      }
      if(hourlyChart){hourlyChart.destroy();hourlyChart=null;}
      updateAutonomy();
      setHourlyStatus('Calcul de la production horaire…');
      try{
        const response=await fetchJson(apiUrl('/api/adresse_solaire_profil',{
          zone,sid,month:monthNumber
        }),{signal:hourlyController.signal});
        if(destroyed || request!==hourlyRequest || !hourlyCanvas?.isConnected)return;
        if(!response?.success || !response.data)throw new Error('Données horaires indisponibles.');
        hourlyCache.set(key,response.data);
        drawHourly(response.data);
      }catch(error){
        if(destroyed || request!==hourlyRequest || error.name==='AbortError')return;
        updateAutonomy();
        console.error('FrenchSun : profil horaire',error);
        setHourlyStatus('Données horaires indisponibles pour cette adresse et ce mois.');
      }
    }
    const chartCanvas=document.getElementById('fs-energy-chart');
    let chart=null;
    // Deux barres de largeur identique, légèrement décalées et superposées.
    // Les deux séries sont des estimations alternatives : elles ne sont jamais empilées.
    const monthlyOffsetPlugin={
      id:'frenchSunMonthlyOffset',
      afterDatasetsUpdate(instance){
        if(instance.canvas!==chartCanvas)return;
        const xScale=instance.scales.x;
        if(!xScale)return;
        instance.data.datasets.forEach((dataset,datasetIndex)=>{
          const meta=instance.getDatasetMeta(datasetIndex);
          const offset=datasetIndex===0?-4:4;
          meta.data.forEach((bar,index)=>{
            bar.x=xScale.getPixelForValue(index)+offset;
          });
        });
      }
    };
    function drawChart(){
      if(!chartCanvas || !chartCanvas.isConnected || !hasProduction)return;
      const primaryColor=getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim() || '#FFB000';
      const clearColor='#38A6D8';
      if(window.Chart && typeof window.Chart==='function'){
        const definition={key:'calculatorMonthlyProduction',type:'bar',label:'Conditions réelles',color:primaryColor,unitLabel:'kWh',tooltipSuffix:' kWh',yMin:0};
        chart=renderChart('fs-energy-chart',definition,{labels:SHORT,data:production.slice(),yMin:0,xAutoSkip:false,fullMonthTooltip:true});
        if(chart){
          // Ciel clair en arrière-plan, conditions réelles au premier plan.
          chart.data.datasets=[
            {label:'Ciel clair',data:clearProduction.slice(),backgroundColor:clearColor,borderColor:clearColor,order:2},
            {label:'Conditions réelles',data:production.slice(),backgroundColor:primaryColor,borderColor:primaryColor,order:1}
          ];
          chart.data.datasets.forEach(dataset=>{
            dataset.type='bar';
            dataset.grouped=false;
            dataset.barThickness=11;
            dataset.maxBarThickness=11;
            dataset.borderWidth=0;
            dataset.borderRadius=0;
            dataset.borderSkipped=false;
          });
          if(!chart.config.plugins.some(plugin=>plugin.id==='frenchSunMonthlyOffset')){
            chart.config.plugins.push(monthlyOffsetPlugin);
          }
          // Désactiver l'animation pour préserver le décalage des éléments Chart.js.
          chart.options.animation=false;
          chart.options.plugins.legend={
            display:true,position:'bottom',align:'center',
            labels:{color:getChartColors().textColor,boxWidth:12,boxHeight:12,padding:14,usePointStyle:false}
          };
          // Une seule infobulle par mois avec les deux valeurs.
          chart.options.interaction={mode:'index',intersect:false};
          chart.options.plugins.tooltip.mode='index';
          chart.options.plugins.tooltip.intersect=false;
          chart.options.plugins.tooltip.displayColors=false;
          chart.options.plugins.tooltip.filter=context=>context.datasetIndex===0;
          chart.options.plugins.tooltip.callbacks.title=items=>MONTH_NAMES[items[0]?.dataIndex]||'';
          chart.options.plugins.tooltip.callbacks.label=context=>{
            const index=context.dataIndex;
            const fmt=value=>Number(value||0).toLocaleString('fr-FR',{maximumFractionDigits:1});
            return [
              `Ciel clair : ${fmt(clearProduction[index])} kWh`,
              `Conditions réelles : ${fmt(production[index])} kWh`
            ];
          };
          chart.options.plugins.tooltip.callbacks.afterLabel=()=>'';
          chart.options.scales.y.beginAtZero=true;
          chart.options.scales.x.ticks.maxRotation=0;
          chart.options.scales.x.ticks.minRotation=0;
          chart.update();
        }
      }else{
        const ctx=chartCanvas.getContext('2d');if(!ctx)return;
        const rect=chartCanvas.getBoundingClientRect(),w=Math.max(300,rect.width),h=Math.max(180,rect.height),ratio=window.devicePixelRatio||1;
        chartCanvas.width=Math.round(w*ratio);chartCanvas.height=Math.round(h*ratio);
        ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
        const top=12,bottom=h-66,left=56,right=w-8,max=Math.max(1,...production,...clearProduction)*1.12;
        ctx.font='11px sans-serif';
        const legendY=bottom+49;
        ctx.textAlign='left';
        ctx.fillStyle=clearColor;ctx.fillRect(left+20,legendY-9,10,10);
        ctx.fillStyle='#8494a2';ctx.fillText('Ciel clair',left+35,legendY);
        ctx.fillStyle=primaryColor;ctx.fillRect(left+130,legendY-9,10,10);
        ctx.fillStyle='#8494a2';ctx.fillText('Conditions réelles',left+145,legendY);
        ctx.textAlign='right';ctx.fillStyle='#8494a2';
        for(let k=0;k<=4;k++){
          const y=bottom-(bottom-top)*k/4;
          ctx.strokeStyle='#41525e';ctx.beginPath();ctx.moveTo(left,y);ctx.lineTo(right,y);ctx.stroke();
          ctx.fillText(format(max*k/4),left-5,y+4);
        }
        const slot=(right-left)/12,barWidth=Math.min(18,slot*0.52);
        SHORT.forEach((m,i)=>{
          const center=left+slot*(i+.5);
          ctx.textAlign='center';ctx.fillStyle='#8494a2';ctx.fillText(m,center,bottom+17);
          const blueHeight=(bottom-top)*clearProduction[i]/max;
          const yellowHeight=(bottom-top)*production[i]/max;
          ctx.fillStyle=clearColor;
          ctx.fillRect(center-barWidth/2-4,bottom-blueHeight,barWidth,blueHeight);
          ctx.globalAlpha=1;ctx.fillStyle=primaryColor;
          ctx.fillRect(center-barWidth/2+4,bottom-yellowHeight,barWidth,yellowHeight);
        });
      }
    }

    function renderSummary(){
      const t=total(month),p=production[month];
      // Comme les compteurs annuels : départ à zéro uniquement quand
      // le résultat du calcul entre dans la zone visible de l'écran.
      const productionElement = el('fs-energy-production');
      if (!hasProduction) {
        productionElement.textContent = '—';
      } else if (productionPending) {
        productionElement.textContent = '0';
        if (productionObserver) productionObserver.observe(productionElement);
        else if (productionElement.getBoundingClientRect().top < window.innerHeight &&
                 productionElement.getBoundingClientRect().bottom > 0) {
          startProductionCounter();
        }
      } else if (productionAnimation === null) {
        productionElement.textContent = format(p);
      }
      const totalEl=el('fs-energy-consumption');if(totalEl)totalEl.textContent=format(t)+' kWh';
      const n=devices.filter(d=>d.on).length;el('fs-energy-count').textContent=n+' équipement'+(n>1?'s':'');
      // Le graphique mensuel ne dépend pas des équipements.
      // La courbe de consommation horaire, elle, suit les équipements configurés.
      if(lastHourlyData && hasProduction)drawHourly(lastHourlyData);
    }
    function startProductionCounter() {
      if (!hasProduction || !productionPending || destroyed) return;
      productionPending = false;
      productionAnimated = true;
      if (productionObserver) productionObserver.unobserve(el('fs-energy-production'));
      if (productionAnimation !== null) cancelAnimationFrame(productionAnimation);
      const element = el('fs-energy-production');
      const target = Math.max(0, production[month]);
      element.textContent = '0';
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        element.textContent = format(target);
        productionAnimation = null;
        return;
      }
      const startedAt = performance.now();
      const version = pageVersion;
      function step(now) {
        if (destroyed || version !== pageVersion || !element.isConnected) return;
        const progress = Math.min((now - startedAt) / 2000, 1);
        const eased = 1 - Math.pow(1 - progress, 4);
        element.textContent = format(Math.round(target * eased));
        if (progress < 1) productionAnimation = requestAnimationFrame(step);
        else {
          element.textContent = format(target);
          productionAnimation = null;
        }
      }
      productionAnimation = requestAnimationFrame(step);
    }
    if ('IntersectionObserver' in window) {
      productionObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) startProductionCounter();
        });
      }, { threshold: 0.5 });
    }
    const hoursMarkup=(slots)=>`<div class="fs-energy-hours"><div class="fs-energy-hours-head"><span>Heures d'utilisation</span><span class="fs-energy-hours-count">${slots.length} h sélectionnées</span></div><div class="fs-energy-ticks"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>24h</span></div><div class="fs-energy-timeline" role="group" aria-label="Sélection des heures">${Array.from({length:24},(_,i)=>`<button type="button" class="fs-energy-hour ${slots.includes(i)?'selected':''}" data-hour="${i}" aria-pressed="${slots.includes(i)}" aria-label="${String(i).padStart(2,'0')}h à ${String(i+1).padStart(2,'0')}h" title="${String(i).padStart(2,'0')}h–${String(i+1).padStart(2,'0')}h"></button>`).join('')}</div><div class="fs-energy-hours-foot"><span>Jaune : utilisation · Gris : inactif</span><button type="button" class="fs-energy-all-hours" data-action="all-hours">24 h/24</button></div></div>`;
    let expandedDeviceId=null;
    let deviceFilter='all';
    let deviceSearch='';
    const iconForDevice=id=>({light:'lightbulb',tv:'tv',computer:'laptop',internet:'wifi',tvbox:'tv',ventilation:'wind',fridge:'snowflake',freezer:'snowflake',fridgefreezer:'snowflake',dishwasher:'utensils',wash:'tshirt',dryer:'tshirt',waterheater:'tint',heatpumpwater:'tint',smallheater:'fire',radiator:'fire'})[id]||'plug';
    const hourPresets=[['day','Journée',Array.from({length:10},(_,i)=>i+8)],['evening','Soirée',[18,19,20,21,22]],['night','Nuit',[22,23,0,1,2,3,4,5,6]],['all','24 h/24',Array.from({length:24},(_,i)=>i)]];
    function renderDevices(){
      const container=el('fs-energy-devices');
      const visible=devices.filter(d=>(deviceFilter==='all'||(deviceFilter==='active'?d.on:!d.on))&&d.name.toLocaleLowerCase('fr').includes(deviceSearch));
      const daily=devices.filter(d=>d.on).reduce((sum,d)=>sum+d.watts*d.qty*d.slots.length*d.days/7000,0);
      const dailyEl=el('fs-modern-daily');if(dailyEl)dailyEl.textContent=(daily<1?format(daily*1000)+' Wh':format(daily)+' kWh')+' / jour';
      container.innerHTML=visible.map(d=>{
        const expanded=d.on&&expandedDeviceId===d.id;
        return `<div class="fs-energy-device fs-modern-device ${d.on?'is-on':''} ${expanded?'is-expanded':''}" data-id="${escape(d.id)}">
          <div class="fs-energy-device-top fs-modern-device-top">
            <span class="fs-modern-device-icon"><i class="fas fa-${iconForDevice(d.id)}" aria-hidden="true"></i></span>
            <div class="fs-energy-device-name"><strong>${escape(d.name)}</strong><small>${d.on?`${format(consumption(d,month))} kWh / mois · ${d.qty} × ${format(d.watts)} W`:`${format(d.watts)} W · non sélectionné`}</small></div>
            ${d.on?`<button type="button" class="fs-modern-configure" data-action="configure" aria-expanded="${expanded}" aria-label="${expanded?'Fermer':'Configurer'} ${escape(d.name)}"><i class="fas fa-sliders-h" aria-hidden="true"></i><span>${expanded?'Fermer':'Régler'}</span></button>`:''}
            <button type="button" class="fs-energy-toggle ${d.on?'active':''}" data-action="toggle" aria-label="${d.on?(d.custom?'Supprimer':'Retirer'):'Ajouter'} ${escape(d.name)}" title="${d.on?(d.custom?'Supprimer':'Retirer'):'Ajouter'}">${d.on?'<i class="fas fa-trash-alt" aria-hidden="true"></i>':'<i class="fas fa-plus" aria-hidden="true"></i>'}</button>
          </div>
          ${expanded?`<div class="fs-modern-editor"><div class="fs-energy-fields"><label>Quantité<input type="number" min="0" max="999" step="1" data-field="qty" value="${d.qty}"></label><label>Puissance (W)<input type="number" min="0" max="100000" step="any" data-field="watts" value="${d.watts}"></label><label>Jours / semaine<select data-field="days">${Array.from({length:7},(_,i)=>`<option value="${i+1}" ${d.days===i+1?'selected':''}>${i+1} j</option>`).join('')}</select></label></div>
            <div class="fs-modern-presets" role="group" aria-label="Horaires rapides">${hourPresets.map(([id,label,slots])=>`<button type="button" data-action="preset" data-preset="${id}" class="${slots.length===d.slots.length&&slots.every(h=>d.slots.includes(h))?'selected':''}">${label}</button>`).join('')}<button type="button" data-action="clear-hours">Effacer</button></div>
            ${hoursMarkup(d.slots)}<div class="fs-modern-device-total">Consommation mensuelle estimée <strong>${format(consumption(d,month))} kWh</strong></div></div>`:''}
        </div>`;
      }).join('')||'<p class="fs-modern-empty">Aucun équipement trouvé. Essayez une autre recherche ou un autre filtre.</p>';
      renderSummary();
    }
    const modernSearch=el('fs-modern-search');
    modernSearch?.addEventListener('input',e=>{deviceSearch=e.target.value.trim().toLocaleLowerCase('fr');renderDevices();});
    root.querySelectorAll('.fs-modern-filter button').forEach(button=>button.addEventListener('click',()=>{
      deviceFilter=button.dataset.filter;
      root.querySelectorAll('.fs-modern-filter button').forEach(b=>{b.classList.toggle('is-active',b===button);b.setAttribute('aria-pressed',String(b===button));});
      renderDevices();
    }));
    el('fs-energy-devices').addEventListener('click',e=>{
      const btn=e.target.closest('button'),card=e.target.closest('[data-id]');if(!btn||!card)return;
      const d=devices.find(x=>x.id===card.dataset.id);if(!d)return;
      if(btn.dataset.action==='toggle'){
        if(d.custom&&d.on){devices=devices.filter(x=>x!==d);if(expandedDeviceId===d.id)expandedDeviceId=null;}
        else {d.on=!d.on;expandedDeviceId=d.on?d.id:null;}
      }else if(btn.dataset.action==='configure'){
        expandedDeviceId=expandedDeviceId===d.id?null:d.id;
      }else if(btn.dataset.action==='preset'){
        const preset=hourPresets.find(p=>p[0]===btn.dataset.preset);
        if(preset)d.slots=[...preset[2]].sort((a,b)=>a-b);
      }else if(btn.dataset.action==='clear-hours')d.slots=[];
      else if(btn.dataset.hour!==undefined){
        const hour=Number(btn.dataset.hour);d.slots=d.slots.includes(hour)?d.slots.filter(h=>h!==hour):[...d.slots,hour].sort((a,b)=>a-b);
      }else if(btn.dataset.action==='all-hours')d.slots=Array.from({length:24},(_,i)=>i);
      else return;
      renderDevices();persist();
    });
    el('fs-energy-devices').addEventListener('input',e=>{
      const field=e.target.dataset.field,card=e.target.closest('[data-id]');if(!field||!card)return;
      const d=devices.find(x=>x.id===card.dataset.id);if(!d)return;
      if(field==='qty')d.qty=Math.min(999,Math.floor(number(e.target.value)));
      else if(field==='watts')d.watts=Math.min(100000,number(e.target.value));
      else if(field==='days')d.days=safeDays(e.target.value);
      const label=card.querySelector('.fs-energy-device-name small');if(label)label.textContent=format(consumption(d,month))+' kWh / mois · '+d.qty+' × '+format(d.watts)+' W';
      const total=card.querySelector('.fs-modern-device-total strong');if(total)total.textContent=format(consumption(d,month))+' kWh';
      const dailyEl=el('fs-modern-daily');if(dailyEl){const daily=devices.filter(x=>x.on).reduce((sum,x)=>sum+x.watts*x.qty*x.slots.length*x.days/7000,0);dailyEl.textContent=(daily<1?format(daily*1000)+' Wh':format(daily)+' kWh')+' / jour';}
      renderSummary();persist();
    });
    el('fs-energy-devices').addEventListener('change',e=>{if(e.target.dataset.field)renderDevices();});
    monthSelect.addEventListener('change',()=>{lastHourlyData=null;updateAutonomy();month=Number(monthSelect.value);if(productionAnimation!==null)cancelAnimationFrame(productionAnimation);productionAnimation=null;productionPending=hasProduction;productionAnimated=false;renderDevices();persist();updateHourly();});
    el('fs-energy-add').addEventListener('click',()=>{el('fs-energy-new').hidden=false;el('fs-energy-add').hidden=true;el('fs-energy-name').focus();});
    const hideNew=()=>{el('fs-energy-new').hidden=true;el('fs-energy-add').hidden=false;};
    el('fs-energy-dismiss').addEventListener('click',hideNew);
    let newSlots=[12];
    const newHours=el('fs-energy-new-hours');
    const renderNewHours=()=>{newHours.innerHTML=hoursMarkup(newSlots);};
    renderNewHours();
    newHours.addEventListener('click',e=>{
      const btn=e.target.closest('button');if(!btn)return;
      if(btn.dataset.hour!==undefined){const hour=Number(btn.dataset.hour);newSlots=newSlots.includes(hour)?newSlots.filter(h=>h!==hour):[...newSlots,hour].sort((a,b)=>a-b);}
      else if(btn.dataset.action==='all-hours')newSlots=Array.from({length:24},(_,i)=>i);
      else return;
      renderNewHours();
    });
    el('fs-energy-save').addEventListener('click',()=>{
      const name=el('fs-energy-name').value.trim(),watts=number(el('fs-energy-watts').value),qty=Math.floor(number(el('fs-energy-qty').value)),days=safeDays(el('fs-energy-days').value);
      if(!name||watts<=0||qty<1){window.alert('Renseignez un nom, une quantité et une puissance valides.');return;}
      const customId='custom'+nextId++;devices.push({id:customId,name,watts,qty,days,slots:[...newSlots],on:true,custom:true});expandedDeviceId=customId;deviceFilter='all';root.querySelectorAll('.fs-modern-filter button').forEach(b=>{const selected=b.dataset.filter==='all';b.classList.toggle('is-active',selected);b.setAttribute('aria-pressed',String(selected));});deviceSearch='';if(modernSearch)modernSearch.value='';
      el('fs-energy-name').value='';newSlots=[12];renderNewHours();hideNew();renderDevices();persist();
    });
    function setProduction(values, clearValues, solarSettings){
      if(destroyed || !Array.isArray(values) || values.length!==12)return;
      if(!values.every(v=>Number.isFinite(Number(v))&&Number(v)>=0))return;
      if(!Array.isArray(clearValues) || clearValues.length!==12 || !clearValues.every(v=>Number.isFinite(Number(v))&&Number(v)>=0))return;
      production=values.map(Number);
      clearProduction=clearValues.map(Number);
      hourlySolarSettings=solarSettings && typeof solarSettings==='object'
        ? {...solarSettings} : null;
      hasProduction=true;
      if (productionAnimation !== null) cancelAnimationFrame(productionAnimation);
      productionAnimation=null;
      productionPending=true;
      productionAnimated=false;
      lastHourlyData=null;
      updateAutonomy();
      renderSummary();
      drawChart(); // Actualisation uniquement après un nouveau calcul solaire.
      updateHourly(); // Adresse et mois courants ; consommation recalculée avec les équipements.
      persist();
    }
    function reset(){
      production=Array(12).fill(0);clearProduction=Array(12).fill(0);hasProduction=false;hourlySolarSettings=null;
      if(chart){chart.destroy();chart=null;}else if(chartCanvas){const ctx=chartCanvas.getContext('2d');ctx?.clearRect(0,0,chartCanvas.width,chartCanvas.height);}
      clearHourly('Effectuez une simulation pour afficher la production horaire.');
      devices=clone();month=currentMonth();nextId=1;expandedDeviceId=null;deviceFilter='all';deviceSearch='';if(modernSearch)modernSearch.value='';root.querySelectorAll('.fs-modern-filter button').forEach(b=>{const selected=b.dataset.filter==='all';b.classList.toggle('is-active',selected);b.setAttribute('aria-pressed',String(selected));});newSlots=[12];renderNewHours();monthSelect.value=String(month);monthDropdown?.sync();
      hideNew();renderDevices();clearSaved();
    }
    function destroy(){
      if (productionAnimation !== null) cancelAnimationFrame(productionAnimation);
      if (productionObserver) productionObserver.disconnect();
      destroyed=true;
      clearHourly('');
      if(chart){chart.destroy();chart=null;}
      root.dataset.fsReady='';
    }
    renderDevices();
    if(hasProduction){productionPending=true;renderSummary();}
    drawChart(); // Affichage uniquement après un calcul solaire.
    return {setProduction,reset,destroy,redraw:()=>{drawChart();if(lastHourlyData)drawHourly(lastHourlyData);}};
  }
  let instance=null;
  function boot(){
    const root=document.getElementById('fsEnergy');
    if(!root)return;
    if(instance && instance.root===root)return;
    instance?.controller.destroy();
    const controller=init(root);
    if(controller)instance={root,controller};
  }
  function setProduction(values, clearValues, solarSettings){
    boot();
    instance?.controller.setProduction(values, clearValues, solarSettings);
  }
  function reset(){instance?.controller.reset();}
  function destroy(){instance?.controller.destroy();instance=null;}
  function redraw(){instance?.controller.redraw();}
  return {init:boot,setProduction,reset,destroy,redraw};
})();

/* =========================================================
   22. CONTACT
   ========================================================= */

function initSubjectDropdown() {
    return setupDropdown(
        byId('subject-dropdown'),
        byId('subject')
    );
}

function setupContactForm() {
    const version = pageVersion;

    const form =
        elements.contactForm;

    if (!form) return;

    const subjectController =
        initSubjectDropdown();

    form.addEventListener('reset', () => {
        window.setTimeout(() => {
            if (version !== pageVersion) {
                return;
            }

            const display =
                byId('subject-dropdown')
                    ?.querySelector('[role="combobox"]');

            if (
                display &&
                !byId('subject')?.value
            ) {
                display.textContent =
                    'Sélectionnez un sujet';
            }

            subjectController?.sync();
            subjectController?.close();
        }, 0);
    });

    form.addEventListener(
        'submit',
        async event => {
            event.preventDefault();

            const name =
                byId('name')?.value.trim();

            const email =
                byId('email')?.value.trim();

            const subject =
                byId('subject')?.value;

            const message =
                byId('message')?.value.trim();

            if (
                !name ||
                !email ||
                !subject ||
                !message
            ) {
                showError(
                    'Veuillez remplir tous les champs obligatoires.'
                );

                return;
            }

            const button =
                event.submitter;

            if (button) {
                button.disabled = true;
            }

            try {
                const response = await fetch(
                    apiUrl('/api/contact'),
                    {
                        method: 'POST',

                        signal:
                            pageAbortController?.signal,

                        headers: {
                            'Content-Type':
                                'application/json'
                        },

                        body: JSON.stringify({
                            name,
                            email,
                            subject,
                            message
                        })
                    }
                );

                if (!response.ok) {
                    throw new Error(
                        `HTTP ${response.status}`
                    );
                }

                if (version !== pageVersion) {
                    return;
                }

                form.reset();

                showError(
                    'Message envoyé avec succès ! Nous vous répondrons rapidement.'
                );
            } catch (error) {
                if (
                    version !== pageVersion ||
                    error.name === 'AbortError'
                ) {
                    return;
                }

                console.error(
                    'Envoi du formulaire :',
                    error
                );

                showError(
                    'Impossible d’envoyer le message. Veuillez réessayer.'
                );
            } finally {
                if (button) {
                    button.disabled = false;
                }
            }
        }
    );
}

/* =========================================================
   23. NETTOYAGE DES PAGES
   ========================================================= */

function cleanupCurrentPage() {
    FrenchSunEnergy.destroy();
    pageVersion++;
    explorerAnnualRequestVersion++;
    explorerMonthlyRequestVersion++;

    pageAbortController?.abort();
    pageAbortController = null;

    calculatorCommuneSearch?.cancel();
    explorerCommuneSearch?.cancel();

    addressSearchVersion++;
    legendRequestVersion++;

    pageObservers.forEach(observer => {
        observer.disconnect();
    });

    pageObservers.clear();

    explorerResizeObserver?.disconnect();
    explorerResizeObserver = null;

    if (typeof Chart !== 'undefined') {
        byId('page-content')
            ?.querySelectorAll('canvas')
            .forEach(canvas => {
                Chart.getChart(canvas)?.destroy();
            });
    }

    addressMarker?.remove();
    addressMarker = null;

    const oldMap = map;
    const oldCalculatorMap = calculatorMap;

    map = null;
    calculatorMap = null;

    oldMap?.remove();
    oldCalculatorMap?.remove();

    dismissibleDropdowns.clear();
    calculatorDropdownControllers.clear();

    calculatorCommuneSearch = null;
    explorerCommuneSearch = null;

    selectedCommune = null;
    selectedExplorerCommune = null;

    explorerStyleReady = false;
    appliedExplorerSelection = '';
    currentLegendProduct = null;

    window.monthlyChart = null;
}

/* =========================================================
   24. CHARGEMENT DYNAMIQUE DES PAGES
   ========================================================= */

function getRequestedRoute() {
    const route =
        window.location.hash.slice(1);

    if (Object.hasOwn(PAGE_ROUTES, route)) {
        return route;
    }

    return (
        currentRoute ||
        FRENCHSUN_CONFIG.DEFAULT_PAGE ||
        'accueil'
    );
}

function preparePageFragment(html) {
    const template =
        document.createElement('template');

    /*
       Les fragments HTML sont des fichiers de confiance
       appartenant au projet.
    */
    template.innerHTML = html;

    if (
        /<(?:!doctype|html|head|body)\b/i.test(html) ||
        template.content.querySelector(
            'script, header, #page-content, #theme-toggle, #error-modal'
        )
    ) {
        throw new Error(
            'Le fichier doit contenir uniquement le contenu de la page et son footer, sans header ni scripts.'
        );
    }

    if (
        !template.content.querySelector('main')
    ) {
        throw new Error(
            'Le contenu chargé ne contient aucune balise main.'
        );
    }

    return template.content;
}

async function initializeCurrentPage() {
    switch (getCurrentPage()) {
        case 'home':
            await initAccueilPage();
            break;

        case 'calculator':
            initCalculatorPage();
            break;

        case 'explorer':
            initExplorerPage();
            break;

        case 'contact':
            setupContactForm();
            break;

        case 'blog':
            break;
    }
}

async function loadRoute(route) {
    if (!Object.hasOwn(PAGE_ROUTES, route)) {
        return;
    }

    const container =
        byId('page-content');

    if (!container) return;

    const version =
        ++navigationVersion;

    navigationAbortController?.abort();

    navigationAbortController =
        new AbortController();

    if (route === currentRoute) {
        container.setAttribute(
            'aria-busy',
            'false'
        );

        elements.globalLoading
            ?.classList.add('hidden');

        closeMobileMenu();
        return;
    }

    container.setAttribute(
        'aria-busy',
        'true'
    );

    elements.globalLoading
        ?.classList.remove('hidden');

    closeMobileMenu();
    hideError();

    const definition =
        PAGE_ROUTES[route];

    let inserted = false;

    try {
        const directory = new URL(
            FRENCHSUN_CONFIG.PAGES_DIRECTORY ||
                './pages/',
            document.baseURI
        );

        const url = new URL(
            definition.file,
            directory
        );

        const response = await fetch(
            url.href,
            {
                signal:
                    navigationAbortController.signal
            }
        );

        if (!response.ok) {
            throw new Error(
                `HTTP ${response.status} — ${url.pathname}`
            );
        }

        const html =
            await response.text();

        if (version !== navigationVersion) {
            return;
        }

        const fragment =
            preparePageFragment(html);

        cleanupCurrentPage();

        pageAbortController =
            new AbortController();

        container.replaceChildren(fragment);

        inserted = true;
        currentRoute = route;
        currentPageKey = definition.key;

        document.body.classList.remove(
            ...Object.values(PAGE_ROUTES).map(
                page => page.bodyClass
            )
        );

        document.body.classList.add(
            definition.bodyClass
        );

        document.title =
            definition.title;

        collectElements();
        highlightActiveNavLink();

        const desiredHash =
            `#${route}`;

        if (
            window.location.hash !== desiredHash
        ) {
            history.replaceState(
                null,
                '',
                desiredHash
            );
        }

        window.scrollTo({
            top: 0,
            behavior: 'instant'
        });

        await initializeCurrentPage();

        if (version !== navigationVersion) {
            return;
        }

        requestAnimationFrame(() => {
            if (version !== navigationVersion) {
                return;
            }

            map?.resize();
            calculatorMap?.resize();
        });
    } catch (error) {
        if (
            version !== navigationVersion ||
            error.name === 'AbortError'
        ) {
            return;
        }

        console.error(
            'Navigation FrenchSun :',
            error
        );

        if (!inserted && currentRoute) {
            history.replaceState(
                null,
                '',
                `#${currentRoute}`
            );
        }

        showError(
            inserted
                ? 'La page est chargée, mais son initialisation a échoué. Consultez la console.'
                : `Impossible de charger ${definition.file} : ${error.message}`
        );
    } finally {
        if (version === navigationVersion) {
            container.setAttribute(
                'aria-busy',
                'false'
            );

            elements.globalLoading
                ?.classList.add('hidden');
        }
    }
}

/* =========================================================
   25. LIENS DE NAVIGATION
   ========================================================= */

function setupPageNavigation() {
    document.addEventListener('click', event => {
        if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }

        const link =
            event.target.closest?.('a[href]');

        if (
            !link ||
            link.hasAttribute('download') ||
            (
                link.target &&
                link.target !== '_self'
            )
        ) {
            return;
        }

        const href =
            link.getAttribute('href');

        /*
           Les liens provisoires ne doivent pas
           provoquer un retour vers l’accueil.
        */
        if (href === '#') {
            event.preventDefault();
            return;
        }

        let route =
            link.dataset.page;

        if (
            !route &&
            href?.startsWith('#')
        ) {
            route = href.slice(1);
        }

        if (!route) {
            const url = new URL(
                href,
                document.baseURI
            );

            const legacy = {
                'index.html': 'accueil',
                'accueil.html': 'accueil',
                'calculateur.html': 'calculateur',
                'explorer.html': 'explorer',
                'blog.html': 'blog',
                'contact.html': 'contact'
            };

            if (
                url.origin === window.location.origin
            ) {
                route = legacy[
                    url.pathname.split('/').pop()
                ];
            }
        }

        if (
            !Object.hasOwn(PAGE_ROUTES, route)
        ) {
            return;
        }

        event.preventDefault();
        closeMobileMenu();

        if (
            window.location.hash === `#${route}`
        ) {
            loadRoute(route);
        } else {
            window.location.hash = route;
        }
    });

    window.addEventListener('hashchange', () => {
        loadRoute(
            getRequestedRoute()
        );
    });
}

/* =========================================================
   26. INITIALISATION GÉNÉRALE
   ========================================================= */

function initApplication() {
    collectElements();

    if (
        !FRENCHSUN_CONFIG ||
        !byId('page-content')
    ) {
        elements.globalLoading
            ?.classList.add('hidden');

        showError(
            'Chargez config.js avant script.js et utilisez le nouvel index.html avec #page-content.'
        );

        return;
    }

    initTheme();
    setupCommonEventListeners();
    setupPageNavigation();

    if (
        window.location.protocol === 'file:'
    ) {
        byId('page-content').setAttribute(
            'aria-busy',
            'false'
        );

        elements.globalLoading
            ?.classList.add('hidden');

        showError(
            'La navigation charge des fichiers HTML : ouvrez index.html avec un serveur HTTP local, par exemple Live Server.'
        );

        return;
    }

    loadRoute(
        getRequestedRoute()
    );
}

if (
    document.readyState === 'loading'
) {
    document.addEventListener(
        'DOMContentLoaded',
        initApplication,
        { once: true }
    );
} else {
    initApplication();
}