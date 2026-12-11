# Third-party libraries

Official builds, copied unmodified from npm (except the source map comment removed from Lenis).
Served from this repository so the Content Security Policy only has to allow the site itself.

| File | Package | Version | License |
|---|---|---|---|
| `gsap.min.js` | [gsap](https://www.npmjs.com/package/gsap) | 3.15.1 | [GSAP Standard "No Charge" License](https://gsap.com/standard-license) |
| `ScrollTrigger.min.js` | [gsap](https://www.npmjs.com/package/gsap) | 3.15.1 | [GSAP Standard "No Charge" License](https://gsap.com/standard-license) |
| `lenis.min.js` | [lenis](https://www.npmjs.com/package/lenis) | 1.3.30 | MIT, see `lenis.LICENSE.txt` |

To update: `npm pack gsap lenis`, then copy the files from each package's `dist/` folder.
