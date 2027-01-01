/*
 * Main script, loaded with `defer`: the DOM is ready when it runs.
 * Every module checks for its own elements, so the file is shared by all pages.
 */

/*---| Page language |---*/
// French at the root, English in /en/, Dutch in /nl/: the scripts' texts follow <html lang>.
// Also used by widgets.js, which is loaded after this file.
const PAGE_LANG = ['en', 'nl'].includes(document.documentElement.lang) ? document.documentElement.lang : 'fr';

/*---| Contact e-mail |---*/
// The address is stored reversed and rebuilt at runtime, so it never appears in plain text
// in the HTML or in the repository. This stops address-harvesting bots, not a human reading the code.
const CONTACT_EMAIL = ['moc.liamg', '00313zednanref.leakcim']
    .map((part) => [...part].reverse().join(''))
    .reverse()
    .join('@');

(function initEmailSlots() {
    document.querySelectorAll('[data-email-slot]').forEach((slot) => {
        const link = document.createElement('a');
        link.className = 'email-link';
        link.href = `mailto:${CONTACT_EMAIL}`;
        link.textContent = CONTACT_EMAIL;
        slot.replaceChildren(link);
    });
})();

/*---| Mobile menu |---*/
(function initMobileMenu() {
    const header = document.querySelector('.site-header');
    const openBtn = document.querySelector('.menu-toggle');
    if (!header || !openBtn) return;

    const closeBtn = header.querySelector('.menu-close');
    const mobileQuery = window.matchMedia('(max-width: 960px)');

    function setOpen(open) {
        header.classList.toggle('is-open', open);
        openBtn.setAttribute('aria-expanded', String(open));
    }

    openBtn.addEventListener('click', () => {
        setOpen(true);
        if (closeBtn) closeBtn.focus();
    });

    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            setOpen(false);
            openBtn.focus();
        });
    }

    // Choosing a link closes the menu
    header.querySelectorAll('.site-header__panel a').forEach((link) => {
        link.addEventListener('click', () => {
            if (mobileQuery.matches) setOpen(false);
        });
    });

    // Click on the dimmed backdrop (header pseudo-element) or Escape key
    header.addEventListener('click', (event) => {
        if (event.target === header && header.classList.contains('is-open')) setOpen(false);
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && header.classList.contains('is-open')) {
            setOpen(false);
            openBtn.focus();
        }
    });

    mobileQuery.addEventListener('change', () => setOpen(false));
})();

/*---| Light / dark theme button |---*/
// The theme itself is set by theme.js (THEME). The new one is revealed by a disc growing from the
// button, like an eclipse; without view transitions, or with reduced motion, it simply switches.
(function initThemeToggle() {
    const button = document.querySelector('[data-theme-toggle]');
    if (!button || typeof THEME === 'undefined') return;

    const LABELS = {
        fr: { light: 'Passer en mode clair (carte du ciel)', dark: 'Passer en mode sombre (ciel de nuit)' },
        en: { light: 'Switch to light mode (star chart)', dark: 'Switch to dark mode (night sky)' },
        nl: { light: 'Lichte modus (sterrenkaart)', dark: 'Donkere modus (nachthemel)' },
    }[PAGE_LANG];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = () => (THEME.current === 'light' ? 'dark' : 'light');

    function updateLabel() {
        button.setAttribute('aria-label', LABELS[next()]);
        button.title = LABELS[next()];
    }
    updateLabel();
    document.addEventListener('themechange', updateLabel);

    button.addEventListener('click', () => {
        const theme = next();
        if (reduceMotion || !document.startViewTransition) {
            THEME.set(theme);
            return;
        }
        const rect = button.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
        const transition = document.startViewTransition(() => THEME.set(theme));
        transition.ready.then(() => {
            document.documentElement.animate(
                { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
                { duration: 800, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', pseudoElement: '::view-transition-new(root)' },
            );
        });
    });
})();

/*---| Scroll reveal |---*/
(function initReveal() {
    const items = document.querySelectorAll('.reveal');
    if (!items.length) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || !('IntersectionObserver' in window)) {
        items.forEach((el) => el.classList.add('is-visible'));
        return;
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const el = entry.target;
            el.classList.add('is-visible');
            observer.unobserve(el);
            // Once revealed, the element gets its own transitions back (hover, etc.)
            el.addEventListener('transitionend', () => el.classList.remove('reveal', 'is-visible'), { once: true });
        });
    }, { rootMargin: '0px 0px -12% 0px' });

    items.forEach((el) => observer.observe(el));
})();

