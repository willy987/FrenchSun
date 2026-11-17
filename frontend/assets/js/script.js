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
   2. DÉFINITIONS DES GRAPHIQUES
   ========================================================= */

const CHART_DEFINITIONS = [
    {
        key: 'solarPotential',
        field: 'rss',
        type: 'bar',
        label: 'Irradiance globale',
        color: '#2ecc71',
        border: '#27ae60',
        yMin: 0,
        yMax: 200,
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
        yMin: 0,
        yMax: 31,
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
        yMin: -10,
        yMax: 40,
        unitLabel: 'Température (°C)',
        tooltipSuffix: ' °C'
    },
    {
        key: 'evolution',
        canvasId: 'productionChart',
        field: 'evo',
        type: 'line',
        label: 'Évolution annuelle',
        color: '#3498db',
        border: '#3498db',
        yMin: -5,
        yMax: 5,
        unitLabel: 'Évolution (%)',
        tooltipSuffix: ' %',
        stepSize: 1
    }
];

const EXPLORER_CHART_PRODUCTS = {
    GHI: {
        key: 'solarPotential',
        title: "Évolution de l'énergie solaire dans la commune",
        monthlyTitle:
            "Moyennes mensuelles de l'énergie solaire dans la commune"
    },
    Ensol: {
        key: 'sunshine',
        title: "Évolution de l'ensoleillement dans la commune",
        monthlyTitle:
            "Moyennes mensuelles de l'ensoleillement dans la commune"
    },
    temp: {
        key: 'temperature',
        title: 'Évolution de la température dans la commune',
        monthlyTitle:
            'Moyennes mensuelles de la température dans la commune'
    }
};

const EXPLORER_CHART_YEARS = {
    GHI: Array.from(
        { length: 9 },
        (_, index) => 2018 + index
    ),
    Ensol: Array.from(
        { length: 9 },
        (_, index) => 2018 + index
    ),
    temp: Array.from(
        { length: 27 },
        (_, index) => 2000 + index
    )
};

/* =========================================================
   3. ÉTAT DE L’APPLICATION
   ========================================================= */

let elements = {};
let currentRoute = null;
let currentPageKey = 'other';
let pageVersion = 0;
let navigationVersion = 0;
let pageAbortController = null;
let navigationAbortController = null;
const pageObservers = new Set();

const PAGE_ROUTES = Object.freeze({
    accueil: { file: 'accueil.html', key: 'home', bodyClass: 'page-home', title: 'FrenchSun — Potentiel solaire en France' },
    calculateur: { file: 'calculateur.html', key: 'calculator', bodyClass: 'page-calculateur', title: 'Calculateur solaire — FrenchSun' },
    explorer: { file: 'explorer.html', key: 'explorer', bodyClass: 'page-explorer', title: 'Explorer les données — FrenchSun' },
    blog: { file: 'blog.html', key: 'blog', bodyClass: 'page-blog', title: 'Blog — FrenchSun' },
    contact: { file: 'contact.html', key: 'contact', bodyClass: 'page-contact', title: 'Contact — FrenchSun' }
});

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

const legendCache = new Map();
const dismissibleDropdowns = new Map();
const calculatorDropdownControllers = new Map();

const EXPLORER_MAIN_SOURCE = 'explorer-data-source';
const EXPLORER_MAIN_LAYER = 'explorer-data-layer';

const EXPLORER_LABEL_SOURCE = 'explorer-label-source';
const EXPLORER_LABEL_LAYER = 'explorer-label-layer';

const DEPARTEMENT_SOURCE = 'departement-wms-source';
const DEPARTEMENT_LAYER = 'departement-wms-layer';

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
            if (version === pageVersion) callback(...args);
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
    const base = FRENCHSUN_CONFIG.API_BASE_URL.replace(/\/+$/, '');
    const url = new URL(`${base}${path}`, window.location.href);

    Object.entries(parameters).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
            url.searchParams.set(key, String(value));
        }
    });

    return url.href;
}

