/*
 * Light or dark theme. Loaded without `defer` in <head>, so the theme is set before the page is drawn
 * and never flashes. The visitor's choice is kept in localStorage (no cookie); without one, the
 * system setting decides, and a change of the system setting is followed while the page is open.
 *
 * THEME is shared with main.js (the button) and read by background.js and widgets.js, which listen
 * for the `themechange` event on document.
 */
const THEME = (function initTheme() {
    const root = document.documentElement;
    const KEY = 'theme';
    const COLORS = { dark: '#0b0b0c', light: '#f3ecdf' }; // browser interface colour (mobile address bar)
    const systemLight = window.matchMedia('(prefers-color-scheme: light)');

    function stored() {
        try {
            const value = localStorage.getItem(KEY);
            return value === 'light' || value === 'dark' ? value : null;
        } catch {
            return null; // storage blocked: follow the system
        }
    }

    function apply(theme) {
        root.dataset.theme = theme;
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLORS[theme]);
        document.dispatchEvent(new CustomEvent('themechange', { detail: theme }));
    }

    const preferred = () => stored() || (systemLight.matches ? 'light' : 'dark');

    apply(preferred());

    systemLight.addEventListener('change', (event) => {
        if (!stored()) apply(event.matches ? 'light' : 'dark');
    });

    // Back button: the browser may show the page as it was left, before the theme was changed on another one
    window.addEventListener('pageshow', (event) => {
        if (event.persisted && preferred() !== root.dataset.theme) apply(preferred());
    });

    return {
        get current() {
            return root.dataset.theme;
        },
        // Chosen with the button: remembered for the next visits
        set(theme) {
            try {
                localStorage.setItem(KEY, theme);
            } catch {
                /* storage blocked: the choice lasts until the page is left */
            }
            apply(theme);
        },
    };
})();
