// Developed by Builtify.

/**
 * Tailwind `content` glob for consuming apps.
 * Apps add this to their tailwind.config.js so utility classes used inside
 * `@vomp/ui` components are kept in the final CSS bundle.
 */
const path = require('path');

// Use __dirname (this file lives at packages/ui/tailwind-content.cjs)
// so we never need to resolve package.json across exports boundaries.
module.exports = [path.join(__dirname, 'src/**/*.{ts,tsx}')];