async function fetchJson(url, options = {}) {
    const signal = options.signal || pageAbortController?.signal;
    const response = await fetch(url, { ...options, signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (signal?.aborted) throw new DOMException('Requête annulée.', 'AbortError');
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
        newCalculation: byId('newCalculation'),

        contactForm: byId('contactForm')
    };
}

/* =========================================================
   5. THÈME
   ========================================================= */

function initTheme() {
    let savedTheme = null;

    try {
        savedTheme = localStorage.getItem('frenchsun-theme');
    } catch (error) {
        console.warn('Préférence de thème indisponible.', error);
    }

    currentTheme = ['light', 'dark'].includes(savedTheme)
        ? savedTheme
        : FRENCHSUN_CONFIG.ENABLE_DARK_THEME
            ? 'dark'
            : 'light';

    document.body.dataset.theme = currentTheme;
    updateThemeToggleIcon();
}

function updateThemeToggleIcon() {
    const button = elements.themeToggle;
    const icon = button?.querySelector('i');

    if (!button || !icon) return;

    icon.className = currentTheme === 'dark'
        ? 'fas fa-sun'
        : 'fas fa-moon';

    button.setAttribute(
        'aria-label',
        currentTheme === 'dark'
            ? 'Basculer en mode clair'
            : 'Basculer en mode sombre'
    );
}

function toggleTheme() {
    currentTheme = currentTheme === 'light' ? 'dark' : 'light';
    document.body.dataset.theme = currentTheme;

    try {
        localStorage.setItem('frenchsun-theme', currentTheme);
    } catch (error) {
        console.warn('Enregistrement du thème indisponible.', error);
    }

    updateThemeToggleIcon();

    if (getCurrentPage() === 'explorer') {
        updateExplorerChart();
    }

    if (getCurrentPage() === 'calculator' && typeof Chart !== 'undefined') {
        const canvas = byId('calculatorChart');
        const chart = canvas ? Chart.getChart(canvas) : null;
        if (chart) {
            const { textColor, gridColor } = getChartColors();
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
   6. NAVIGATION ET MESSAGES
   ========================================================= */

function highlightActiveNavLink() {
    document.querySelectorAll('.desktop-nav a, .mobile-nav a').forEach(link => {
        const active = link.dataset.page === currentRoute;
        link.classList.toggle('active', active);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
}

function closeMobileMenu() {
    elements.hamburgerBtn?.classList.remove('active');
    elements.mobileNav?.classList.remove('active');
    elements.hamburgerBtn?.setAttribute('aria-expanded', 'false');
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
    elements.errorModal.setAttribute('aria-hidden', 'false');
    elements.errorClose.focus();
}

function hideError() {
    elements.errorModal?.classList.remove('visible');
    elements.errorModal?.setAttribute('aria-hidden', 'true');

    previousModalFocus?.focus?.();
    previousModalFocus = null;
}

function setupCommonEventListeners() {
    highlightActiveNavLink();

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

    elements.themeToggle?.addEventListener('click', toggleTheme);
    elements.errorClose?.addEventListener('click', hideError);

    elements.errorModal?.addEventListener('click', event => {
        if (event.target === elements.errorModal) {
            hideError();
        }
    });

    document.addEventListener('click', event => {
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

        if (elements.errorModal?.classList.contains('visible')) {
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

function setupDropdown(wrapper, input, onChange = () => {}) {
    const display = wrapper?.querySelector('[role="combobox"]');
    const results = wrapper?.querySelector('[role="listbox"]');

    if (!wrapper || !input || !display || !results) {
        return null;
    }

    const options = [
        ...results.querySelectorAll('[role="option"]')
    ];

    const arrow = wrapper.querySelector('.dropdown-arrow i');

    options.forEach(option => {
        option.tabIndex = 0;
    });

    function setOpen(open) {
        results.style.display = open ? 'block' : 'none';
        display.setAttribute('aria-expanded', String(open));

        if (arrow) {
            arrow.classList.toggle('fa-chevron-down', !open);
            arrow.classList.toggle('fa-chevron-up', open);
        }
    }

    function sync() {
        options.forEach(option => {
            const selected = option.dataset.value === input.value;

            option.setAttribute('aria-selected', String(selected));

            if (selected) {
                display.textContent = option.textContent.trim();
            }
        });
    }

    function choose(option) {
        const previousValue = input.value;

        input.value = option.dataset.value || '';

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
            !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)
        ) {
            return;
        }

        event.preventDefault();
        setOpen(true);

        const selected = options.find(
            option => option.dataset.value === input.value
        );

        (selected || options[0])?.focus();
    });

    options.forEach((option, index) => {
        option.addEventListener('click', () => choose(option));

        option.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                choose(option);
                return;
            }

            if (
                event.key === 'ArrowDown' ||
                event.key === 'ArrowUp'
            ) {
                event.preventDefault();

                const direction = event.key === 'ArrowDown' ? 1 : -1;
                const next =
                    (index + direction + options.length) % options.length;

                options[next]?.focus();
            }

            if (event.key === 'Escape') {
                setOpen(false);
                display.focus();
            }
        });
    });

    registerDismissible(wrapper, () => setOpen(false));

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
    const option = document.createElement('div');

    option.textContent = label;
    option.tabIndex = 0;
    option.setAttribute('role', 'option');

    option.addEventListener('click', onSelect);

    option.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onSelect();
        }
    });

    return option;
}

/*
   API commune à Explorer et au calculateur :
   /api/communes?q=...
*/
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

    if (!input || !results || !container) {
        return null;
    }

    let searchVersion = 0;

    function closeResults() {
        results.style.display = 'none';
        input.setAttribute('aria-expanded', 'false');
    }

    function cancel() {
        searchVersion++;
        closeResults();
    }

    function selectCommune(commune) {
        searchVersion++;

        input.value = `${commune.nom_com} (${commune.nom_dep})`;

        closeResults();
        input.focus();
        onSelect({ ...commune });
    }

    const search = debounce(async (query, version) => {
        if (query.length < 2 || version !== searchVersion) {
            return;
        }

        try {
            const response = await fetchJson(
                apiUrl('/api/communes', { q: query })
            );

            if (version !== searchVersion) return;

            const communes = response.data || response;

            results.replaceChildren();

            if (!Array.isArray(communes)) {
                closeResults();
                return;
            }

            communes.slice(0, 10).forEach(commune => {
                const label =
                    `${commune.nom_com} (${commune.nom_dep})`;

                const option = createSearchOption(
                    label,
                    () => selectCommune(commune)
                );

                option.setAttribute('aria-selected', 'false');

                option.addEventListener('keydown', event => {
                    const options = [
                        ...results.querySelectorAll('[role="option"]')
                    ];

                    const index = options.indexOf(option);

                    if (event.key === 'ArrowDown') {
                        event.preventDefault();

                        options[
                            (index + 1) % options.length
                        ]?.focus();
                    }

                    if (event.key === 'ArrowUp') {
                        event.preventDefault();

                        if (index === 0) {
                            input.focus();
                        } else {
                            options[index - 1]?.focus();
                        }
                    }

                    if (event.key === 'Escape') {
                        cancel();
                        input.focus();
                    }
                });

                results.appendChild(option);
            });

            const visible = communes.length > 0;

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

    input.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown') {
            const firstOption =
                results.querySelector('[role="option"]');

            if (firstOption) {
                event.preventDefault();
                firstOption.focus();
            }
        }

        if (event.key === 'Escape') {
            cancel();
        }
    });

    registerDismissible(container, cancel);

    return {
        cancel,
        close: closeResults
    };
}

/* =========================================================
   9. COMPTEURS ET ACCUEIL
   ========================================================= */

function animateCounter(element) {
    const version = pageVersion;
    const target = Number(element.dataset.target) || 0;

    const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
    ).matches;

    if (reducedMotion) {
        element.textContent = Number.isInteger(target)
            ? String(target)
            : target.toFixed(1);

        return;
    }

    const start = performance.now();

    function update(now) {
        if (version !== pageVersion || !element.isConnected) return;
        const progress = Math.min((now - start) / 2000, 1);
        const eased = 1 - Math.pow(1 - progress, 4);
        const value = target * eased;

        element.textContent = Number.isInteger(target)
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

    const observer = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (!entry.isIntersecting) return;

            animateCounter(entry.target);
            observer.unobserve(entry.target);
        });
    }, {
        threshold: 0.5
    });

    pageObservers.add(observer);
    counters.forEach(counter => observer.observe(counter));
}

