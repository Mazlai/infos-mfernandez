/*
 * Continuous WebGL background: three parallax star layers, a faint nebula and the Earth in the site's
 * colours, drawn by a single full-screen fragment shader (no library).
 *
 * The planet follows two placeholders, so the CSS decides where it sits on every screen size:
 * `.hero__visual` on the home section, then `.horizon` at the end of the page. Each section sets its
 * nebula colour with the `--nebula` property; neighbours blend along their boundary, which makes the
 * transition from one section to the next. Fast scrolling stretches the stars.
 *
 * GLOBE is the link with widgets.js, which turns the planet towards a place and draws over it.
 *
 * Without WebGL the page gets the `no-webgl` class and falls back to the CSS star field and the
 * planet illustration.
 *
 * In the light theme (THEME, theme.js) the same scene is drawn as a printed star chart: ink stars,
 * constellation lines and a celestial grid on cream paper, watercolour washes instead of the nebula,
 * and an engraved planet.
 */
const GLOBE = {
    focus: { latitude: 22, longitude: 20 }, // the place facing the visitor; the planet turns when it changes
    onDraw: null, // called after each frame with the planet's place on screen, or null once out of sight
    redraw() {}, // asks for a new frame when nothing is animated (reduced motion)
};

(function initSpaceBackground() {
    const canvas = document.querySelector('.space-canvas');
    if (!canvas) return;

    const root = document.documentElement;
    const planetSlot = document.querySelector('.hero__visual');
    const horizonSlot = document.querySelector('.horizon');
    const sections = [...document.querySelectorAll('.hero, .section')];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
    });

    function fallback() {
        root.classList.remove('has-webgl');
        root.classList.add('no-webgl');
        canvas.remove();
    }

    if (!gl) {
        fallback();
        return;
    }

    /*---| Shaders |---*/

    const VERTEX_SHADER = `
        attribute vec2 aPosition;
        void main() {
            gl_Position = vec4(aPosition, 0.0, 1.0);
        }
    `;

    const FRAGMENT_SHADER = `
        #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
        #else
        precision mediump float;
        #endif

        uniform float uPixelRatio;  // drawing-buffer pixels per CSS pixel
        uniform vec2 uViewport;     // canvas size, CSS px
        uniform float uTime;        // seconds
        uniform float uScroll;      // page scroll, CSS px (0 when motion is reduced)
        uniform vec2 uPointer;      // smoothed pointer position, -1..1
        uniform vec4 uPlanet;       // centre x, centre y, radius (buffer px, origin bottom-left), visibility 0..1
        uniform float uPlanetLight; // brightness multiplier set by the CSS (dimmer on small screens)
        uniform mat3 uRotation;     // from the planet seen on screen to its own axes (y: north, z: 0° 0°)
        uniform sampler2D uLand;    // land mask, 3 degrees per texel, from south to north
        uniform float uGlow;        // nebula intensity 0..1
        uniform vec3 uNebula[3];    // nebula colours: previous, current and next section
        uniform vec2 uBoundary;     // top and bottom of the current section, CSS px from the bottom of the canvas
        uniform float uWarp;        // star stretching while scrolling fast, 0..1
        uniform float uTheme;       // 0: night sky (dark theme), 1: star chart (light theme)

        const vec3 BG = vec3(0.043, 0.043, 0.047);
        const vec3 ACCENT = vec3(1.0, 0.231, 0.231);

        // Star chart (light theme): ink on cream paper, the site's red as the annotations' ink
        const vec3 PAPER = vec3(0.953, 0.925, 0.875);
        const vec3 INK = vec3(0.125, 0.105, 0.086);
        const vec3 RED_INK = vec3(0.72, 0.15, 0.10);
        const float PI = 3.1415927;

        float hash12(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * 0.1031);
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.x + p3.y) * p3.z);
        }

        vec2 hash22(vec2 p) {
            vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
            p3 += dot(p3, p3.yzx + 33.33);
            return fract((p3.xx + p3.yz) * p3.zy);
        }

        float hash13(vec3 p3) {
            p3 = fract(p3 * 0.1031);
            p3 += dot(p3, p3.zyx + 31.32);
            return fract((p3.x + p3.y) * p3.z);
        }

        float noise2(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
                       mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
        }

        float fbm2(vec2 p) {
            float value = 0.0;
            float amplitude = 0.5;
            for (int i = 0; i < 4; i++) {
                value += amplitude * noise2(p);
                p = p * 2.03 + vec2(1.7, 9.2);
                amplitude *= 0.5;
            }
            return value;
        }

        float noise3(vec3 p) {
            vec3 i = floor(p);
            vec3 f = fract(p);
            vec3 u = f * f * (3.0 - 2.0 * f);
            float a = mix(hash13(i), hash13(i + vec3(1.0, 0.0, 0.0)), u.x);
            float b = mix(hash13(i + vec3(0.0, 1.0, 0.0)), hash13(i + vec3(1.0, 1.0, 0.0)), u.x);
            float c = mix(hash13(i + vec3(0.0, 0.0, 1.0)), hash13(i + vec3(1.0, 0.0, 1.0)), u.x);
            float d = mix(hash13(i + vec3(0.0, 1.0, 1.0)), hash13(i + vec3(1.0, 1.0, 1.0)), u.x);
            return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
        }

        float fbm3(vec3 p) {
            float value = 0.0;
            float amplitude = 0.5;
            for (int i = 0; i < 5; i++) {
                value += amplitude * noise3(p);
                p = p * 2.02 + vec3(3.1, 1.7, 5.3);
                amplitude *= 0.5;
            }
            return value;
        }

        // One layer of stars: at most one star per grid cell, positions in CSS px
        vec3 starLayer(vec2 p, float cell, float density, float maxSize) {
            vec2 id = floor(p / cell);
            float h = hash12(id);
            if (h > density) return vec3(0.0);

            vec2 local = p - id * cell;
            vec2 position = mix(vec2(4.0), vec2(cell - 4.0), hash22(id + 17.0));
            vec2 offset = local - position;
            offset.y /= 1.0 + uWarp * 7.0 * maxSize; // stretched along the scroll direction
            float d = length(offset);
            // A stretched star must not be cut at the edge of its cell
            float guard = mix(1.0, smoothstep(0.0, 12.0, min(local.y, cell - local.y)), min(1.0, uWarp * 8.0));

            float h2 = hash12(id + 41.0);
            float size = mix(0.45, maxSize, h2 * h2);
            float twinkle = 0.7 + 0.3 * sin(uTime * mix(0.6, 2.2, hash12(id + 5.0)) + h * 60.0);

            float core = 1.0 - smoothstep(size - 0.4, size + 0.8, d);
            float halo = exp(-d * d / (size * size * 8.0 + 1.0)) * 0.35;

            vec3 tint = mix(vec3(1.0, 0.84, 0.80), vec3(0.80, 0.87, 1.0), step(0.5, fract(h * 13.0)));
            tint = mix(vec3(1.0), tint, 0.5);
            return tint * (core + halo) * twinkle * guard * mix(0.4, 1.0, h2);
        }

        // Returns the surface colour, and how much land there is in the alpha channel
        vec4 planetSurface(vec3 p) {
            float turbulence = fbm3(p * 2.3 + vec3(0.0, 0.0, uTime * 0.01));
            float bands = sin(p.y * 9.0 + turbulence * 4.5) * 0.5 + 0.5;
            float detail = fbm3(p * 6.5 + 7.0);
            float grain = noise3(p * 34.0);

            vec3 deep = vec3(0.21, 0.055, 0.045);
            vec3 rust = vec3(0.60, 0.26, 0.17);
            vec3 dust = vec3(0.92, 0.66, 0.50);

            // The mask is coarse: noise gives the coasts their shape
            vec2 uv = vec2(atan(p.x, p.z) / 6.2831853 + 0.5, asin(clamp(p.y, -1.0, 1.0)) / 3.1415927 + 0.5);
            float coast = texture2D(uLand, uv).r + (detail - 0.48) * 0.7 + (grain - 0.5) * 0.22;
            float land = smoothstep(0.44, 0.54, coast);

            vec3 ocean = mix(deep, rust * 0.62, bands * 0.55);
            ocean += rust * 0.30 * smoothstep(0.22, 0.46, coast); // shallow waters
            vec3 ground = mix(rust, dust, smoothstep(0.30, 0.72, detail + (grain - 0.5) * 0.25));
            vec3 color = mix(ocean, ground, land);
            color *= mix(0.78, 1.0, 1.0 - abs(p.y));
            return vec4(color, land);
        }

        // Towns on the night side: one light at most per cell, gathered in a few regions
        float cityLights(vec3 p) {
            vec3 cell = p * 46.0;
            vec3 id = floor(cell);
            float h = hash13(id);
            float crowded = smoothstep(0.46, 0.72, noise3(p * 5.0 + 3.0));
            float lit = step(h, 0.10 + 0.5 * crowded);
            vec3 jitter = vec3(hash13(id + 7.0), hash13(id + 19.0), hash13(id + 31.0)) - 0.5;
            float d = length(fract(cell) - 0.5 - jitter * 0.6);
            return lit * exp(-d * d * 14.0) * mix(0.35, 1.0, fract(h * 57.0));
        }


        /*---| Star chart (light theme) |---*/

        // The star of a grid cell, in the same place as in starLayer, and whether the cell has one
        vec2 starIn(vec2 id, float cell, float density, out float present) {
            present = step(hash12(id), density);
            return id * cell + mix(vec2(4.0), vec2(cell - 4.0), hash22(id + 17.0));
        }

        // One layer of stars printed in ink: a dot sized by brightness, a ring around the brightest
        float inkStarLayer(vec2 p, float cell, float density, float maxSize) {
            vec2 id = floor(p / cell);
            float h = hash12(id);
            if (h > density) return 0.0;

            vec2 local = p - id * cell;
            vec2 position = mix(vec2(4.0), vec2(cell - 4.0), hash22(id + 17.0));
            vec2 offset = local - position;
            offset.y /= 1.0 + uWarp * 7.0 * maxSize;
            float d = length(offset);
            float guard = mix(1.0, smoothstep(0.0, 12.0, min(local.y, cell - local.y)), min(1.0, uWarp * 8.0));

            float h2 = hash12(id + 41.0);
            float size = mix(0.55, maxSize * 1.15, h2 * h2);
            float core = 1.0 - smoothstep(size - 0.45, size + 0.45, d);
            float ring = step(0.82, h2) * (1.0 - smoothstep(0.25, 0.75, abs(d - size - 2.4)));
            return max(core, ring * 0.7) * guard;
        }

        float segmentDistance(vec2 p, vec2 a, vec2 b) {
            vec2 pa = p - a;
            vec2 ba = b - a;
            return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0));
        }

        // Thin lines between some neighbouring stars of a layer, gathered in a few regions of the sky
        float constellations(vec2 p, float cell, float density) {
            vec2 id = floor(p / cell);
            float ink = 0.0;
            for (int y = -1; y <= 1; y++) {
                for (int x = -1; x <= 1; x++) {
                    vec2 c = id + vec2(float(x), float(y));
                    if (noise2(c * 0.45 + 2.0) < 0.45) continue;
                    float present;
                    vec2 a = starIn(c, cell, density, present);
                    if (present < 0.5) continue;
                    float other;
                    vec2 b = starIn(c + vec2(1.0, 0.0), cell, density, other);
                    if (other > 0.5 && hash12(c + 3.7) < 0.6) ink = max(ink, 1.0 - smoothstep(0.25, 0.85, segmentDistance(p, a, b)));
                    b = starIn(c + vec2(0.0, 1.0), cell, density, other);
                    if (other > 0.5 && hash12(c + 8.1) < 0.6) ink = max(ink, 1.0 - smoothstep(0.25, 0.85, segmentDistance(p, a, b)));
                }
            }
            return ink;
        }

        // Celestial coordinates around a pole above the top left corner: circles, and a spoke every 15°
        float celestialGrid(vec2 p) {
            vec2 v = p - vec2(-0.18 * uViewport.x, 1.25 * uViewport.y);
            float r = length(v);
            float circles = abs(fract(r / 170.0 + 0.5) - 0.5) * 170.0; // CSS px to the nearest circle
            float step15 = PI / 12.0;
            float spokes = abs(fract(atan(v.y, v.x) / step15 + 0.5) - 0.5) * step15 * r;
            return 1.0 - smoothstep(0.3, 1.0, min(circles, spokes));
        }

        // Hatching lines wrapped around the sphere: circles of constant angle to the axis, about
        // "spacing" CSS px apart at the centre of the disc. weight: 0 (no ink) to 1 (solid)
        float hatching(vec3 normal, vec3 axis, float size, float spacing, float weight) {
            float angle = acos(clamp(dot(normal, axis), -1.0, 1.0));
            float t = angle * size / spacing;
            float fromLine = abs(fract(t) - 0.5) * 2.0; // 0 on a line, 1 halfway between
            float blur = clamp(1.2 / (spacing * max(length(cross(normal, axis)) * normal.z, 0.15)), 0.08, 1.0);
            return 1.0 - smoothstep(weight - blur * 0.5, weight + blur * 0.5, fromLine);
        }

        // The planet engraved: fine hatching that tightens towards the night side, cross-hatching in the
        // shadow, seas a shade darker than land, an inked coastline and a red graticule every 30°.
        // q: point on the disc, -1..1; d: its distance to the centre; size: radius in CSS px
        vec3 engravedPlanet(vec2 q, float d, float size) {
            vec3 light = normalize(vec3(-0.78, 0.42, 0.42));
            float z = sqrt(max(0.0, 1.0 - d * d));
            vec3 normal = vec3(q, z);
            vec3 ground = uRotation * normal;
            float land = smoothstep(0.35, 0.65, planetSurface(ground).a);
            float shade = smoothstep(-0.25, 0.85, dot(normal, light)); // 1: lit, 0: night
            float darkness = (1.0 - shade) * 0.8 + (1.0 - land) * 0.3;

            float spacing = clamp(size / 55.0, 2.6, 4.0);
            float ink = hatching(normal, normalize(vec3(0.3, 1.0, 0.2)), size, spacing, mix(0.02, 0.62, darkness));
            float crossInk = hatching(normal, normalize(vec3(1.0, -0.25, 0.35)), size, spacing * 1.15,
                                      mix(0.0, 0.5, smoothstep(0.55, 1.0, darkness)));
            ink = max(ink, crossInk * 0.9) * smoothstep(0.0, 0.18, z); // lines crowd at the edge: they fade

            float coastline = 1.0 - smoothstep(0.0, 0.32, abs(land - 0.5));
            ink = max(ink, coastline * 0.9);

            vec3 tone = mix(PAPER * vec3(0.94, 0.91, 0.87), PAPER * 1.03, land);
            vec3 color = mix(tone, INK, ink * 0.88);

            float latitude = asin(clamp(ground.y, -1.0, 1.0));
            float longitude = atan(ground.x, ground.z);
            float graticule = PI / 6.0;
            float toParallel = abs(fract(latitude / graticule + 0.5) - 0.5) * graticule * size * max(z, 0.2);
            float toMeridian = abs(fract(longitude / graticule + 0.5) - 0.5) * graticule * size * max(z * cos(latitude), 0.2);
            float grid = (1.0 - smoothstep(0.2, 0.85, min(toParallel, toMeridian))) * smoothstep(0.0, 0.25, z);
            return mix(color, RED_INK, grid * 0.6);
        }

        vec3 starChart(vec2 css) {
            // Paper: fine grain and slow fibres
            float grain = noise2(css * 0.9) * 0.5 + noise2(css * 0.23 + 7.0) * 0.5;
            vec3 color = PAPER * (0.975 + grain * 0.03) * (0.97 + fbm2(css / 260.0 + 3.0) * 0.05);

            // Watercolour washes where the nebula is, in the hue of each section; pigment gathers at the edges
            vec2 np = (css - vec2(0.0, uScroll * 0.04) + uPointer * 6.0) / 720.0 + vec2(uTime * 0.004, 0.0);
            float n = fbm2(np + noise2(np * 1.7 + 4.0) * 0.7);
            float front = css.y + (n - 0.5) * 420.0;
            vec3 tint = mix(uNebula[1], uNebula[0], smoothstep(-220.0, 220.0, front - uBoundary.x));
            tint = mix(uNebula[2], tint, smoothstep(-220.0, 220.0, front - uBoundary.y));
            vec3 pigment = mix(vec3(1.0), tint / max(max(tint.r, tint.g), max(tint.b, 0.001)), 0.55);
            float wash = smoothstep(0.45, 0.8, n) * 0.22 + smoothstep(0.44, 0.47, n) * (1.0 - smoothstep(0.47, 0.6, n)) * 0.14;
            color *= mix(vec3(1.0), pigment, wash * (0.55 + 0.45 * uGlow));

            // Grid, constellations and stars, with the same parallax as the night sky
            vec2 far = css - vec2(0.0, uScroll * 0.02) + uPointer * 2.0;
            vec2 middle = css + vec2(137.0, 59.0) - vec2(0.0, uScroll * 0.06) + uPointer * 5.0;
            vec2 near = css + vec2(31.0, 271.0) - vec2(0.0, uScroll * 0.12) + uPointer * 10.0;
            color = mix(color, RED_INK, celestialGrid(css - vec2(0.0, uScroll * 0.03)) * 0.16);
            color = mix(color, INK, constellations(near, 214.0, 0.42) * 0.32);
            float stars = max(max(inkStarLayer(far, 58.0, 0.30, 0.9), inkStarLayer(middle, 112.0, 0.36, 1.4)),
                              inkStarLayer(near, 214.0, 0.42, 2.1));
            color = mix(color, INK, stars * 0.85);

            // Darker, warmer edges, like an old sheet
            vec2 uv = css / uViewport - 0.5;
            float edge = smoothstep(0.3, 1.0, length(uv * vec2(1.1, 1.3)));
            color = mix(color, color * vec3(0.93, 0.88, 0.80), edge * 0.6);

            // Planet: a red wash around it, an inked outline and a ring, then the engraving
            float radius = uPlanet.z;
            if (uPlanet.w > 0.001 && radius > 1.0) {
                vec2 q = (gl_FragCoord.xy - uPlanet.xy) / radius;
                float d = length(q);
                float size = radius / uPixelRatio;
                float fromEdge = (d - 1.0) * size; // CSS px
                float visibility = uPlanet.w * uPlanetLight;

                color = mix(color, RED_INK, step(1.0, d) * exp(-(d - 1.0) * 5.0) * 0.12 * visibility);
                if (d < 1.0 + 2.0 / radius) {
                    float inside = 1.0 - smoothstep(1.0 - 1.5 / radius, 1.0 + 0.5 / radius, d);
                    color = mix(color, engravedPlanet(q / max(d, 1.0), min(d, 1.0), size), inside * smoothstep(0.0, 0.25, uPlanet.w));
                }
                color = mix(color, INK, (1.0 - smoothstep(0.5, 1.3, abs(fromEdge))) * 0.9 * visibility);
                color = mix(color, RED_INK, (1.0 - smoothstep(0.3, 0.9, abs(fromEdge - 9.0))) * 0.5 * visibility);
            }

            return color + (hash12(gl_FragCoord.xy) - 0.5) / 255.0;
        }

        void main() {
            vec2 css = gl_FragCoord.xy / uPixelRatio;
            if (uTheme > 0.5) {
                gl_FragColor = vec4(clamp(starChart(css), 0.0, 1.0), 1.0);
                return;
            }
            vec3 color = BG;

            // Nebula: slow domain-warped noise, slight parallax
            vec2 np = (css - vec2(0.0, uScroll * 0.04) + uPointer * 6.0) / 720.0 + vec2(uTime * 0.004, 0.0);
            float n = fbm2(np + noise2(np * 1.7 + 4.0) * 0.7);
            float cloud = smoothstep(0.42, 0.95, n);
            // Section colours meet on a soft, uneven front that scrolls with the page
            float front = css.y + (n - 0.5) * 420.0;
            vec3 tint = mix(uNebula[1], uNebula[0], smoothstep(-220.0, 220.0, front - uBoundary.x));
            tint = mix(uNebula[2], tint, smoothstep(-220.0, 220.0, front - uBoundary.y));
            vec3 cloudColor = mix(tint, tint * 0.35 + vec3(0.10, 0.03, 0.14), noise2(np * 0.6 + 11.0));
            color += cloudColor * cloud * (0.10 + 0.42 * uGlow);
            color += tint * 0.13 * uGlow;

            // Stars: farther layers move less with scroll and pointer
            color += starLayer(css - vec2(0.0, uScroll * 0.02) + uPointer * 2.0, 58.0, 0.30, 0.9);
            color += starLayer(css + vec2(137.0, 59.0) - vec2(0.0, uScroll * 0.06) + uPointer * 5.0, 112.0, 0.36, 1.4);
            color += starLayer(css + vec2(31.0, 271.0) - vec2(0.0, uScroll * 0.12) + uPointer * 10.0, 214.0, 0.42, 2.1);

            // Vignette
            vec2 uv = css / uViewport - 0.5;
            color *= 1.0 - 0.28 * smoothstep(0.25, 0.95, length(uv * vec2(1.1, 1.3)));

            // Planet
            float radius = uPlanet.z;
            if (uPlanet.w > 0.001 && radius > 1.0) {
                vec2 q = (gl_FragCoord.xy - uPlanet.xy) / radius;
                float d = length(q);
                vec3 light = normalize(vec3(-0.78, 0.42, 0.42)); // from the upper left, mostly side-on
                float visibility = uPlanet.w;

                if (d > 0.98 && d < 3.0) {
                    vec2 dir = q / d;
                    float facing = dot(dir, normalize(light.xy)) * 0.5 + 0.5;
                    float glow = exp(-(d - 1.0) * 12.0) * mix(0.08, 1.0, facing * facing) * 0.55;
                    glow += exp(-(d - 1.0) * 2.4) * 0.04 * mix(0.3, 1.0, facing);
                    color += ACCENT * glow * visibility * uPlanetLight;
                }

                if (d < 1.0 + 2.0 / radius) {
                    float z = sqrt(max(0.0, 1.0 - d * d));
                    vec3 normal = vec3(q, z);
                    float ndl = dot(normal, light);

                    vec3 ground = uRotation * normal;
                    vec4 surface = planetSurface(ground);
                    float diffuse = smoothstep(-0.12, 0.85, ndl);
                    vec3 lit = surface.rgb * (0.045 + diffuse * 1.15);
                    float night = 1.0 - smoothstep(-0.16, 0.10, ndl);
                    lit += vec3(1.0, 0.62, 0.36) * cityLights(ground) * surface.a * night * z * 0.75;

                    // Atmosphere: a red rim, bright on the lit side, nearly gone on the night side
                    float fresnel = pow(1.0 - z, 2.2);
                    lit += ACCENT * fresnel * smoothstep(-0.35, 0.55, ndl) * 0.9;
                    lit *= visibility * uPlanetLight;

                    // The planet stays opaque (hides the stars) and only fades out at the very end
                    float edge = 1.0 - smoothstep(1.0 - 1.5 / radius, 1.0 + 0.5 / radius, d);
                    float occlusion = edge * smoothstep(0.0, 0.25, visibility);
                    color = mix(color, BG * 0.6 + lit, occlusion);
                }
            }

            // Dithering against banding in the dark gradients
            color += (hash12(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) / 255.0;
            gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
        }
    `;

    function compile(type, source) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            console.warn('Background shader:', gl.getShaderInfoLog(shader));
            return null;
        }
        return shader;
    }

    const vertexShader = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragmentShader = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = gl.createProgram();
    if (vertexShader && fragmentShader) {
        gl.attachShader(program, vertexShader);
        gl.attachShader(program, fragmentShader);
        gl.linkProgram(program);
    }
    if (!vertexShader || !fragmentShader || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
        fallback();
        return;
    }
    gl.useProgram(program);

    // One triangle covering the whole screen
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const positionLocation = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    const uniforms = {};
    ['uPixelRatio', 'uViewport', 'uTime', 'uScroll', 'uPointer', 'uPlanet', 'uPlanetLight', 'uRotation', 'uLand', 'uGlow',
        'uNebula', 'uBoundary', 'uWarp', 'uTheme']
        .forEach((name) => { uniforms[name] = gl.getUniformLocation(program, name); });

    /*---| Land mask |---*/

    // One hex string per row of 120 cells, 3 degrees apart, from 79.5° N to 52.5° S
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
    const MASK_WIDTH = 120;
    const MASK_HEIGHT = 60; // pole to pole
    const NORTH_ROW = 56; // row of 79.5° N, counted from the south pole

    (function uploadLandMask() {
        const mask = new Uint8Array(MASK_WIDTH * MASK_HEIGHT);
        LAND_ROWS.forEach((row, index) => {
            [...row].forEach((digit, position) => {
                const bits = parseInt(digit, 16);
                for (let bit = 0; bit < 4; bit++) {
                    if (bits & (8 >> bit)) mask[(NORTH_ROW - index) * MASK_WIDTH + position * 4 + bit] = 255;
                }
            });
        });
        mask.fill(255, 0, MASK_WIDTH * 7); // Antarctica

        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, MASK_WIDTH, MASK_HEIGHT, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, mask);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.uniform1i(uniforms.uLand, 0);
    })();

    /*---| Sizing |---*/

    const MAX_PIXEL_RATIO = 1.5;
    const MAX_PIXELS = 2.5e6; // cap for very large screens
    let quality = 1; // lowered automatically if frames are too slow
    let pixelRatio = 1;
    let cssWidth = 0;
    let cssHeight = 0;
    const DEFAULT_NEBULA = [0.32, 0.03, 0.05];
    const nebulaColors = new Float32Array(9); // previous, current and next section
    let sectionColors = [];

    function numberOf(slot, property, fallbackValue) {
        const value = slot ? parseFloat(getComputedStyle(slot).getPropertyValue(property)) : fallbackValue;
        return Number.isFinite(value) ? value : fallbackValue;
    }

    function nebulaOf(section) {
        const values = getComputedStyle(section).getPropertyValue('--nebula').trim().split(/\s+/).map(Number);
        return values.length === 3 && values.every(Number.isFinite) ? values : DEFAULT_NEBULA;
    }

    const planetLights = { hero: 1, horizon: 1 };
    let heroParallax = 0;

    function resize() {
        cssWidth = canvas.clientWidth;
        cssHeight = canvas.clientHeight;
        const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
        const cap = Math.sqrt(MAX_PIXELS / Math.max(1, cssWidth * cssHeight * ratio * ratio));
        pixelRatio = ratio * Math.min(quality, cap, 1);

        const width = Math.max(1, Math.round(cssWidth * pixelRatio));
        const height = Math.max(1, Math.round(cssHeight * pixelRatio));
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        gl.viewport(0, 0, width, height);

        planetLights.hero = numberOf(planetSlot, '--planet-light', 1);
        planetLights.horizon = numberOf(horizonSlot, '--planet-light', 1);
        heroParallax = reduceMotion ? 0 : numberOf(planetSlot, '--planet-parallax', 0);
        sectionColors = sections.map(nebulaOf);
    }

    /*---| Scene state |---*/

    const HORIZON_PARALLAX = reduceMotion ? 0 : 0.2; // the last planet scrolls slower than the page
    const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
    let glow = 1;
    let warp = 0;
    let lastScroll = window.scrollY;
    let lastActivity = performance.now();
    let theme = root.dataset.theme === 'light' ? 1 : 0;

    function smoothstep(edge0, edge1, x) {
        const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
        return t * t * (3 - 2 * t);
    }

    /*---| Planet orientation |---*/

    const RAD = Math.PI / 180;
    const AXIAL_TILT = 23.4 * RAD;
    const view = { latitude: GLOBE.focus.latitude, longitude: GLOBE.focus.longitude };
    let lastTurn = 0;

    // Rows of the matrix going from the planet's own axes to the screen, with (latitude, longitude) at the centre.
    // Sent as is, WebGL reads it by columns: the shader gets the inverse, from the screen to the planet.
    function rotationTowards(latitude, longitude) {
        const [sinLat, cosLat] = [Math.sin(latitude * RAD), Math.cos(latitude * RAD)];
        const [sinLon, cosLon] = [Math.sin(longitude * RAD), Math.cos(longitude * RAD)];
        const [sinTilt, cosTilt] = [Math.sin(AXIAL_TILT), Math.cos(AXIAL_TILT)];
        const right = [cosLon, 0, -sinLon];
        const up = [-sinLat * sinLon, cosLat, -sinLat * cosLon];
        return [
            ...right.map((value, axis) => value * cosTilt + up[axis] * sinTilt),
            ...up.map((value, axis) => value * cosTilt - right[axis] * sinTilt),
            cosLat * sinLon, sinLat, cosLat * cosLon,
        ];
    }

    // Eases towards GLOBE.focus the short way round, with a slow sway; scrolling turns the planet too
    function heroRotation(time, scrollY) {
        const elapsed = Math.min(0.1, Math.max(0, time - lastTurn));
        lastTurn = time;
        const step = reduceMotion ? 1 : 1 - Math.exp(-elapsed * 2.2);
        const turn = ((((GLOBE.focus.longitude - view.longitude + 180) % 360) + 360) % 360) - 180;
        view.longitude += turn * step;
        view.latitude += (GLOBE.focus.latitude - view.latitude) * step;
        if (reduceMotion) return rotationTowards(view.latitude, view.longitude);
        return rotationTowards(
            view.latitude + Math.sin(time * 0.23) * 1.5,
            view.longitude + Math.sin(time * 0.17) * 5 - (scrollY / cssHeight) * 45,
        );
    }

    const HIDDEN_PLANET = { position: [0, 0, 0, 0], light: 1 };

    function scrollLeft(scrollY) {
        return Math.max(0, root.scrollHeight - (scrollY + window.innerHeight));
    }

    function placePlanet(slot, offsetY, visibility, light) {
        const rect = slot.getBoundingClientRect();
        if (rect.width === 0) return HIDDEN_PLANET;
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2 + offsetY;
        const radius = (rect.width / 2) * 0.86;
        return {
            position: [centerX * pixelRatio, (cssHeight - centerY) * pixelRatio, radius * pixelRatio, visibility],
            light,
            isHero: slot === planetSlot,
            onScreen: { centerX, centerY, radius, visibility },
        };
    }

    // The planet leaves with the hero, then rises again as a horizon at the very end of the page
    function currentPlanet(scrollY) {
        if (planetSlot) {
            const rect = planetSlot.getBoundingClientRect();
            const center = (rect.top + rect.height / 2) / cssHeight; // 0: top of the screen, 1: bottom
            const visibility = reduceMotion ? Number(rect.bottom > 0) : smoothstep(-0.6, 0.2, center);
            if (visibility > 0) return placePlanet(planetSlot, scrollY * heroParallax, visibility, planetLights.hero);
        }
        const remaining = scrollLeft(scrollY) / cssHeight;
        if (horizonSlot && remaining < 1) {
            const visibility = reduceMotion ? 1 : 1 - smoothstep(0.1, 0.9, remaining);
            return placePlanet(horizonSlot, remaining * cssHeight * HORIZON_PARALLAX, visibility, planetLights.horizon);
        }
        return HIDDEN_PLANET;
    }

    // Fills in the nebula colours around the section in the middle of the screen, returns its edges
    function updateNebula() {
        const FAR = 1e5;
        if (!sections.length) {
            nebulaColors.set([...DEFAULT_NEBULA, ...DEFAULT_NEBULA, ...DEFAULT_NEBULA]);
            return [FAR, -FAR];
        }
        const middle = cssHeight / 2;
        let index = sections.findIndex((section) => section.getBoundingClientRect().bottom > middle);
        if (index === -1) index = sections.length - 1;
        const previous = Math.max(0, index - 1);
        const next = Math.min(sections.length - 1, index + 1);
        [previous, index, next].forEach((section, slot) => nebulaColors.set(sectionColors[section], slot * 3));

        const rect = sections[index].getBoundingClientRect();
        return [
            previous === index ? FAR : cssHeight - rect.top,
            next === index ? -FAR : cssHeight - rect.bottom,
        ];
    }

    function glowTarget(scrollY) {
        // Brightest around the hero and at the end of the page, quieter behind the long sections
        const progress = scrollY / cssHeight;
        const fromBottom = scrollLeft(scrollY) / cssHeight;
        return Math.max(1 - smoothstep(0, 1.2, progress), 1 - smoothstep(0, 1, fromBottom), 0.7);
    }

    function draw(time) {
        const scrollY = window.scrollY;

        glow += (glowTarget(scrollY) - glow) * (reduceMotion ? 1 : 0.05);
        pointer.x += (pointer.targetX - pointer.x) * 0.05;
        pointer.y += (pointer.targetY - pointer.y) * 0.05;

        gl.uniform1f(uniforms.uPixelRatio, pixelRatio);
        gl.uniform2f(uniforms.uViewport, cssWidth, cssHeight);
        gl.uniform1f(uniforms.uTime, time);
        gl.uniform1f(uniforms.uScroll, reduceMotion ? 0 : scrollY);
        gl.uniform2f(uniforms.uPointer, pointer.x, pointer.y);
        const planet = currentPlanet(scrollY);
        gl.uniform4fv(uniforms.uPlanet, planet.position);
        gl.uniform1f(uniforms.uPlanetLight, planet.light);
        const rotation = planet.isHero ? heroRotation(time, scrollY) : rotationTowards(18, reduceMotion ? 10 : 10 - time * 1.2);
        gl.uniformMatrix3fv(uniforms.uRotation, false, rotation);
        gl.uniform2fv(uniforms.uBoundary, updateNebula());
        gl.uniform3fv(uniforms.uNebula, nebulaColors);
        gl.uniform1f(uniforms.uWarp, warp);
        gl.uniform1f(uniforms.uGlow, glow);
        gl.uniform1f(uniforms.uTheme, theme);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        if (!canvas.classList.contains('is-ready')) canvas.classList.add('is-ready');
        if (GLOBE.onDraw) GLOBE.onDraw(planet.isHero ? { ...planet.onScreen, rotation } : null);
    }

    /*---| Rendering |---*/

    let rafId = 0;
    let lastFrame = performance.now();
    let lastDraw = 0;
    let slowFrames = 0;

    function loop(now) {
        rafId = requestAnimationFrame(loop);
        const delta = now - lastFrame;
        lastFrame = now;

        const scrollY = window.scrollY;
        const speed = Math.abs(scrollY - lastScroll) / Math.max(1, delta); // px per ms
        if (scrollY !== lastScroll) {
            lastScroll = scrollY;
            lastActivity = now;
        }

        // Only fast jumps (navigation links) stretch the stars, normal reading does not
        const warpTarget = smoothstep(2.5, 11, speed);
        warp += (warpTarget - warp) * (1 - Math.exp(-delta / (warpTarget > warp ? 90 : 260)));
        if (warp < 0.002) warp = 0;

        // At most 60 fps (high refresh rate screens), 30 fps once nothing moves: enough for the twinkling
        const idle = now - lastActivity > 1200;
        if (now - lastDraw < (idle ? 32 : 15)) return;
        lastDraw = now;

        // Too many slow frames: render at a lower resolution
        if (!idle && delta < 250) {
            slowFrames = delta > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
            if (slowFrames > 45 && quality > 0.5) {
                quality = Math.max(0.5, quality - 0.25);
                slowFrames = 0;
                resize();
            }
        }

        draw(now / 1000);
    }

    // Reduced motion: no animation loop, one still frame redrawn on scroll and resize
    let pending = false;
    function requestStill() {
        if (pending) return;
        pending = true;
        requestAnimationFrame(() => {
            pending = false;
            draw(12);
        });
    }

    // Drawn at once, so the theme switch (an animated view transition in main.js) shows the new sky
    document.addEventListener('themechange', (event) => {
        theme = event.detail === 'light' ? 1 : 0;
        draw(reduceMotion ? 12 : performance.now() / 1000);
    });

    resize();
    window.addEventListener('resize', () => {
        resize();
        if (reduceMotion) requestStill();
    });

    if (reduceMotion) {
        window.addEventListener('scroll', requestStill, { passive: true });
        GLOBE.redraw = requestStill;
        requestStill();
    } else {
        window.addEventListener('pointermove', (event) => {
            if (event.pointerType !== 'mouse') return;
            pointer.targetX = (event.clientX / window.innerWidth) * 2 - 1;
            pointer.targetY = -((event.clientY / window.innerHeight) * 2 - 1);
            lastActivity = performance.now();
        }, { passive: true });
        rafId = requestAnimationFrame(loop);
    }

    // The GPU can drop the context (driver reset, too many tabs): switch to the CSS fallback
    canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        cancelAnimationFrame(rafId);
        fallback();
    });

    root.classList.add('has-webgl');
})();