/*---| Main projects carousel |---*/
(function initCarousel() {
    const track = document.querySelector('.project-carousel__track');
    if (!track) return;

    const slides = track.querySelectorAll('.project-slide');
    const dots = document.querySelectorAll('.carousel-dot');
    const prevBtn = document.querySelector('.carousel-arrow--prev');
    const nextBtn = document.querySelector('.carousel-arrow--next');
    let currentIndex = 0;

    function update() {
        track.style.transform = `translateX(-${currentIndex * 100}%)`;

        slides.forEach((slide, index) => {
            const active = index === currentIndex;
            slide.classList.toggle('is-active', active);
            // Links in hidden slides must not be reachable with the keyboard
            slide.inert = !active;
        });

        dots.forEach((dot, index) => {
            const active = index === currentIndex;
            dot.classList.toggle('is-active', active);
            if (active) dot.setAttribute('aria-current', 'true');
            else dot.removeAttribute('aria-current');
        });
    }

    function goTo(index) {
        currentIndex = (index + slides.length) % slides.length;
        update();
    }

    nextBtn.addEventListener('click', () => goTo(currentIndex + 1));
    prevBtn.addEventListener('click', () => goTo(currentIndex - 1));
    dots.forEach((dot, index) => dot.addEventListener('click', () => goTo(index)));

    // Touch navigation (swipe)
    let touchStartX = 0;
    track.addEventListener('touchstart', (event) => {
        touchStartX = event.changedTouches[0].screenX;
    }, { passive: true });

    track.addEventListener('touchend', (event) => {
        const delta = event.changedTouches[0].screenX - touchStartX;
        if (delta < -50) goTo(currentIndex + 1);
        if (delta > 50) goTo(currentIndex - 1);
    });

    update();
})();

/*---| University projects: open / close, filter by skill |---*/
(function initTimeline() {
    const timeline = document.querySelector('.timeline');
    if (!timeline) return;

    timeline.querySelectorAll('.timeline__toggle').forEach((button) => {
        const details = document.getElementById(button.getAttribute('aria-controls'));
        const card = button.closest('.timeline__card');
        details.hidden = true;
        button.addEventListener('click', () => {
            const open = card.classList.toggle('is-open');
            details.hidden = !open;
            button.setAttribute('aria-expanded', String(open));
        });
    });

    const filters = document.querySelectorAll('.timeline-filter__button');
    filters.forEach((filter) => filter.addEventListener('click', () => {
        filters.forEach((other) => other.setAttribute('aria-pressed', String(other === filter)));
        const skill = filter.dataset.filter;

        // Bottom to top, so a school without any project left is hidden too
        let anyInPeriod = false;
        [...timeline.children].reverse().forEach((item) => {
            if (item.classList.contains('timeline__period')) {
                item.hidden = !anyInPeriod;
                anyInPeriod = false;
            } else {
                item.hidden = skill !== 'all' && item.dataset.skill !== skill;
                anyInPeriod = anyInPeriod || !item.hidden;
            }
        });
    }));
})();

/*---| Links that pre-fill the contact subject (e.g. "Demande de CV") |---*/
(function initSubjectPrefill() {
    const subject = document.getElementById('contact-subject');
    if (!subject) return;

    document.querySelectorAll('[data-prefill-subject]').forEach((link) => {
        link.addEventListener('click', () => {
            if (!subject.value) subject.value = link.dataset.prefillSubject;
        });
    });
})();