async function loadFranceStats() {
    const version = pageVersion;
    try {
        const response = await fetchJson(apiUrl('/api/france'));

        if (!response.success || !response.data) {
            throw new Error('Statistiques indisponibles.');
        }

        if (version !== pageVersion) return;
        const stats = response.data;

        const values = {
            'Irradiation globale':
                stats['Irradiation globale (kWh/m²/an)'],

            'Irradiance par temps clair':
                stats['Irradiance par temps clair (kWh/m²/jour)'],

            'Évolution depuis 2017':
                stats['Evolution depuis 2017 (%)'],

            'Evolution depuis 2017':
                stats['Evolution depuis 2017 (%)']
        };

        document.querySelectorAll(
            '.stat-number.counter'
        ).forEach(counter => {
            const label = counter
                .closest('.stat-card')
                ?.querySelector('.stat-label')
                ?.textContent || '';

            const key = Object.keys(values).find(
                name => label.includes(name)
            );

            counter.dataset.target = String(
                key ? Number(values[key]) || 0 : 0
            );
        });
    } catch (error) {
        console.error('Erreur statistiques France :', error);
    }
}

async function initAccueilPage() {
    const version = pageVersion;
    await loadFranceStats();
    if (version === pageVersion) initCounters();
}

/* =========================================================
   10. GRAPHIQUES : OPTIONS PARTAGÉES
   ========================================================= */

