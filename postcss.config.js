import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import reducedMotion from './scripts/lib/reduced-motion.mjs';

export default {
  plugins: [
    tailwindcss(),
    autoprefixer(),
    // last: every reduced-motion block also under the site's own Motion: Reduced
    reducedMotion(),
  ],
}
