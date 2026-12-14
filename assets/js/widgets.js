/*
 * Live widgets of the "En direct" section: weather and time in Toulouse, position of the
 * International Space Station.
 *
 * Both services are free, need no key and set no cookie. They are only contacted when the widgets
 * get close to the viewport, and each widget stays readable if its service does not answer.
 *
 * Texts follow the page language, PAGE_LANG, set by main.js (loaded first).
 */

/*---| Shared helpers |---*/
const TOULOUSE = { latitude: 43.6, longitude: 1.44 };

async function fetchJson(url, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(url, { signal: controller.signal, credentials: 'omit' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return await response.json();
    } finally {
        clearTimeout(timer);
    }
}

// Calls onChange(true) when the element gets within `margin` px of the viewport, onChange(false) when it leaves
function watchVisibility(element, margin, onChange) {
    if (!('IntersectionObserver' in window)) {
        onChange(true);
        return;
    }
    new IntersectionObserver((entries) => onChange(entries[entries.length - 1].isIntersecting),
        { rootMargin: `${margin}px 0px` }).observe(element);
}

/*---| Weather and local time (Open-Meteo) |---*/
(function initWeatherWidget() {
    const widget = document.querySelector('[data-widget="weather"]');
    if (!widget) return;

    const API_URL = 'https://api.open-meteo.com/v1/forecast'
        + `?latitude=${TOULOUSE.latitude}&longitude=${TOULOUSE.longitude}`
        + '&current=temperature_2m,apparent_temperature,weather_code,is_day'
        + '&daily=sunrise,sunset&timezone=Europe%2FParis&forecast_days=1';
    const REFRESH_MS = 15 * 60 * 1000;

    const clock = widget.querySelector('[data-weather="clock"]');
    const icon = widget.querySelector('[data-weather="icon"]');
    const temperature = widget.querySelector('[data-weather="temperature"]');
    const summary = widget.querySelector('[data-weather="summary"]');
    const sunrise = widget.querySelector('[data-weather="sunrise"]');
    const sunset = widget.querySelector('[data-weather="sunset"]');

    // WMO weather codes, grouped: [codes, condition, day icon, night icon, sky]
    const CONDITIONS = [
        [[0], 'clear', 'fa-sun', 'fa-moon', 'clear'],
        [[1, 2], 'fewClouds', 'fa-cloud-sun', 'fa-cloud-moon', 'clear'],
        [[3], 'overcast', 'fa-cloud', 'fa-cloud', 'grey'],
        [[45, 48], 'fog', 'fa-smog', 'fa-smog', 'grey'],
        [[51, 53, 55, 56, 57], 'drizzle', 'fa-cloud-rain', 'fa-cloud-rain', 'grey'],
        [[61, 63, 65, 66, 67], 'rain', 'fa-cloud-showers-heavy', 'fa-cloud-showers-heavy', 'grey'],
        [[80, 81, 82], 'showers', 'fa-cloud-showers-heavy', 'fa-cloud-showers-heavy', 'grey'],
        [[71, 73, 75, 77, 85, 86], 'snow', 'fa-snowflake', 'fa-snowflake', 'grey'],
        [[95, 96, 99], 'storm', 'fa-cloud-bolt', 'fa-cloud-bolt', 'grey'],
    ];

    const TEXT = {
        fr: {
            conditions: {
                clear: 'Ciel dégagé', fewClouds: 'Quelques nuages', overcast: 'Ciel couvert', fog: 'Brouillard',
                drizzle: 'Bruine', rain: 'Pluie', showers: 'Averses', snow: 'Neige', storm: 'Orage',
            },
            feelsLike: 'ressenti',
            unavailable: 'Météo indisponible pour le moment',
        },
        en: {
            conditions: {
                clear: 'Clear sky', fewClouds: 'A few clouds', overcast: 'Overcast', fog: 'Fog',
                drizzle: 'Drizzle', rain: 'Rain', showers: 'Showers', snow: 'Snow', storm: 'Thunderstorm',
            },
            feelsLike: 'feels like',
            unavailable: 'Weather unavailable right now',
        },
        nl: {
            conditions: {
                clear: 'Onbewolkt', fewClouds: 'Licht bewolkt', overcast: 'Zwaar bewolkt', fog: 'Mist',
                drizzle: 'Motregen', rain: 'Regen', showers: 'Buien', snow: 'Sneeuw', storm: 'Onweer',
            },
            feelsLike: 'voelt als',
            unavailable: 'Weer op dit moment niet beschikbaar',
        },
    }[PAGE_LANG];

    // 24-hour "HH:MM" in every language: toMinutes() also reads the clock's text
    const timeFormat = new Intl.DateTimeFormat('fr-FR', {
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris',
    });
    let sunTimes = null; // { rise, set }, minutes since midnight in Toulouse
    let lastFetch = 0;

    // "2026-12-12T08:18" or "08:18" -> minutes since midnight
    function toMinutes(text) {
        const [hours, minutes] = text.slice(-5).split(':').map(Number);
        return hours * 60 + minutes;
    }

    function updateClock() {
        const now = timeFormat.format(new Date());
        clock.textContent = now;
        if (!sunTimes) return;
        // Position of the sun on its arc: 0 at sunrise, 1 at sunset
        const progress = (toMinutes(now) - sunTimes.rise) / (sunTimes.set - sunTimes.rise);
        const angle = Math.PI * (1 - Math.min(1, Math.max(0, progress)));
        widget.style.setProperty('--sun-x', ((Math.cos(angle) + 1) / 2).toFixed(4));
        widget.style.setProperty('--sun-y', Math.sin(angle).toFixed(4));
        widget.classList.toggle('is-sun-up', progress > 0 && progress < 1);
    }

    async function refresh() {
        if (Date.now() - lastFetch < REFRESH_MS) return;
        lastFetch = Date.now();
        try {
            const { current, daily } = await fetchJson(API_URL, 12000);
            const condition = CONDITIONS.find(([codes]) => codes.includes(current.weather_code));
            const [, conditionKey, dayIcon, nightIcon, sky] = condition || [null, null, 'fa-cloud', 'fa-cloud', 'grey'];
            const label = conditionKey ? TEXT.conditions[conditionKey] : 'Toulouse';
            const isDay = current.is_day === 1;

            temperature.textContent = `${Math.round(current.temperature_2m)}°`;
            summary.textContent = `${label}, ${TEXT.feelsLike} ${Math.round(current.apparent_temperature)}°`;
            icon.className = `fa-solid ${isDay ? dayIcon : nightIcon} widget__weather-icon`;
            widget.dataset.sky = isDay ? sky : 'night';

            sunTimes = { rise: toMinutes(daily.sunrise[0]), set: toMinutes(daily.sunset[0]) };
            sunrise.textContent = daily.sunrise[0].slice(-5);
            sunset.textContent = daily.sunset[0].slice(-5);
            updateClock();
            widget.classList.add('is-loaded');
        } catch (error) {
            lastFetch = 0; // try again next time the widget comes into view
            if (!widget.classList.contains('is-loaded')) {
                temperature.textContent = '–';
                summary.textContent = TEXT.unavailable;
            }
        }
    }

    updateClock();
    setInterval(updateClock, 10000);
    watchVisibility(widget, 400, (visible) => {
        if (visible) refresh();
    });
})();

/*---| International Space Station (Where the ISS at?) |---*/
(function initIssWidget() {
    const widget = document.querySelector('[data-widget="iss"]');
    if (!widget) return;

    const canvas = widget.querySelector('.iss-map__canvas');
    const marker = widget.querySelector('.iss-map__station');
    const headline = widget.querySelector('[data-iss="headline"]');
    const details = widget.querySelector('[data-iss="details"]');
    const context = canvas.getContext('2d');

    const TEXT = {
        fr: {
            locale: 'fr-FR',
            passing: (km) => `Elle passe à ${km} km de Toulouse`,
            away: (km) => `À ${km} km de Toulouse`,
            details: (altitude, speed) => `${altitude} km d'altitude, ${speed} km/h`,
            unavailable: 'Position indisponible pour le moment',
        },
        en: {
            locale: 'en-GB',
            passing: (km) => `Passing ${km} km from Toulouse`,
            away: (km) => `${km} km from Toulouse`,
            details: (altitude, speed) => `${altitude} km above the Earth, ${speed} km/h`,
            unavailable: 'Position unavailable right now',
        },
        nl: {
            locale: 'nl-NL',
            passing: (km) => `Vliegt voorbij op ${km} km van Toulouse`,
            away: (km) => `Op ${km} km van Toulouse`,
            details: (altitude, speed) => `${altitude} km boven de aarde, ${speed} km/u`,
            unavailable: 'Positie op dit moment niet beschikbaar',
        },
    }[PAGE_LANG];

    // World map: one hex string per row of 120 dots, 3 degrees apart, from 79.5° N to 52.5° S
    const LAND_ROWS = [
        '00000007f3fffc00e0000000000000', '0000000007fffc000000000f000000', '00001000007ff800000381ffe00000',
        '01e007c0787ff0001c001fffffff80', 'c7ffffff9e3f80007f1fffffffffff', '07ffffff3e1e0e01efffffffffffff',
        '07fffffc300c0003dffffffffffffe', '0183fff83e000003cfffffffffe060', '0000ffff3f0000311fffffffffc0c0',
        '00007fffff800077ffffffffffe080', '00003ffffec0003fffffffffffe000', '00003ffffe00001fffffffffffc000',
        '00001ffff800001dfc77ffffff9000', '00001ffff0000070fff3fffffe1000', '00001fffe000007007fbfffff22000',
        '00000fffc000003f00fffffff0c000', '000007ff8000007ffdfffffff00000', '000003f0800000fffff7fffff00000',
        '000000f0000001fffffafffff00000', '000000f0400001ffffff1fffc00000', '00000076000003fffffe0f9f000000',
        '0000001e000003ffffb80e1f080000', '00000003000003ffffe00607080000', '000000019e0001fffff80403040000',
        '000000007f8000fffff80000040000', '000000003fe00003fff00000300000', '000000003fe00001ffe00000e00000',
        '000000007ff80001ffc00004680000', '000000007fff0000ffc00002087000', '000000007fff0000ff800000403800',
        '000000003fff0000ff800000000000', '000000003ffe0000ff880000019000', '000000001ffe0000ff98000007f000',
        '000000000ffe0000ff1000001ff800', '000000000ffc0000ff3000003ffc00', '000000000ff800007f0000003ffe00',
        '000000000ff000007e0000003ffe00', '000000000fe000003c0000003ffe00', '000000000fc0000000000000107e00',
        '000000000f80000000000000001c02', '000000000e00000000000000000000', '000000001c0000000000000000000c',
        '000000001c00000000000000000000', '000000001800000000000000000000', '000000000800000000000000000000',
    ];
    const STEP = 3;
    const TOP = 81; // latitude of the map's upper edge
    const BOTTOM = TOP - LAND_ROWS.length * STEP;

    const RAD = Math.PI / 180;
    const EARTH_RADIUS_KM = 6371;
    // Circular orbit: accurate to a few dozen km between two synchronisations, which is plenty here
    const INCLINATION = 51.64 * RAD;
    const MEAN_MOTION = (2 * Math.PI * 15.49) / 86400; // rad/s
    const NODE_DRIFT = -7.2921e-5 - 1.01e-6; // rad/s: Earth rotation + orbit precession
    const SYNC_MS = 10 * 60 * 1000;
    const RETRY_MS = 60 * 1000;

    const landDots = [];
    LAND_ROWS.forEach((row, rowIndex) => {
        const bits = [...row].map((digit) => parseInt(digit, 16).toString(2).padStart(4, '0')).join('');
        [...bits].forEach((bit, column) => {
            if (bit === '1') {
                landDots.push({ latitude: TOP - STEP / 2 - rowIndex * STEP, longitude: -180 + STEP / 2 + column * STEP });
            }
        });
    });

    let orbit = null; // { time, argument, node, altitude, velocity }
    let nextSync = 0;
    let syncing = false;
    let timer = 0;

    function wrapLongitude(degrees) {
        return ((((degrees + 180) % 360) + 360) % 360) - 180;
    }

    // Great-circle distance, in km
    function distance(a, b) {
        const cosine = Math.sin(a.latitude * RAD) * Math.sin(b.latitude * RAD)
            + Math.cos(a.latitude * RAD) * Math.cos(b.latitude * RAD) * Math.cos((a.longitude - b.longitude) * RAD);
        return EARTH_RADIUS_KM * Math.acos(Math.min(1, Math.max(-1, cosine)));
    }

    /*---| Orbit |---*/

    function longitudeFromNode(argument) {
        return Math.atan2(Math.cos(INCLINATION) * Math.sin(argument), Math.cos(argument));
    }

    // Two known positions are enough to know where the station is on its orbit, and in which direction it goes
    function setOrbit(first, second) {
        const sine = Math.sin(first.latitude * RAD) / Math.sin(INCLINATION);
        const ascending = second.latitude >= first.latitude;
        const base = Math.asin(Math.min(1, Math.max(-1, sine)));
        const argument = ascending ? base : Math.PI - base;
        orbit = {
            time: first.timestamp * 1000,
            argument,
            node: first.longitude * RAD - longitudeFromNode(argument),
            altitude: first.altitude,
            velocity: first.velocity,
        };
    }

    function positionAt(time) {
        const seconds = (time - orbit.time) / 1000;
        const argument = orbit.argument + MEAN_MOTION * seconds;
        return {
            latitude: Math.asin(Math.sin(INCLINATION) * Math.sin(argument)) / RAD,
            longitude: wrapLongitude((orbit.node + longitudeFromNode(argument) + NODE_DRIFT * seconds) / RAD),
        };
    }

    /*---| Drawing |---*/

    function project(point, width, height) {
        return {
            x: ((point.longitude + 180) / 360) * width,
            y: ((TOP - point.latitude) / (TOP - BOTTOM)) * height,
        };
    }

    function draw() {
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (!width || !height) return;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
        }
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);

        const now = Date.now();
        const station = orbit && positionAt(now);
        const dotRadius = Math.max(0.7, (width / 120) * 0.3);

        // Land: the dots that can see the station light up
        landDots.forEach((dot) => {
            const { x, y } = project(dot, width, height);
            const light = station ? Math.max(0, 1 - distance(dot, station) / 2600) : 0;
            context.fillStyle = light > 0
                ? `rgba(${Math.round(150 - 20 * light)}, ${Math.round(160 + 45 * light)}, 255, ${0.3 + 0.7 * light})`
                : 'rgba(160, 165, 200, 0.28)';
            context.beginPath();
            context.arc(x, y, dotRadius * (1 + light * 0.5), 0, 2 * Math.PI);
            context.fill();
        });

        // Ground track: the last and next 45 minutes
        if (station) {
            for (let minutes = -45; minutes <= 45; minutes += 0.75) {
                const { x, y } = project(positionAt(now + minutes * 60000), width, height);
                const fade = 1 - Math.abs(minutes) / 48;
                context.fillStyle = minutes < 0 ? `rgba(255, 120, 110, ${fade})` : `rgba(255, 255, 255, ${fade * 0.45})`;
                context.beginPath();
                context.arc(x, y, minutes < 0 ? 1.1 : 0.8, 0, 2 * Math.PI);
                context.fill();
            }
            const { x, y } = project(station, width, height);
            marker.style.left = `${(x / width) * 100}%`;
            marker.style.top = `${(y / height) * 100}%`;
        }

        // Toulouse
        const home = project(TOULOUSE, width, height);
        context.strokeStyle = '#ff6b5e';
        context.fillStyle = '#ff6b5e';
        context.lineWidth = 1.25;
        context.beginPath();
        context.arc(home.x, home.y, 5, 0, 2 * Math.PI);
        context.stroke();
        context.beginPath();
        context.arc(home.x, home.y, 2, 0, 2 * Math.PI);
        context.fill();
    }

    function updateText() {
        if (!orbit) return;
        const km = distance(positionAt(Date.now()), TOULOUSE);
        // Rounded to 10 km: the figure moves, without flickering
        const rounded = (Math.round(km / 10) * 10).toLocaleString(TEXT.locale);
        headline.textContent = km < 2200 ? TEXT.passing(rounded) : TEXT.away(rounded);
        details.textContent = TEXT.details(Math.round(orbit.altitude), Math.round(orbit.velocity).toLocaleString(TEXT.locale));
    }

    /*---| Data |---*/

    async function synchronise() {
        if (syncing || Date.now() < nextSync) return;
        syncing = true;
        try {
            const now = Math.floor(Date.now() / 1000);
            const positions = await fetchJson(
                `https://api.wheretheiss.at/v1/satellites/25544/positions?timestamps=${now},${now + 60}&units=kilometers`,
                25000,
            );
            setOrbit(positions[0], positions[1]);
            nextSync = Date.now() + SYNC_MS;
            widget.classList.add('is-loaded');
            tick();
        } catch (error) {
            nextSync = Date.now() + RETRY_MS;
            if (!orbit) headline.textContent = TEXT.unavailable;
        } finally {
            syncing = false;
        }
    }

    function tick() {
        draw();
        updateText();
    }

    tick();
    window.addEventListener('resize', draw);
    watchVisibility(widget, 900, (visible) => {
        clearInterval(timer);
        if (!visible) return;
        synchronise();
        tick();
        timer = setInterval(() => {
            tick();
            synchronise();
        }, 1000);
    });
})();