function getChartColors() {
    const styles = getComputedStyle(document.body);

    return {
        textColor:
            styles.getPropertyValue('--chart-text-color').trim()
            || '#555',

        gridColor:
            styles.getPropertyValue('--chart-grid-color').trim()
            || '#ddd'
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
                callbacks: {
                    label: context =>
                        `${context.dataset.label}: ${context.raw}${tooltipSuffix}`
                }
            }
        },

        scales: {
            y: {
                beginAtZero: yMin === undefined,
                min: yMin,
                max: yMax,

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
    const line = definition.type === 'line';

    return {
        label: definition.label,
        data: values,

        backgroundColor: line
            ? `${definition.color}1a`
            : definition.color,

        borderColor: definition.border || definition.color,
        borderWidth: line ? 2 : 1,

        fill: line,
        tension: line ? 0.4 : undefined,
        pointRadius: line ? 4 : undefined,
        pointBackgroundColor: line ? definition.color : undefined,
        pointBorderColor: line ? '#fff' : undefined,
        pointBorderWidth: line ? 2 : undefined
    };
}

function renderChart(canvasId, definition, chartData) {
    const canvas = byId(canvasId);

    if (!canvas || typeof Chart === 'undefined') {
        return null;
    }

    const dataset = createChartDataset(
        definition,
        chartData.data
    );

    const options = buildChartOptions({
        ...getChartColors(),
        yMin: chartData.yMin ?? definition.yMin,
        yMax: chartData.yMax ?? definition.yMax,
        unitLabel: definition.unitLabel,
        tooltipSuffix: definition.tooltipSuffix,
        stepSize: definition.stepSize,
        xAutoSkip: chartData.xAutoSkip ?? true
    });

    const existingChart = Chart.getChart(canvas);

    if (
        existingChart &&
        existingChart.config.type === definition.type
    ) {
        existingChart.data.labels = chartData.labels;
        existingChart.data.datasets = [dataset];
        existingChart.options = options;
        existingChart.update();

        return existingChart;
    }

    existingChart?.destroy();

    return new Chart(canvas.getContext('2d'), {
        type: definition.type,
        data: {
            labels: chartData.labels,
            datasets: [dataset]
        },
        options
    });
}

/* =========================================================
   11. EXPLORER : INITIALISATION
   ========================================================= */

function initExplorerPage() {
    byId('explorerChart')
        ?.closest('.explorer-chart')
        ?.classList.add('hidden');

    setupMapLegendEvents();
    updateLegend();

    setupDropdown(
        byId('product-dropdown'),
        byId('product'),
        refreshExplorerLayers
    );

    setupExplorerCommuneSearch();

    initPeriodPicker();
    updateExplorerChart();
    initMap();
}

function initPeriodPicker() {
    const slider = byId('years-slider');

    if (!slider) return;

    function sync() {
        const month = Number(slider.value);
        const fill = document.querySelector('.month-fill');

        if (fill) {
            fill.style.width = `${((month - 1) / 11) * 100}%`;
        }

        document.querySelectorAll(
            '.month-step'
        ).forEach((step, index) => {
            step.classList.toggle('active', index === month - 1);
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
    const product = byId('product')?.value;
    const month = Number(byId('years-slider')?.value);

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
        period: String(month).padStart(2, '0')
    };
}

function getExplorerLayerName(product, period) {
    const definition = EXPLORER_PRODUCTS[product];

    if (!definition) {
        throw new Error('Produit cartographique inconnu.');
    }

    return `FrenchSun:${definition.rasterPrefix}_WGS84_${period}`;
}

function getExplorerLabelLayerName(product, period) {
    const definition = EXPLORER_PRODUCTS[product];

    if (!definition) {
        throw new Error('Produit cartographique inconnu.');
    }

    return `FrenchSun:${definition.labelPrefix}_LABEL_${period}`;
}

/* =========================================================
   12. EXPLORER : RECHERCHE DE COMMUNE
   ========================================================= */

function setupExplorerCommuneSearch() {
    const input = byId('explorer-commune-input');
    const clearButton = byId('explorer-commune-clear');
    const results = byId('explorer-commune-results');

    if (!input) return;

    function updateClearButton() {
        if (clearButton) {
            clearButton.hidden = input.value.length === 0;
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
        input.setAttribute('aria-expanded', 'false');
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
   13. EXPLORER : GRAPHIQUES ANNUEL ET MENSUEL
   ========================================================= */

function getExplorerChartProduct() {
    return byId('product')?.value || '';
}

function hasExplorerMapProduct() {
    return Boolean(
        EXPLORER_PRODUCTS[getExplorerChartProduct()]
    );
}

function updateExplorerChartTitle() {
    const product = getExplorerChartProduct();
    const settings = EXPLORER_CHART_PRODUCTS[product];
    const month = Number(byId('years-slider')?.value || 1);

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

function renderExplorerChart() {
    const canvas = byId('explorerChart');

    if (!canvas) return;

    const block = canvas.closest('.explorer-chart');
    const wrapper = canvas.closest('.chart-wrapper');

    const product = getExplorerChartProduct();
    const settings = EXPLORER_CHART_PRODUCTS[product];
    const visible = hasExplorerMapProduct() && Boolean(settings);

    block?.classList.toggle('hidden', !visible);
    wrapper?.classList.toggle('hidden', !visible);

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

    /*
       Les champs annuels de l’API restent à identifier.
       Les champs mensuels ne sont pas associés aux années.
    */
    const annualValues = Array(years.length).fill(null);

    renderChart('explorerChart', definition, {
        labels: years,
        data: annualValues,
        yMin: definition.yMin,
        yMax: definition.yMax,
        xAutoSkip: false
    });
}

function renderExplorerMonthlyChart() {
    const canvas = byId('explorerMonthlyChart');

    if (!canvas || typeof Chart === 'undefined') return;

    const product = getExplorerChartProduct();
    const settings = EXPLORER_CHART_PRODUCTS[product];

    if (!settings) {
        Chart.getChart(canvas)?.destroy();
        return;
    }

    setText(
        'explorer-monthly-chart-title',
        settings.monthlyTitle
    );

    const definition = CHART_DEFINITIONS.find(
        chart => chart.key === settings.key
    );

    if (!definition) return;

    const monthlyValues = Array.from(
        { length: 12 },
        (_, index) => {
            const monthCode = String(index + 1).padStart(2, '0');

            return dataNumber(
                selectedExplorerCommune?.[
                    `${definition.field}_${monthCode}`
                ]
            );
        }
    );

    renderChart('explorerMonthlyChart', definition, {
        labels: [
            'Jan', 'Fév', 'Mars', 'Avr', 'Mai', 'Juin',
            'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'
        ],
        data: monthlyValues,
        yMin: definition.yMin,
        yMax: definition.yMax,
        xAutoSkip: false
    });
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
    const container = byId('explorer-map');

    if (!container) return;

    if (typeof mapboxgl === 'undefined') {
        showError(
            'La bibliothèque Mapbox n’a pas pu être chargée.'
        );

        elements.mapSkeleton?.classList.add('hidden');
        return;
    }

    mapboxgl.accessToken = FRENCHSUN_CONFIG.MAPBOX_TOKEN;

    map = new mapboxgl.Map({
        container,
        style: 'mapbox://styles/wlafarge/cmqgt6d1o002b01r5618s7dyf',
        center: [2.3522, 46.6034],
        zoom: 5,
        minZoom: 5,
        maxZoom: 9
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

        loadDepartementLayer();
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
        if (map === instance) handleMapError(event);
    });

    const parent = byId('heatmap-container');

    if (parent && 'ResizeObserver' in window) {
        explorerResizeObserver = new ResizeObserver(() => {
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

function addRasterLayer(layerName, sourceId, layerId) {
    removeRasterLayer(layerId, sourceId);

    map.addSource(sourceId, {
        type: 'raster',
        tiles: [buildWmsTileUrl(layerName)],
        tileSize: 256
    });

    map.addLayer({
        id: layerId,
        type: 'raster',
        source: sourceId,
        paint: {
            'raster-opacity': 1,
            'raster-fade-duration': 0
        }
    });
}

function loadGhiLayer(layerName) {
    if (!map || !explorerStyleReady) return;

    addRasterLayer(
        layerName,
        EXPLORER_MAIN_SOURCE,
        EXPLORER_MAIN_LAYER
    );
}

function loadGhiLabelLayer(layerName) {
    if (!map || !explorerStyleReady) return;

    addRasterLayer(
        layerName,
        EXPLORER_LABEL_SOURCE,
        EXPLORER_LABEL_LAYER
    );
}

function loadDepartementLayer() {
    if (!map || !explorerStyleReady) return;

    addRasterLayer(
        'FrenchSun:DEPARTEMENT',
        DEPARTEMENT_SOURCE,
        DEPARTEMENT_LAYER
    );

    orderExplorerLayers();
}

function orderExplorerLayers() {
    if (!map || !explorerStyleReady) return;

    /*
       Ordre du bas vers le haut :
       fond Mapbox, données raster, départements, labels.
    */
    if (map.getLayer(DEPARTEMENT_LAYER)) {
        map.moveLayer(DEPARTEMENT_LAYER);
    }

    if (map.getLayer(EXPLORER_LABEL_LAYER)) {
        map.moveLayer(EXPLORER_LABEL_LAYER);
    }
}

function refreshExplorerLayers() {
    updateExplorerChart();

    const selection = getExplorerSelection();

    if (!selection) {
        if (currentLegendProduct !== null) {
            currentLegendProduct = null;
            updateLegend();
        }

        return;
    }

    const { product, period, month } = selection;

    /*
       La palette est rechargée uniquement
       au changement de donnée.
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

    const selectionKey = `${product}:${period}`;

    if (selectionKey === appliedExplorerSelection) return;

    elements.mapLoading?.classList.remove('hidden');

    try {
        removeRasterLayer(
            EXPLORER_LABEL_LAYER,
            EXPLORER_LABEL_SOURCE
        );

        loadGhiLayer(
            getExplorerLayerName(product, period)
        );

        loadGhiLabelLayer(
            getExplorerLabelLayerName(product, period)
        );

        orderExplorerLayers();
        appliedExplorerSelection = selectionKey;
    } catch (error) {
        appliedExplorerSelection = '';
        elements.mapLoading?.classList.add('hidden');

        console.error('Erreur de chargement des couches :', error);

        showError(
            'Impossible d’ajouter les couches cartographiques. Vérifiez GeoServer et les noms des couches.'
        );
    }
}

/* =========================================================
   16. LÉGENDE : STRUCTURE ET VALEURS
   ========================================================= */

function ensureEnsolLegendBar() {
    const scale = byId('period-legend-scale');

    if (!scale || byId('ensol-legend-bar')) return;

    const bar = document.createElement('div');

    bar.id = 'ensol-legend-bar';
    bar.className = 'legend-bar';
    bar.setAttribute('aria-hidden', 'true');

    scale.appendChild(bar);
}

function setupMapLegendEvents() {
    ensureEnsolLegendBar();

    const legend = byId('period-legend');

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

function renderLegendValues(values, min = null, max = null) {
    const container = byId('period-legend-labels');

    if (!container) return;

    container.replaceChildren();

    const positioned =
        Number.isFinite(min) &&
        Number.isFinite(max) &&
        max > min;

    container.style.display = positioned ? 'block' : 'grid';
    container.style.position = positioned ? 'relative' : '';
    container.style.height = positioned ? '16px' : '';

    values.forEach(value => {
        if (positioned && (value < min || value > max)) {
            return;
        }

        const span = document.createElement('span');
        span.textContent = String(value);

        if (positioned) {
            const position = (value - min) / (max - min) * 100;

            span.style.position = 'absolute';
            span.style.left = `${position}%`;
            span.style.bottom = '0';

            span.style.transform = position === 0
                ? 'none'
                : position === 100
                    ? 'translateX(-100%)'
                    : 'translateX(-50%)';
        }

        container.appendChild(span);
    });
}

function renderClassLegendValues(values, classCount) {
    const container = byId('period-legend-labels');

    if (!container) return false;

    container.replaceChildren();
    container.style.display = 'block';
    container.style.position = 'relative';
    container.style.height = '16px';

    if (values.length !== classCount - 1) return false;

    values.forEach((value, index) => {
        const span = document.createElement('span');

        span.textContent = String(value);
        span.style.position = 'absolute';
        span.style.left = `${(index + 1) / classCount * 100}%`;
        span.style.bottom = '0';
        span.style.transform = 'translateX(-50%)';

        container.appendChild(span);
    });

    return true;
}

function updateLegend(product = null) {
	const legend = byId('period-legend');
    if (legend) {
        legend.classList.toggle(
            'hidden',
            !EXPLORER_PRODUCTS[product]
        );
    }
    ensureEnsolLegendBar();
    hideLegendBars();
    legendRequestVersion++;

    const definition = LEGEND_DEFINITIONS[product];
    const scale = byId('period-legend-scale');

    if (!definition) {
        setText('period-legend-title', 'Légende');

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

    setText('period-legend-title', definition.title);
    setText('legend-status', '');

    if (scale) {
        scale.style.display = '';
    }

    renderLegendValues(definition.values);

    const bar = byId(definition.barId);

    if (bar) {
        bar.style.display = 'block';
        bar.style.backgroundImage = 'none';
    }
}

/* =========================================================
   17. LÉGENDE : COULEURS DU SLD GEOSERVER
   ========================================================= */

function getLegendServiceUrl() {
    if (FRENCHSUN_CONFIG.GEOSERVER_LEGEND_URL) {
        return FRENCHSUN_CONFIG.GEOSERVER_LEGEND_URL;
    }

    return FRENCHSUN_CONFIG.GEOSERVER_URL.replace(
        /\/gwc\/service\/wms(?=\?|$)/i,
        '/wms'
    );
}

function parseSldLegend(xmlText) {
    const xml = new DOMParser().parseFromString(
        xmlText,
        'application/xml'
    );

    function nodes(parent, name) {
        return [...parent.getElementsByTagNameNS('*', name)];
    }

    if (nodes(xml, 'parsererror').length) {
        throw new Error('Le style reçu n’est pas un XML valide.');
    }

    const exception =
        nodes(xml, 'ServiceException')[0] ||
        nodes(xml, 'ExceptionText')[0];

    if (exception) {
        throw new Error(exception.textContent.trim());
    }

    const styles = nodes(xml, 'UserStyle');

    const defaultStyle = styles.find(style => {
        const flag =
            nodes(style, 'IsDefault')[0]?.textContent.trim();

        return flag === '1' || flag === 'true';
    }) || styles[0];

    if (!defaultStyle) {
        throw new Error('Aucun style trouvé dans la réponse.');
    }

    const colorMaps = nodes(defaultStyle, 'ColorMap');

    if (colorMaps.length !== 1) {
        throw new Error(
            'Le style doit contenir une seule palette raster.'
        );
    }

    const colorMap = colorMaps[0];

    const type = (
        colorMap.getAttribute('type') || 'ramp'
    ).toLowerCase();

    const entries = nodes(colorMap, 'ColorMapEntry')
        .map(entry => ({
            color: entry.getAttribute('color'),
            quantity: Number(entry.getAttribute('quantity')),
            opacity: Number(entry.getAttribute('opacity') || '1')
        }))
        .filter(entry =>
            /^#[0-9a-f]{6}$/i.test(entry.color || '') &&
            Number.isFinite(entry.quantity) &&
            Number.isFinite(entry.opacity) &&
            entry.opacity > 0
        )
        .sort((a, b) => a.quantity - b.quantity);

    if (entries.length < 2) {
        throw new Error('La palette du style est incomplète.');
    }

    function cssColor(entry) {
        const opacity = Math.max(0, Math.min(1, entry.opacity));

        const alpha = Math.round(opacity * 255)
            .toString(16)
            .padStart(2, '0');

        return `${entry.color}${alpha}`;
    }

    if (type === 'values' || type === 'intervals') {
        const classCount = entries.length;

        const stops = entries.flatMap((entry, index) => {
            const start = index / classCount * 100;
            const end = (index + 1) / classCount * 100;
            const color = cssColor(entry);

            return [
                `${color} ${start}%`,
                `${color} ${end}%`
            ];
        });

        return {
            type: 'discrete',
            classCount,
            gradient: `linear-gradient(to right, ${stops.join(', ')})`
        };
    }

    if (type === 'ramp') {
        const min = entries[0].quantity;
        const max = entries[entries.length - 1].quantity;

        if (max <= min) {
            throw new Error('Plage de couleurs invalide.');
        }

        const stops = entries.map(entry => {
            const position =
                (entry.quantity - min) / (max - min) * 100;

            return `${cssColor(entry)} ${position}%`;
        });

        return {
            type: 'ramp',
            min,
            max,
            gradient: `linear-gradient(to right, ${stops.join(', ')})`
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

    const cacheKey = url.href;

    if (legendCache.has(cacheKey)) {
        return legendCache.get(cacheKey);
    }

    const response = await fetch(url.href, { signal: pageAbortController?.signal });

    if (!response.ok) {
        throw new Error(`GeoServer : HTTP ${response.status}`);
    }

    const palette = parseSldLegend(await response.text());

    legendCache.set(cacheKey, palette);

    return palette;
}

async function loadGeoServerLegendColors(period, product) {
    const requestVersion = ++legendRequestVersion;

    const definition = LEGEND_DEFINITIONS[product];
    const bar = byId(definition?.barId);

    if (!definition || !bar) return;

    setText('legend-status', '');

    try {
        const palette = await fetchGeoServerLegend(
            getExplorerLayerName(product, period)
        );

        if (
            requestVersion !== legendRequestVersion ||
            product !== currentLegendProduct
        ) {
            return;
        }

        bar.style.backgroundImage = palette.gradient;

        if (!definition.values.length) {
            renderLegendValues([]);

            setText(
                'legend-status',
                'Les valeurs de cette légende restent à définir dans le JavaScript.'
            );

            return;
        }

        if (palette.type === 'discrete') {
            const valid = renderClassLegendValues(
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

        const outsideRange = definition.values.some(
            value => value < palette.min || value > palette.max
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

        console.error('Erreur légende SLD :', error);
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
    const orientation = byId('roofOrientationValue')?.value;
    const inclination = byId('roofInclinationValue')?.value;

    const orientationFactor = ORIENTATION_FACTORS[orientation];
    const inclinationFactor = INCLINATION_FACTORS[inclination];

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
        const wrapper = byId(definition.id);
        const input = byId(`${definition.id}Value`);
        const results = wrapper?.querySelector('[role="listbox"]');

        if (!wrapper || !input || !results) return;

        results.replaceChildren();

        definition.options.forEach(([value, label]) => {
            const option = document.createElement('div');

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
            input.value = definition.defaultValue;
        }

        const controller = setupDropdown(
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
        const input = byId(`${definition.id}Value`);

        if (!input) return;

        input.value = definition.defaultValue;

        const controller = calculatorDropdownControllers.get(
            definition.id
        );

        controller?.sync();
        controller?.close();
    });

    updateCalculatorFactorDisplays();
}

/* =========================================================
   19. CALCULATEUR : COMMUNES ET ADRESSES
   ========================================================= */

function updateCalculatorCommuneClearButton() {
    const input = byId('searchInput');
    const button = byId('clearBtn-commune1');

    if (button) {
        button.hidden = !input || input.value.length === 0;
    }
}

function updateSelectedLocationDisplay() {
    setText(
        'selected-location',
        selectedCommune?.selectedAddress || ''
    );

    setText(
        'statistics-location',
        selectedCommune?.nom_com && selectedCommune?.nom_dep
            ? `${selectedCommune.nom_com} (${selectedCommune.nom_dep})`
            : ''
    );
}

function resetAddressAndMap() {
    addressSearchVersion++;

    const input = byId('address');
    const results = byId('addressResults');

    if (input) {
        input.value = '';
        input.disabled = true;
        input.placeholder = 'Sélectionnez d’abord une commune...';
    }

    if (results) {
        results.replaceChildren();
        results.style.display = 'none';
    }

    addressMarker?.remove();
    addressMarker = null;

    calculatorMap?.flyTo({
        center: [2.3522, 46.6034],
        zoom: 4.5
    });
}

function clearCalculatorCommune() {
    calculatorCommuneSearch?.cancel();

    const input = byId('searchInput');
    const results = byId('communeResults');

    if (input) {
        input.value = '';
        input.setAttribute('aria-expanded', 'false');
    }

    if (results) {
        results.replaceChildren();
        results.style.display = 'none';
    }

    selectedCommune = null;

    resetAddressAndMap();
    updateSelectedLocationDisplay();
    updateCalculatorCommuneClearButton();

    elements.calculatorResults?.classList.add('hidden');
    input?.focus();
}

function setupCommuneSearch() {
    if (!byId('searchInput')) return;

    calculatorCommuneSearch = setupCommuneAutocomplete({
        inputId: 'searchInput',
        resultsId: 'communeResults',

        onInput() {
            selectedCommune = null;

            resetAddressAndMap();
            updateSelectedLocationDisplay();
            updateCalculatorCommuneClearButton();

            elements.calculatorResults?.classList.add('hidden');
        },

        onSelect(commune) {
            resetAddressAndMap();

            selectedCommune = commune;

            const address = byId('address');

            if (address) {
                address.disabled = false;
                address.placeholder = 'Recherchez une adresse...';
            }

            updateSelectedLocationDisplay();
            updateCalculatorCommuneClearButton();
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

    const search = debounce(async (query, version, commune) => {
        if (
            query.length < 2 ||
            !commune ||
            version !== addressSearchVersion
        ) {
            return;
        }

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
                selectedCommune?.code_com !== commune.code_com ||
                selectedCommune?.code_dep !== commune.code_dep
            ) {
                return;
            }

            const addresses = response.data || [];

            results.replaceChildren();

            if (!Array.isArray(addresses)) return;

            addresses.forEach(address => {
                const option = createSearchOption(
                    String(address.adresse),
                    () => {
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

                        centerMapOnAddress(
                            Number(address.lon),
                            Number(address.lat)
                        );

                        results.style.display = 'none';

                        updateSelectedLocationDisplay();
                    }
                );

                results.appendChild(option);
            });

            results.style.display =
                addresses.length ? 'block' : 'none';
        } catch (error) {
            if (version !== addressSearchVersion) return;

            results.style.display = 'none';
            console.error('Recherche d’adresses :', error);
        }
    });

    input.addEventListener('input', () => {
        const version = ++addressSearchVersion;

        results.replaceChildren();
        results.style.display = 'none';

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

        search(
            input.value.trim(),
            version,
            selectedCommune ? { ...selectedCommune } : null
        );
    });

    registerDismissible(input.parentElement, () => {
        addressSearchVersion++;
        results.style.display = 'none';
    });
}

/* =========================================================
   20. CALCULATEUR : CARTE
   ========================================================= */

function initMapbox() {
    if (!byId('calculator-map')) return;

    if (typeof mapboxgl === 'undefined') {
        console.error('Mapbox indisponible pour le calculateur.');
        return;
    }

    mapboxgl.accessToken = FRENCHSUN_CONFIG.MAPBOX_TOKEN;

    calculatorMap = new mapboxgl.Map({
        container: 'calculator-map',
        style: 'mapbox://styles/wlafarge/cm9l5ymw800ww01r30f5g0wrs',
        center: [2.3522, 46.6034],
        zoom: 4.5
    });

    calculatorMap.addControl(
        new mapboxgl.NavigationControl(),
        'top-right'
    );

    calculatorMap.on('click', event => {
        const { lng, lat } = event.lngLat;

        centerMapOnAddress(lng, lat);
    });

    calculatorMap.on('error', event => {
        console.error('Carte du calculateur :', event.error);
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

    addressMarker = new mapboxgl.Marker({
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
   21. CALCULATEUR : ESTIMATIONS
   ========================================================= */

async function getCalculatorGhiData(commune = selectedCommune) {
    if (!commune) return null;

    if (commune.zone && commune.sid) {
        try {
            const response = await fetchJson(
                apiUrl('/api/adresse_ghi', {
                    zone: commune.zone,
                    sid: commune.sid
                })
            );

            if (response.success && response.data) {
                return response.data;
            }
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            console.error('Données GHI de l’adresse :', error);
        }
    }

    if (dataNumber(commune.rss_00) !== null) {
        return commune;
    }

    try {
        const response = await fetchJson(
            apiUrl('/api/communes', {
                q: commune.nom_com
            })
        );

        const communes = response.data || response;

        if (!Array.isArray(communes)) return null;

        return communes.find(candidate =>
            String(candidate.code_com) === String(commune.code_com) &&
            String(candidate.code_dep) === String(commune.code_dep)
        ) || null;
    } catch (error) {
        if (error.name === 'AbortError') throw error;
        console.error('Données GHI de la commune :', error);
        return null;
    }
}

async function calculateSolarPotential() {
    const version = pageVersion;
    const commune = selectedCommune;
    const surfaceArea = numericValue('surfaceArea', 20);
    const panelEfficiency = numericValue('panelEfficiencyValue', 18);
    const shading = numericValue('shadingValue', 0);
    const consumption = numericValue('consumption', 0);
    const electricityPrice = numericValue('electricityPrice', 0.20);

    const orientation = byId('roofOrientationValue')?.value || 'sud';
    const inclination = byId('roofInclinationValue')?.value || '30';

    const orientationFactor = ORIENTATION_FACTORS[orientation] ?? 1;
    const inclinationFactor = INCLINATION_FACTORS[inclination] ?? 1;
    const shadingFactor = 1 - shading / 100;

    const ghiData = await getCalculatorGhiData(commune);
    if (version !== pageVersion || commune !== selectedCommune) return;
    const annualIrradiance = dataNumber(ghiData?.rss_00);

    const baseIrradiance =
        annualIrradiance !== null && annualIrradiance > 0
            ? annualIrradiance
            : DEFAULT_IRRADIANCE;

    /*
       Modèle d’estimation conservé depuis le script initial.
    */
    const panelPower = 0.35;

    const systemPower =
        surfaceArea * panelEfficiency / 100 * panelPower;

    const annualProduction =
        systemPower *
        baseIrradiance *
        orientationFactor *
        inclinationFactor *
        shadingFactor;

    const annualSavings = annualProduction * electricityPrice;
    const co2Saved = annualProduction * 0.05;

    const autonomyRate = consumption > 0
        ? Math.min(annualProduction / consumption * 100, 100)
        : 0;

    elements.calculatorResults?.classList.remove('hidden');

    setText(
        'annualProduction',
        `${Math.round(annualProduction)} kWh/an`
    );

    setText(
        'annualSavings',
        `${Math.round(annualSavings)} €/an`
    );

    setText('co2Saved', `${Math.round(co2Saved)} kg`);
    setText('autonomyRate', `${Math.round(autonomyRate)}%`);

    renderCalculatorChart(
        annualProduction,
        baseIrradiance,
        ghiData
    );

    const counters = document.querySelectorAll(
        '.stats-section .stat-number.counter'
    );

    const values = [
        annualProduction,
        annualSavings,
        co2Saved,
        autonomyRate
    ];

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
    ghiData = null
) {
    if (
        !elements.calculatorChart ||
        typeof Chart === 'undefined'
    ) {
        return;
    }

    const seasonalFactors = [
        0.8, 0.9, 1.2, 1.4, 1.5, 1.6,
        1.7, 1.6, 1.3, 1.0, 0.7, 0.6
    ];

    const monthlyData = ghiData
        ? MONTHS.map((_, index) => {
            const key = String(index + 1).padStart(2, '0');

            return dataNumber(ghiData[`rss_${key}`]);
        })
        : [];

    const validMonthlyData =
        monthlyData.length === 12 &&
        monthlyData.every(value => value !== null && value >= 0) &&
        monthlyData.some(value => value > 0);

    const weights = validMonthlyData
        ? monthlyData
        : seasonalFactors;

    const total = weights.reduce(
        (sum, value) => sum + value,
        0
    );

    const production = weights.map(value =>
        Math.round(annualProduction * value / total)
    );

    window.monthlyChart = renderChart(
        'calculatorChart',
        {
            type: 'bar',
            label: 'Production mensuelle',
            color: '#2ecc71',
            border: '#27ae60',
            yMin: 0,
            unitLabel: 'Production (kWh)',
            tooltipSuffix: ' kWh'
        },
        {
            labels: MONTHS,
            data: production,
            yMin: 0
        }
    );
}

function resetCalculatorForm() {
    calculatorCommuneSearch?.cancel();
    addressSearchVersion++;

    elements.solarCalculatorForm?.reset();
    elements.calculatorResults?.classList.add('hidden');

    selectedCommune = null;

    const input = byId('searchInput');
    const results = byId('communeResults');

    if (input) {
        input.value = '';
        input.setAttribute('aria-expanded', 'false');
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
        const canvas = byId('calculatorChart');

        if (canvas) {
            Chart.getChart(canvas)?.destroy();
        }
    }

    window.monthlyChart = null;
}

function setupCalculatorEventListeners() {
    elements.solarCalculatorForm?.addEventListener(
        'submit',
        async event => {
            event.preventDefault();

            const button = event.submitter;

            if (button) {
                button.disabled = true;
            }

            try {
                await calculateSolarPotential();
            } catch (error) {
                if (error.name === 'AbortError') return;
                console.error('Erreur de calcul :', error);

                showError(
                    'Impossible de terminer le calcul. Veuillez réessayer.'
                );
            } finally {
                if (button) {
                    button.disabled = false;
                }
            }
        }
    );

    byId('resetBtn')?.addEventListener('click', event => {
        event.preventDefault();
        resetCalculatorForm();
    });

    elements.newCalculation?.addEventListener('click', event => {
        event.preventDefault();
        resetCalculatorForm();

        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    });
}

function initCalculatorPage() {
    initCalculatorDropdowns();

    setupCommuneSearch();
    setupAddressSearch();
    setupCalculatorEventListeners();

    initCounters();
    initMapbox();
}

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
    const form = elements.contactForm;

    if (!form) return;

    const subjectController = initSubjectDropdown();

    form.addEventListener('reset', () => {
        window.setTimeout(() => {
            if (version !== pageVersion) return;
            const display = byId('subject-dropdown')
                ?.querySelector('[role="combobox"]');

            if (display && !byId('subject')?.value) {
                display.textContent = 'Sélectionnez un sujet';
            }

            subjectController?.sync();
            subjectController?.close();
        }, 0);
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();

        const name = byId('name')?.value.trim();
        const email = byId('email')?.value.trim();
        const subject = byId('subject')?.value;
        const message = byId('message')?.value.trim();

        if (!name || !email || !subject || !message) {
            showError(
                'Veuillez remplir tous les champs obligatoires.'
            );

            return;
        }

        const button = event.submitter;

        if (button) {
            button.disabled = true;
        }

        try {
            const response = await fetch(apiUrl('/api/contact'), {
                method: 'POST',
                signal: pageAbortController?.signal,
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    name,
                    email,
                    subject,
                    message
                })
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            if (version !== pageVersion) return;
            form.reset();

            showError(
                'Message envoyé avec succès ! Nous vous répondrons rapidement.'
            );
        } catch (error) {
            if (version !== pageVersion || error.name === 'AbortError') return;
            console.error('Envoi du formulaire :', error);

            showError(
                'Impossible d’envoyer le message. Veuillez réessayer.'
            );
        } finally {
            if (button) {
                button.disabled = false;
            }
        }
    });
}

/* =========================================================
   23. INITIALISATION GÉNÉRALE
   ========================================================= */

/* Navigation interne : seul #page-content est remplacé. */
function getRequestedRoute() {
    const route = window.location.hash.slice(1);
    if (Object.hasOwn(PAGE_ROUTES, route)) return route;
    return currentRoute || FRENCHSUN_CONFIG.DEFAULT_PAGE || 'accueil';
}

function cleanupCurrentPage() {
    pageVersion++;
    pageAbortController?.abort();
    pageAbortController = null;
    calculatorCommuneSearch?.cancel();
    explorerCommuneSearch?.cancel();
    addressSearchVersion++;
    legendRequestVersion++;

    pageObservers.forEach(observer => observer.disconnect());
    pageObservers.clear();
    explorerResizeObserver?.disconnect();
    explorerResizeObserver = null;

    if (typeof Chart !== 'undefined') {
        byId('page-content')?.querySelectorAll('canvas').forEach(canvas => {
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

function preparePageFragment(html) {
    const template = document.createElement('template');
    // Ces fichiers HTML font partie du projet et doivent être de confiance.
    template.innerHTML = html;
    if (/<(?:!doctype|html|head|body)\b/i.test(html) ||
        template.content.querySelector('script, header, #page-content, #theme-toggle, #error-modal')) {
        throw new Error('Le fichier doit contenir uniquement le contenu de la page et son footer, sans header ni scripts.');
    }
    if (!template.content.querySelector('main')) {
        throw new Error('Le contenu chargé ne contient aucune balise main.');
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
    if (!Object.hasOwn(PAGE_ROUTES, route)) return;
    const container = byId('page-content');
    if (!container) return;

    const version = ++navigationVersion;
    navigationAbortController?.abort();
    navigationAbortController = new AbortController();

    if (route === currentRoute) {
        container.setAttribute('aria-busy', 'false');
        elements.globalLoading?.classList.add('hidden');
        closeMobileMenu();
        return;
    }

    container.setAttribute('aria-busy', 'true');
    elements.globalLoading?.classList.remove('hidden');
    closeMobileMenu();
    hideError();

    const definition = PAGE_ROUTES[route];
    let inserted = false;

    try {
        const directory = new URL(
            FRENCHSUN_CONFIG.PAGES_DIRECTORY || './pages/',
            document.baseURI
        );
        const url = new URL(definition.file, directory);
        const response = await fetch(url.href, {
            signal: navigationAbortController.signal
        });
        if (!response.ok) throw new Error(`HTTP ${response.status} — ${url.pathname}`);
        const html = await response.text();
        if (version !== navigationVersion) return;
        const fragment = preparePageFragment(html);

        cleanupCurrentPage();
        pageAbortController = new AbortController();
        container.replaceChildren(fragment);
        inserted = true;
        currentRoute = route;
        currentPageKey = definition.key;
        document.body.classList.remove(...Object.values(PAGE_ROUTES).map(page => page.bodyClass));
        document.body.classList.add(definition.bodyClass);
        document.title = definition.title;
        collectElements();
        highlightActiveNavLink();

        const desiredHash = `#${route}`;
        if (window.location.hash !== desiredHash) {
            history.replaceState(null, '', desiredHash);
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
        await initializeCurrentPage();
        if (version !== navigationVersion) return;

        // Recalculer les cartes après la mise en page du nouveau contenu.
        requestAnimationFrame(() => {
            if (version !== navigationVersion) return;
            map?.resize();
            calculatorMap?.resize();
        });
    } catch (error) {
        if (version !== navigationVersion || error.name === 'AbortError') return;
        console.error('Navigation FrenchSun :', error);
        if (!inserted && currentRoute) {
            history.replaceState(null, '', `#${currentRoute}`);
        }
        showError(
            inserted
                ? 'La page est chargée, mais son initialisation a échoué. Consultez la console.'
                : `Impossible de charger ${definition.file} : ${error.message}`
        );
    } finally {
        if (version === navigationVersion) {
            container.setAttribute('aria-busy', 'false');
            elements.globalLoading?.classList.add('hidden');
        }
    }
}

function setupPageNavigation() {
    document.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 ||
            event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest?.('a[href]');
        if (!link || link.hasAttribute('download') ||
            (link.target && link.target !== '_self')) return;

        const href = link.getAttribute('href');
        if (href === '#') {
            // Les liens provisoires du blog ne doivent pas changer la page.
            event.preventDefault();
            return;
        }

        let route = link.dataset.page;
        if (!route && href?.startsWith('#')) route = href.slice(1);
        if (!route) {
            const url = new URL(href, document.baseURI);
            const legacy = {
                'index.html': 'accueil', 'accueil.html': 'accueil',
                'calculateur.html': 'calculateur', 'explorer.html': 'explorer',
                'blog.html': 'blog', 'contact.html': 'contact'
            };
            if (url.origin === window.location.origin) {
                route = legacy[url.pathname.split('/').pop()];
            }
        }
        if (!Object.hasOwn(PAGE_ROUTES, route)) return;
        event.preventDefault();
        closeMobileMenu();
        if (window.location.hash === `#${route}`) loadRoute(route);
        else window.location.hash = route;
    });

    window.addEventListener('hashchange', () => {
        loadRoute(getRequestedRoute());
    });
}

function initApplication() {
    collectElements();
    if (!FRENCHSUN_CONFIG || !byId('page-content')) {
        elements.globalLoading?.classList.add('hidden');
        showError('Chargez config.js avant script.js et utilisez le nouvel index.html avec #page-content.');
        return;
    }
    initTheme();
    setupCommonEventListeners();
    setupPageNavigation();

    if (window.location.protocol === 'file:') {
        byId('page-content').setAttribute('aria-busy', 'false');
        elements.globalLoading?.classList.add('hidden');
        showError('La navigation charge des fichiers HTML : ouvrez index.html avec un serveur HTTP local, par exemple Live Server.');
        return;
    }
    loadRoute(getRequestedRoute());
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApplication, { once: true });
} else {
    initApplication();
}
