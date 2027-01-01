/*
 * Live data around the home page's planet: weather and time in Toulouse, position of the
 * International Space Station. Choosing a place turns the planet towards it (GLOBE, background.js).
 *
 * Both services are free, need no key and set no cookie. They are contacted once the page has loaded,
 * and only while the home section is on screen. The panel stays readable if they do not answer.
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

// Calls onChange with true or false when the element enters or leaves the screen, once the page has loaded
function watchVisibility(element, onChange) {
    function start() {
        if (!('IntersectionObserver' in window)) {
            onChange(true);
            return;
        }
        new IntersectionObserver((entries) => onChange(entries[entries.length - 1].isIntersecting)).observe(element);
    }
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
}

/*---| Weather and local time (Open-Meteo) |---*/
(function initWeatherWidget() {
    const panel = document.querySelector('.live');
    if (!panel) return;

    const API_URL = 'https://api.open-meteo.com/v1/forecast'
        + `?latitude=${TOULOUSE.latitude}&longitude=${TOULOUSE.longitude}`
        + '&current=temperature_2m,apparent_temperature,weather_code,is_day'
        + '&daily=sunrise,sunset&timezone=Europe%2FParis&forecast_days=1';
    const REFRESH_MS = 15 * 60 * 1000;

    const clock = panel.querySelector('[data-weather="clock"]');
    const icon = panel.querySelector('[data-weather="icon"]');
    const temperature = panel.querySelector('[data-weather="temperature"]');
    const summary = panel.querySelector('[data-weather="summary"]');

    // WMO weather codes, grouped: [codes, condition, day icon, night icon]
    const CONDITIONS = [
        [[0], 'clear', 'fa-sun', 'fa-moon'],
        [[1, 2], 'fewClouds', 'fa-cloud-sun', 'fa-cloud-moon'],
        [[3], 'overcast', 'fa-cloud', 'fa-cloud'],
        [[45, 48], 'fog', 'fa-smog', 'fa-smog'],
        [[51, 53, 55, 56, 57], 'drizzle', 'fa-cloud-rain', 'fa-cloud-rain'],
        [[61, 63, 65, 66, 67], 'rain', 'fa-cloud-showers-heavy', 'fa-cloud-showers-heavy'],
        [[80, 81, 82], 'showers', 'fa-cloud-showers-heavy', 'fa-cloud-showers-heavy'],
        [[71, 73, 75, 77, 85, 86], 'snow', 'fa-snowflake', 'fa-snowflake'],
        [[95, 96, 99], 'storm', 'fa-cloud-bolt', 'fa-cloud-bolt'],
    ];

    const TEXT = {
        fr: {
            conditions: {
                clear: 'Ciel dégagé', fewClouds: 'Quelques nuages', overcast: 'Ciel couvert', fog: 'Brouillard',
                drizzle: 'Bruine', rain: 'Pluie', showers: 'Averses', snow: 'Neige', storm: 'Orage',
            },
            feelsLike: 'ressenti',
            sun: (rise, set) => `Soleil de ${rise} à ${set}.`,
            unavailable: 'Météo indisponible pour le moment',
        },
        en: {
            conditions: {
                clear: 'Clear sky', fewClouds: 'A few clouds', overcast: 'Overcast', fog: 'Fog',
                drizzle: 'Drizzle', rain: 'Rain', showers: 'Showers', snow: 'Snow', storm: 'Thunderstorm',
            },
            feelsLike: 'feels like',
            sun: (rise, set) => `Sun from ${rise} to ${set}.`,
            unavailable: 'Weather unavailable right now',
        },
        nl: {
            conditions: {
                clear: 'Onbewolkt', fewClouds: 'Licht bewolkt', overcast: 'Zwaar bewolkt', fog: 'Mist',
                drizzle: 'Motregen', rain: 'Regen', showers: 'Buien', snow: 'Sneeuw', storm: 'Onweer',
            },
            feelsLike: 'voelt als',
            sun: (rise, set) => `Zon van ${rise} tot ${set}.`,
            unavailable: 'Weer op dit moment niet beschikbaar',
        },
    }[PAGE_LANG];

    // 24-hour "HH:MM" in every language
    const timeFormat = new Intl.DateTimeFormat('fr-FR', {
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris',
    });
    let lastFetch = 0;
    let loaded = false;

    function updateClock() {
        clock.textContent = timeFormat.format(new Date());
    }

    async function refresh() {
        if (Date.now() - lastFetch < REFRESH_MS) return;
        lastFetch = Date.now();
        try {
            const { current, daily } = await fetchJson(API_URL, 12000);
            const condition = CONDITIONS.find(([codes]) => codes.includes(current.weather_code));
            const [, conditionKey, dayIcon, nightIcon] = condition || [null, null, 'fa-cloud', 'fa-cloud'];
            const label = conditionKey ? TEXT.conditions[conditionKey] : 'Toulouse';
            const feelsLike = `${TEXT.feelsLike} ${Math.round(current.apparent_temperature)}°`;

            temperature.textContent = `${Math.round(current.temperature_2m)}°`;
            summary.textContent = `${label}, ${feelsLike}. ${TEXT.sun(daily.sunrise[0].slice(-5), daily.sunset[0].slice(-5))}`;
            icon.className = `fa-solid ${current.is_day === 1 ? dayIcon : nightIcon} live__icon`;
            loaded = true;
        } catch (error) {
            lastFetch = 0; // try again next time the panel comes into view
            if (!loaded) {
                temperature.textContent = '–';
                summary.textContent = TEXT.unavailable;
            }
        }
    }

    updateClock();
    setInterval(updateClock, 10000);
    watchVisibility(panel, (visible) => {
        if (visible) refresh();
    });
})();