/*---| Contact form (Web3Forms) |---*/
(function initContactForm() {
    const form = document.getElementById('contact-form');
    if (!form) return;

    const status = form.querySelector('.form-status');
    const submitBtn = form.querySelector('button[type="submit"]');
    const accessKey = form.querySelector('input[name="access_key"]');
    const captcha = initCaptcha(form.querySelector('.form-captcha'));

    const TEXT = {
        fr: {
            subjectTag: '[Portfolio]',
            captchaMissing: `La vérification anti-spam n'a pas pu se charger. Vous pouvez m'écrire directement à ${CONTACT_EMAIL}.`,
            captchaRequired: 'Merci de valider la vérification anti-spam avant l\'envoi.',
            sending: 'Envoi en cours…',
            sent: 'Merci, votre message a bien été envoyé.',
            failed: `L'envoi a échoué. Vous pouvez m'écrire directement à ${CONTACT_EMAIL}.`,
        },
        en: {
            subjectTag: '[Portfolio EN]', // the tag shows which language to reply in
            captchaMissing: `The anti-spam check could not load. You can email me directly at ${CONTACT_EMAIL}.`,
            captchaRequired: 'Please complete the anti-spam check before sending.',
            sending: 'Sending…',
            sent: 'Thank you, your message has been sent.',
            failed: `Your message could not be sent. You can email me directly at ${CONTACT_EMAIL}.`,
        },
        nl: {
            subjectTag: '[Portfolio NL]',
            captchaMissing: `De anti-spamcontrole kon niet worden geladen. Je kunt me ook rechtstreeks mailen op ${CONTACT_EMAIL}.`,
            captchaRequired: 'Rond eerst de anti-spamcontrole af voordat je je bericht verstuurt.',
            sending: 'Bezig met versturen…',
            sent: 'Bedankt, je bericht is verstuurd.',
            failed: `Het versturen is mislukt. Je kunt me ook rechtstreeks mailen op ${CONTACT_EMAIL}.`,
        },
    }[PAGE_LANG];

    function setStatus(message, type) {
        status.textContent = message;
        status.className = 'form-status' + (type ? ` is-${type}` : '');
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const data = Object.fromEntries(new FormData(form));
        if (data.botcheck) return; // honeypot filled in: sent by a bot

        // Until the Web3Forms key is set, fall back to the visitor's mail client
        if (!accessKey || !accessKey.value || accessKey.value.startsWith('YOUR_')) {
            const body = `${data.message}\n\n${data.name} (${data.email})`;
            window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(data.subject)}&body=${encodeURIComponent(body)}`;
            return;
        }

        if (captcha) {
            if (!captcha.isReady()) {
                setStatus(TEXT.captchaMissing, 'error');
                return;
            }
            const token = captcha.getToken();
            if (!token) {
                setStatus(TEXT.captchaRequired, 'error');
                return;
            }
            data['h-captcha-response'] = token;
        }

        data.subject = `${TEXT.subjectTag} ${data.subject}`;
        submitBtn.disabled = true;
        setStatus(TEXT.sending);

        try {
            const response = await fetch(form.action, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify(data),
            });
            const result = await response.json();

            if (!response.ok || !result.success) throw new Error(result.message);

            form.reset();
            setStatus(TEXT.sent, 'success');
        } catch (error) {
            setStatus(TEXT.failed, 'error');
        } finally {
            submitBtn.disabled = false;
            // A captcha token is single-use: ask for a new check before any other message
            if (captcha) captcha.reset();
        }
    });

    /*
     * hCaptcha, loaded only when the form gets close to the viewport so that visitors who never
     * reach it don't contact hCaptcha at all. Web3Forms rejects submissions without a valid token
     * once hCaptcha is enabled in its dashboard.
     */
    function initCaptcha(container) {
        if (!container) return null;

        const SCRIPT_URL = `https://js.hcaptcha.com/1/api.js?render=explicit&recaptchacompat=off&hl=${PAGE_LANG}&onload=onHCaptchaLoad`;
        const NORMAL_WIDTH = 303; // width of the "normal" widget, in px
        let widgetId = null;
        let widgetTheme = null;
        let requested = false;

        const currentTheme = () => (typeof THEME === 'undefined' ? 'dark' : THEME.current);

        // hCaptcha cannot recolour a widget: for another theme, it is removed and drawn again
        function draw() {
            if (widgetId !== null) window.hcaptcha.remove(widgetId);
            widgetTheme = currentTheme();
            widgetId = window.hcaptcha.render(container, {
                sitekey: container.dataset.sitekey,
                theme: widgetTheme,
                size: container.clientWidth < NORMAL_WIDTH ? 'compact' : 'normal',
            });
        }
        window.onHCaptchaLoad = draw;

        // A check already passed is kept: the widget then takes the new theme at the next reset
        document.addEventListener('themechange', () => {
            if (widgetId !== null && widgetTheme !== currentTheme() && !window.hcaptcha.getResponse(widgetId)) draw();
        });

        function load() {
            if (requested) return;
            requested = true;
            const script = document.createElement('script');
            script.src = SCRIPT_URL;
            script.async = true;
            document.head.append(script);
        }

        if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver((entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                observer.disconnect();
                load();
            }, { rootMargin: '400px 0px' });
            observer.observe(form);
        } else {
            load();
        }
        // A visitor who jumps straight to a field (e.g. via the "#contact" link) also triggers it
        form.addEventListener('focusin', load, { once: true });

        return {
            isReady: () => widgetId !== null,
            getToken: () => (widgetId !== null ? window.hcaptcha.getResponse(widgetId) : ''),
            reset: () => {
                if (widgetId === null) return;
                if (widgetTheme !== currentTheme()) draw();
                else window.hcaptcha.reset(widgetId);
            },
        };
    }
})();
