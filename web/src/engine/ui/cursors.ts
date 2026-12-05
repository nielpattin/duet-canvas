// Custom cursors that CSS has no keyword for, matching the reference editor.
const ROTATE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20">
<path d="M10 3.5a6.5 6.5 0 1 1-6.2 8.6" fill="none" stroke="#1d1d1d" stroke-width="4" stroke-linecap="round"/>
<path d="M10 3.5a6.5 6.5 0 1 1-6.2 8.6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
<path d="M4.1 8.1 3.3 12.6l4.5-.8" fill="none" stroke="#1d1d1d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M4.1 8.1 3.3 12.6l4.5-.8" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

export const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(ROTATE_SVG)}") 10 10, grab`;
