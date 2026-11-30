const paths={
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 truck:'<path d="M3 5.5h11v11H3zM14 9h3.8l3.2 4v3.5h-2M14 16.5h1.4M5 16.5H3"/><circle cx="7" cy="17.5" r="2"/><circle cx="17.2" cy="17.5" r="2"/>',
 history:'<path d="M3 10a9 9 0 1 1 1.6 7.5M3 4.8v5.5h5.5M12 7v5l3.4 2"/>',
 flask:'<path d="M9 3h6m-5 0v6l-6 9.1A1.8 1.8 0 0 0 5.6 21h12.8a1.8 1.8 0 0 0 1.6-2.9L14 9V3M7 15h10"/>',
 pin:'<path d="M19.5 10c0 5.1-7.5 11-7.5 11s-7.5-5.9-7.5-11a7.5 7.5 0 1 1 15 0Z"/><circle cx="12" cy="10" r="2.6"/>',
 clock:'<circle cx="12" cy="12" r="8.6"/><path d="M12 7v5l3.4 1.8"/>',
 pause:'<rect x="6.5" y="5" width="3.4" height="14" rx=".65" fill="currentColor" stroke="none"/><rect x="14.1" y="5" width="3.4" height="14" rx=".65" fill="currentColor" stroke="none"/>',
 play:'<path d="m7 4.8 12 7.2-12 7.2z" fill="currentColor" stroke="none"/>',
 cube:'<path d="m12 2.5 8.6 4.9v9.2L12 21.5l-8.6-4.9V7.4zM3.4 7.4l8.6 5 8.6-5M12 12.4v9.1"/>',
 layers:'<path d="m12 3 9 5-9 5-9-5zM3.5 12l8.5 4.7 8.5-4.7M3.5 16l8.5 4.7 8.5-4.7"/>',
 plan:'<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="2"/><path d="M9.5 3.5v9h11M9.5 17v3.5"/>',
 expand:'<path d="M8.5 4H4v4.5m11-4.5h5v4.5M4 15.5V20h4.5m7 0H20v-4.5"/>',
 shrink:'<path d="M4 8.5h4.5V4m11 4.5H15V4M8.5 20v-4.5H4M20 15.5h-4.5V20"/>',
 video:'<rect x="3" y="6" width="12" height="12" rx="2.4"/><path d="m15 10 6-3.5v11L15 14z"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
 focus:'<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3"/><circle cx="12" cy="12" r="3.4"/>',
 mouse:'<rect x="6" y="2.5" width="12" height="19" rx="6"/><path d="M12 6v3.2"/>',
 dock:'<path d="m2.5 9 9.5-6 9.5 6M4 8.5v12h16v-12M7 20v-9h10v9M7 14h10M7 17h10"/>',
 boxes:'<path d="m8 4 4-2 4 2v5l-4 2-4-2zM8 4l4 2 4-2m-4 2v5m-9 2 4-2 4 2v5l-4 2-4-2zm0 0 4 2 4-2m-4 2v5m6-7 4-2 4 2v5l-4 2-4-2zm0 0 4 2 4-2m-4 2v5"/>',
 outbound:'<path d="M3 18.5h7.4a3 3 0 0 0 2.6-1.5l4.8-8.4a3 3 0 0 1 2.6-1.5H21M16.8 3l4.3 4.2-4.3 4.1"/><circle cx="4" cy="18.5" r="2.5" fill="white"/>',
 check:'<path d="m5 12 4.5 4.5L19 7"/>',dot:'<circle cx="12" cy="12" r="3.4" fill="currentColor" stroke="none"/>',
 search:'<circle cx="10.5" cy="10.3" r="6.8"/><path d="m15.5 15.5 5.1 5.1"/>',
 filter:'<path d="M3 6h18M6 12h12m-9 6h6"/>',down:'<path d="m6.5 9.5 5.5 5 5.5-5"/>',
 left:'<path d="m14.5 5-7 7 7 7"/>',
 route:'<circle cx="5.5" cy="5.5" r="2.2"/><circle cx="18.5" cy="18.5" r="2.2"/><path d="M8 5.5h6.5a3.4 3.4 0 0 1 0 6.8h-5a3.2 3.2 0 0 0 0 6.4H16"/>',
 box:'<path d="m12 3 8.5 4.7v8.6L12 21l-8.5-4.7V7.7zM3.5 7.7l8.5 4.7 8.5-4.7M12 12.4V21M8 5.1l8.6 4.7v3.2"/>',
 list:'<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>'
};
export const icon=n=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">'+(paths[n]||"")+'</svg>';
export function hydrateIcons(root=document){for(const el of root.querySelectorAll("[data-icon]"))el.outerHTML=icon(el.dataset.icon);}