/*---| International Space Station (Where the ISS at?) |---*/
(function initIssWidget() {
    const panel = document.querySelector('.live');
    if (!panel) return;

    const buttons = [...panel.querySelectorAll('[data-live]')];
    const distanceText = panel.querySelector('[data-iss="distance"]');
    const details = panel.querySelector('[data-iss="details"]');

    const TEXT = {
        fr: {
            locale: 'fr-FR',
            details: (altitude, speed) => `À vol d'oiseau de Toulouse. Elle file à ${speed} km/h, à ${altitude} km d'altitude.`,
            unavailable: 'Position indisponible pour le moment',
        },
        en: {
            locale: 'en-GB',
            details: (altitude, speed) => `As the crow flies from Toulouse. Travelling at ${speed} km/h, ${altitude} km above the Earth.`,
            unavailable: 'Position unavailable right now',
        },
        nl: {
            locale: 'nl-NL',
            details: (altitude, speed) => `Hemelsbreed vanaf Toulouse. Vliegt met ${speed} km/u, op ${altitude} km hoogte.`,
            unavailable: 'Positie op dit moment niet beschikbaar',
        },
    }[PAGE_LANG];

    const RAD = Math.PI / 180;
    const EARTH_RADIUS_KM = 6371;
    // Circular orbit: accurate to a few dozen km between two synchronisations, which is plenty here
    const INCLINATION = 51.64 * RAD;
    const MEAN_MOTION = (2 * Math.PI * 15.49) / 86400; // rad/s
    const NODE_DRIFT = -7.2921e-5 - 1.01e-6; // rad/s: Earth rotation + orbit precession
    const SYNC_MS = 10 * 60 * 1000;
    const RETRY_MS = 60 * 1000;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

    /*---| Planet: places and orbit drawn over it |---*/

    const ORBIT_RADIUS = 1.14; // in planet radii: the real one, 1.07, would be lost in the atmosphere
    const ORBIT_STEPS = 160;
    // Where the planet turns for each place. It sits a little to the left: that side is lit.
    const FACING = {
        toulouse: () => ({ latitude: 26, longitude: 17 }),
        iss: () => {
            const station = positionAt(Date.now());
            return { latitude: station.latitude * 0.6, longitude: station.longitude + 22 };
        },
    };
    let place = 'toulouse';

    // Unit vector from the centre of the Earth, on the axes used by background.js
    function toVector({ latitude, longitude }, radius = 1) {
        const around = Math.cos(latitude * RAD) * radius;
        return [around * Math.sin(longitude * RAD), Math.sin(latitude * RAD) * radius, around * Math.cos(longitude * RAD)];
    }

    const toulouseVector = toVector(TOULOUSE);
    let orbitPath = []; // closed loop starting at the station, going backwards: the trail comes first
    let stationVector = null;

    // The orbit as a ring around the planet at this instant
    function updateOrbitPath() {
        const seconds = (Date.now() - orbit.time) / 1000;
        const argument = orbit.argument + MEAN_MOTION * seconds;
        const node = orbit.node + NODE_DRIFT * seconds;
        orbitPath = Array.from({ length: ORBIT_STEPS + 1 }, (_, index) => {
            const angle = argument - (index / ORBIT_STEPS) * 2 * Math.PI;
            return toVector({
                latitude: Math.asin(Math.sin(INCLINATION) * Math.sin(angle)) / RAD,
                longitude: (node + longitudeFromNode(angle)) / RAD,
            }, ORBIT_RADIUS);
        });
        [stationVector] = orbitPath;
    }

    const layer = document.createElement('div');
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    layer.className = 'space-overlay';
    layer.setAttribute('aria-hidden', 'true');
    layer.append(canvas);

    const MARGIN = 90; // room for the labels around the orbit, px
    const LABEL_FONT = '500 12px Inter, sans-serif';

    // Colours of the drawing, for each theme: in the light one (a star chart) it is printed in ink.
    // `text` and `orbit` are RGB channels, used with several opacities.
    const PALETTES = {
        dark: { home: '#ff5a4d', station: '#8fb4ff', orbit: '190, 208, 255', dot: '#fff', glow: 14, label: 'rgba(11, 11, 12, 0.78)', text: '255, 255, 255' },
        light: { home: '#b8261a', station: '#2a52a8', orbit: '42, 82, 168', dot: '#f8f3ea', glow: 0, label: 'rgba(248, 243, 234, 0.92)', text: '31, 27, 22' },
    };
    const palette = () => PALETTES[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'];
    let size = 0;

    function resizeCanvas(radius) {
        const wanted = Math.ceil(radius * ORBIT_RADIUS * 2 + MARGIN * 2);
        if (wanted === size) return;
        size = wanted;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = size * ratio;
        canvas.height = size * ratio;
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;
        context.scale(ratio, ratio);
    }

    function drawLabel(text, x, y, active) {
        context.font = LABEL_FONT;
        const width = context.measureText(text).width + 16;
        context.beginPath();
        if (context.roundRect) context.roundRect(x - width / 2, y - 11, width, 22, 11);
        else context.rect(x - width / 2, y - 11, width, 22);
        const colors = palette();
        context.fillStyle = colors.label;
        context.fill();
        context.strokeStyle = `rgba(${colors.text}, ${active ? 0.4 : 0.14})`;
        context.lineWidth = 1;
        context.stroke();
        context.fillStyle = `rgba(${colors.text}, ${active ? 1 : 0.72})`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(text, x, y + 0.5);
    }

    function drawMarker({ x, y }, label, color, active) {
        if (active) {
            const pulse = reduceMotion ? 0.35 : (performance.now() / 2200) % 1;
            context.beginPath();
            context.arc(x, y, 5 + pulse * 15, 0, 2 * Math.PI);
            context.strokeStyle = color;
            context.globalAlpha = 1 - pulse;
            context.lineWidth = 1.5;
            context.stroke();
            context.globalAlpha = 1;
        }
        context.beginPath();
        context.arc(x, y, 4.5, 0, 2 * Math.PI);
        context.fillStyle = palette().dot;
        context.shadowColor = color;
        context.shadowBlur = palette().glow;
        context.fill();
        context.shadowBlur = 0;
        context.lineWidth = 2;
        context.strokeStyle = color;
        context.stroke();
        drawLabel(label, x, y - 24, active);
    }

    // Called by background.js after each frame, so the drawing never lags behind the planet
    function drawOverlay(frame) {
        layer.hidden = !frame || frame.visibility < 0.02;
        if (layer.hidden) return;

        const { centerX, centerY, radius, visibility, rotation } = frame;
        resizeCanvas(radius);
        canvas.style.transform = `translate(${centerX - size / 2}px, ${centerY - size / 2}px)`;
        canvas.style.opacity = visibility;
        context.clearRect(0, 0, size, size);

        const toScreen = ([x, y, z]) => {
            const right = rotation[0] * x + rotation[1] * y + rotation[2] * z;
            const up = rotation[3] * x + rotation[4] * y + rotation[5] * z;
            const depth = rotation[6] * x + rotation[7] * y + rotation[8] * z;
            return {
                x: size / 2 + right * radius,
                y: size / 2 - up * radius,
                inFront: depth > 0,
                hidden: depth < 0 && Math.hypot(right, up) < 1,
            };
        };

        const colors = palette();
        if (stationVector) {
            const points = orbitPath.map(toScreen);
            context.lineWidth = 1.4;
            for (let index = 0; index < ORBIT_STEPS; index++) {
                const [from, to] = [points[index], points[index + 1]];
                if (from.hidden || to.hidden) continue;
                const trail = Math.exp(-index / 22); // brightest just behind the station
                const alpha = (0.2 + 0.8 * trail) * (from.inFront ? 1 : 0.5);
                context.strokeStyle = `rgba(${colors.orbit}, ${alpha})`;
                context.beginPath();
                context.moveTo(from.x, from.y);
                context.lineTo(to.x, to.y);
                context.stroke();
            }
        }

        const home = toScreen(toulouseVector);
        if (home.inFront) drawMarker(home, 'Toulouse', colors.home, place === 'toulouse');
        const station = stationVector && toScreen(stationVector);
        if (station && !station.hidden) drawMarker(station, 'ISS', colors.station, place === 'iss');
    }

    document.querySelector('.space-canvas')?.after(layer);
    GLOBE.focus = FACING.toulouse();
    GLOBE.onDraw = drawOverlay;
    GLOBE.redraw();

    function choose(name) {
        place = name;
        buttons.forEach((button) => {
            const active = button.dataset.live === name;
            button.setAttribute('aria-pressed', String(active));
            document.getElementById(`live-${button.dataset.live}`).hidden = !active;
        });
        if (name !== 'iss' || orbit) GLOBE.focus = FACING[name]();
        GLOBE.redraw();
    }

    buttons.forEach((button) => button.addEventListener('click', () => choose(button.dataset.live)));

    /*---| Text |---*/

    function updateText() {
        const km = distance(positionAt(Date.now()), TOULOUSE);
        // Rounded to 10 km: the figure moves, without flickering
        distanceText.textContent = `${(Math.round(km / 10) * 10).toLocaleString(TEXT.locale)} km`;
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
            tick();
        } catch (error) {
            nextSync = Date.now() + RETRY_MS;
            if (!orbit) {
                distanceText.textContent = '–';
                details.textContent = TEXT.unavailable;
            }
        } finally {
            syncing = false;
        }
    }

    function tick() {
        if (!orbit) return;
        updateOrbitPath();
        updateText();
        if (place === 'iss') GLOBE.focus = FACING.iss(); // keeps up with the station
        GLOBE.redraw();
    }

    watchVisibility(panel, (visible) => {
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
