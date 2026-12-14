/*
 * Scroll and entrance motion: Lenis smooth scrolling, GSAP ScrollTrigger transitions,
 * active section in the navigation.
 *
 * Everything here is an enhancement: with reduced motion, or if GSAP did not load,
 * content is shown as is and anchors use native scrolling.
 */
(function initMotion() {
    const introItems = document.querySelectorAll('[data-intro]');
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const { gsap, ScrollTrigger, Lenis } = window;

    // Shows the hero right away (no animation) and cancels the CSS failsafe
    function showIntro() {
        introItems.forEach((el) => {
            el.style.animation = 'none';
            el.style.opacity = '1';
        });
    }

    if (!gsap || !ScrollTrigger) {
        showIntro();
        return;
    }
    gsap.registerPlugin(ScrollTrigger);

    /*---| Smooth scrolling |---*/
    let lenis = null;
    if (!reduceMotion && Lenis) {
        lenis = new Lenis({ lerp: 0.1, autoRaf: false });
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add((time) => lenis.raf(time * 1000));
        gsap.ticker.lagSmoothing(0);
    }

    // In-page links go through Lenis (it applies the sections' scroll-margin-top, i.e. the header height)
    document.addEventListener('click', (event) => {
        if (!lenis || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) return;
        const link = event.target.closest('a[href^="#"]');
        if (!link) return;
        const id = link.getAttribute('href');
        const target = id.length > 1 && document.getElementById(id.slice(1));
        if (!target) return;

        event.preventDefault();
        lenis.scrollTo(target);
        history.pushState(null, '', id);
        // Keeps keyboard navigation in sync with the new position
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
    });

    /*---| Active section in the navigation |---*/
    document.querySelectorAll('.main-nav__link[href^="#"]').forEach((link) => {
        const section = document.getElementById(link.getAttribute('href').slice(1));
        if (!section) return;
        ScrollTrigger.create({
            trigger: section,
            start: 'top center',
            end: 'bottom center',
            onToggle: (self) => {
                link.classList.toggle('is-active', self.isActive);
                if (self.isActive) link.setAttribute('aria-current', 'true');
                else link.removeAttribute('aria-current');
            },
        });
    });

    // Opening a project card or loading late content changes the page height
    const main = document.querySelector('.site-main');
    if (main && 'ResizeObserver' in window) {
        let timer = 0;
        new ResizeObserver(() => {
            clearTimeout(timer);
            timer = setTimeout(() => ScrollTrigger.refresh(), 200);
        }).observe(main);
    }

    if (reduceMotion) {
        showIntro();
        return;
    }

    /*---| Hero entrance |---*/
    if (introItems.length) {
        introItems.forEach((el) => { el.style.animation = 'none'; });
        const intro = gsap.timeline({ defaults: { ease: 'power3.out' }, delay: 0.15 });
        intro
            .fromTo('[data-intro="line"]',
                { yPercent: 115, autoAlpha: 1 },
                { yPercent: 0, duration: 1.1, stagger: 0.12 })
            .fromTo('[data-intro="fade"]',
                { autoAlpha: 0, y: 24 },
                { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.08 }, '-=0.65');
    }

    /*---| From one section to the next |---*/
    // The section being left recedes while the next one draws its divider and its heading
    const pageSections = gsap.utils.toArray('.hero, .section');
    pageSections.slice(0, -1).forEach((section) => {
        gsap.to(section.querySelector('.hero__inner, .section__inner'), {
            opacity: 0, // not autoAlpha: its links must stay reachable with the keyboard
            scale: 0.95,
            y: -40,
            transformOrigin: '50% 100%',
            ease: 'power1.in',
            scrollTrigger: { trigger: section, start: 'bottom 45%', end: 'bottom 5%', scrub: true },
        });
    });

    gsap.utils.toArray('.section').forEach((section) => {
        gsap.fromTo(section, { '--divider': 0 }, {
            '--divider': 1,
            ease: 'none',
            scrollTrigger: { trigger: section, start: 'top 95%', end: 'top 45%', scrub: true },
        });
    });

    /*---| Section headings: revealed once |---*/
    gsap.utils.toArray('.section-head').forEach((head) => {
        if (head.closest('.reveal')) return; // already animated with its card
        const eyebrow = head.querySelector('.section-head__eyebrow');
        const title = head.querySelector('.section-head__title');

        // The title slides up from behind its own baseline, like the name on the home section
        gsap.timeline({ scrollTrigger: { trigger: head, start: 'top 85%', once: true } })
            .from(eyebrow, { autoAlpha: 0, x: -20, duration: 0.6, ease: 'power2.out' })
            .fromTo(eyebrow, { '--eyebrow-line': 0 }, { '--eyebrow-line': 1, duration: 0.9, ease: 'power3.out' }, '<')
            .fromTo(title,
                { clipPath: 'inset(0% 0% 100% 0%)', y: '0.9em' },
                { clipPath: 'inset(0% 0% -20% 0%)', y: 0, duration: 1, ease: 'power3.out', clearProps: 'clipPath,transform' }, '-=0.5');
    });

    /*---| Cards: light following the pointer |---*/
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        document.querySelectorAll('.tile, .skill-card, .education-card, .showcase').forEach((card) => {
            card.classList.add('has-spotlight');
            card.addEventListener('pointermove', (event) => {
                const rect = card.getBoundingClientRect();
                card.style.setProperty('--spot-x', `${event.clientX - rect.left}px`);
                card.style.setProperty('--spot-y', `${event.clientY - rect.top}px`);
            }, { passive: true });
        });
    }

    /*---| Projects timeline: the line fills up while scrolling |---*/
    const timeline = document.querySelector('.timeline');
    if (timeline) {
        gsap.fromTo(timeline, { '--progress': 0 }, {
            '--progress': 1,
            ease: 'none',
            scrollTrigger: { trigger: timeline, start: 'top 70%', end: 'bottom 70%', scrub: true },
        });
    }
})();
