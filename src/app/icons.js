import { ROLES, roleOf, rolePortrait } from './catalog.js';
import { $, E, clock, download, id } from './dom.js';
import { lang, roleName, stageShort, t } from './i18n.js';
import { autoPortrait, portrait, project, squad, stageMeta, ui } from './state.js';

export const ICONS = {
 target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
 squad:'<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 4a3 3 0 0 1 0 6m1 4a5 5 0 0 1 3 5v2"/>',
 project:'<path d="M3 6h6l2 2h10v12H3Zm0 0V4h7l2 2h9v2"/>',
 flow:'<rect x="9" y="2" width="6" height="5"/><rect x="2" y="17" width="6" height="5"/><rect x="16" y="17" width="6" height="5"/><path d="M12 7v5H5v5m7-5h7v5"/>',
 terminal:'<rect x="2" y="3" width="20" height="18"/><path d="m6 8 4 4-4 4m7 0h5"/>',
 settings:'<path d="M4 6h16M4 12h16M4 18h16"/><rect x="7" y="4" width="3" height="4"/><rect x="15" y="10" width="3" height="4"/><rect x="8" y="16" width="3" height="4"/>',
 plus:'<path d="M12 4v16M4 12h16"/>',
 play:'<path d="m8 4 12 8-12 8Z"/>',
 pause:'<path d="M8 5v14M16 5v14"/>',
 stop:'<rect x="5" y="5" width="14" height="14"/>',
 arrow:'<path d="M3 12h18m-7-7 7 7-7 7"/>',
 chevron:'<path d="m9 5 7 7-7 7"/>',
 edit:'<path d="m14 5 5 5M4 20l1-6L16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L10 19Zm9 0h8"/>',
 copy:'<rect x="8" y="8" width="13" height="13"/><path d="M16 8V3H3v13h5"/>',
 check:'<path d="m4 12 5 5L20 6"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',
 file:'<path d="M5 2h9l5 5v15H5Zm9 0v6h5M8 12h8m-8 4h8"/>',
 shield:'<path d="m12 2 8 4v7c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
 lightning:'<path d="m13 2-9 12h7l-1 8 10-13h-7Z"/>',
 download:'<path d="M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5"/>',
 upload:'<path d="M12 17V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
 search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 trash:'<path d="M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
 layers:'<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
 code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
 info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v1"/>',
 board:'<rect x="3" y="3" width="18" height="18"/><path d="M9 3v18m6-18v18M3 8h6m0 6h6m0-8h6"/>',
 back:'<path d="M21 12H3m7-7-7 7 7 7"/>',
 link:'<path d="m9 15 6-6m-7 3-2 2a4 4 0 0 0 6 6l2-2m-4-12 2-2a4 4 0 0 1 6 6l-2 2"/>',
 eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>'
};
Object.assign(ICONS,{
 minus:'<path d="M4 12h16"/>',
 maximize:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
 lock:'<rect x="5" y="10" width="14" height="11"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 crown:'<path d="M4 18 2 6l6 5 4-8 4 8 6-5-2 12ZM4 21h16"/>',
 radio:'<circle cx="12" cy="12" r="2"/><path d="M7 7a7 7 0 0 0 0 10m10-10a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16"/>',
 flag:'<path d="M5 22V3m0 0h13l-3 5 3 5H5"/>',
 cpu:'<rect x="5" y="5" width="14" height="14"/><rect x="9" y="9" width="6" height="6"/><path d="M8 1v4m8-4v4M8 19v4m8-4v4M1 8h4m-4 8h4M19 8h4m-4 8h4"/>',
 screen:'<rect x="2" y="3" width="20" height="14"/><path d="M8 21h8m-4-4v4"/>'
});
export const icon=name=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]||ICONS.target}</svg>`;
// Agent Teams (meetup): camera, hang up and the person's own tile.
Object.assign(ICONS,{video:'<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 10 6-3.5v11L15 14"/>',leave:'<path d="M3 15.5c5-4.7 13-4.7 18 0l-2.4 2.4-3.4-1.6v-2.6a12 12 0 0 0-6.4 0v2.6l-3.4 1.6Z"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1.3-4.2 4.4-6 8-6s6.7 1.8 8 6"/>'});
Object.assign(ICONS,{
 move:'<path d="M12 3v18M3 12h18"/><path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
 hexagon:'<path d="M12 2 21 7v10l-9 5-9-5V7Z"/><path d="m12 7 4.5 2.5v5L12 17l-4.5-2.5v-5Z"/>',
 office:'<path d="M3 20h18M4 20V9l8-5 8 5v11"/><rect x="7.5" y="11" width="3.5" height="3"/><rect x="13" y="11" width="3.5" height="3"/><path d="M10 20v-3h4v3"/>',
 palette:'<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5S14 15 15 15h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
 book:'<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4Zm16 0h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6Z"/>',
 server:'<rect x="3" y="3" width="18" height="7"/><rect x="3" y="14" width="18" height="7"/><path d="M7 6.5h.01M7 17.5h.01M11 6.5h6m-6 11h6"/>',
 calendar:'<rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 3v4m8-4v4m-9 7h3m4 0h3m-10 4h3"/>',
 sparkle:'<path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2Z"/>',
 phone:'<rect x="7" y="2" width="10" height="20" rx="1.5"/><path d="M11 18h2"/>',
 database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'
});
// Agent map icons: 26 extra glyphs, same 24px stroke style as ICONS.
Object.assign(ICONS,{
 bug:'<rect x="7" y="8" width="10" height="12" rx="5"/><path d="M12 8v12M9 8a3 3 0 0 1 6 0M3 13h4m10 0h4M4 7l3 3m13-3-3 3M4 19l3-2m13 2-3-2"/>',
 rocket:'<path d="M12 2c3 2.5 4.5 6 4.5 10L14 17h-4l-2.5-5C7.5 8 9 4.5 12 2Z"/><circle cx="12" cy="9" r="1.6"/><path d="M8 13l-3 2 1 4 3-2m7-4 3 2-1 4-3-2m-5 1v4m2-4v5"/>',
 cog:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M4.9 4.9l2.1 2.1m10 10 2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="7"/>',
 cloud:'<path d="M7 19h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.4 1.5A3.3 3.3 0 0 0 7 19Z"/>',
 branch:'<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="7" r="2"/><path d="M6 7v10M18 9c0 5-12 3-12 8"/>',
 key:'<circle cx="7.5" cy="14.5" r="4.5"/><path d="m11 11 9-9m-4 4 3 3m-5-1 2 2"/>',
 wrench:'<path d="M15 3a5 5 0 0 0-4.6 7L3.5 17a2 2 0 0 0 3 3l7-6.9A5 5 0 0 0 21 9l-3 3-3-1-1-3 3-3a5 5 0 0 0-2-2Z"/>',
 hammer:'<path d="m14 6 4 4M12 4l3-2 7 7-2 3-3-3-2 2-3-3 2-2ZM12 8 3 17a2 2 0 0 0 3 3l9-9"/>',
 compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
 brain:'<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1Zm6 0a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/><path d="M9 9h3m0 4H9m6-4h-3m0 4h3"/>',
 robot:'<rect x="5" y="8" width="14" height="11" rx="2"/><circle cx="9.5" cy="13" r="1.3"/><circle cx="14.5" cy="13" r="1.3"/><path d="M12 8V4m-1 0h2M9.5 16.5h5M2 12v3m20-3v3"/>',
 paw:'<ellipse cx="12" cy="16" rx="4.5" ry="3.8"/><circle cx="6" cy="10" r="1.8"/><circle cx="9.5" cy="6" r="1.8"/><circle cx="14.5" cy="6" r="1.8"/><circle cx="18" cy="10" r="1.8"/>',
 bird:'<path d="M21 7l-3 1a4 4 0 0 0-7 2v1C7 11 4.5 9 3 6c-1 5 1 9 6 11-1 1-3 2-5 2 8 3 15-1 15-9V9Z"/><path d="M15 9h.01"/>',
 anchor:'<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 10h8M4 13c0 5 4 8 8 8s8-3 8-8M4 13h2m12 0h2"/>',
 star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9Z"/>',
 flame:'<path d="M12 22c4 0 7-2.7 7-7 0-5-4-7-5-12-2 2-3 4-3 6-1-1-2-2-2-3-2 2-4 5-4 9 0 4.3 3 7 7 7Z"/><path d="M12 22c-2 0-3-1.5-3-3.5 0-2.5 3-4 3-6.5 1.5 2 3 3.5 3 6.5 0 2-1 3.5-3 3.5Z"/>',
 atom:'<circle cx="12" cy="12" r="1.5"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>',
 puzzle:'<path d="M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4h-4a2 2 0 1 0-4 0H4v-4a2 2 0 1 0 0-4Z"/>',
 flask:'<path d="M9 3h6M10 3v6L4 19a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7 15h10"/>',
 satellite:'<g transform="rotate(-45 11 13)"><rect x="9" y="10" width="4" height="6"/><rect x="2" y="11" width="5" height="4"/><rect x="15" y="11" width="5" height="4"/><path d="M7 13h2m4 0h2M11 16v3"/></g><path d="M16 3a5 5 0 0 1 5 5M16 6.5a1.5 1.5 0 0 1 1.5 1.5"/>',
 package:'<path d="M12 2 3 7v10l9 5 9-5V7Z"/><path d="m3 7 9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
 braces:'<path d="M8 3H7a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h1m8-18h1a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-1"/>',
 chart:'<path d="M3 3v18h18"/><path d="m7 15 4-5 3 3 5-7"/>',
 chat:'<path d="M4 4h16v12H9l-5 4Z"/><path d="M8 9h8m-8 3h5"/>',
 fingerprint:'<path d="M12 11v4c0 2 .5 4 1.5 6M8.5 13c0 3 .5 5.5 1.5 8M15.5 14c0 2-.2 3.5-.5 5M5.5 16c-.3-1.3-.5-2.7-.5-4a7 7 0 0 1 14 0v2M8.5 10a3.5 3.5 0 0 1 7 0v2"/>'
});
Object.assign(ICONS,{
 wheel:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M3 12h6.5m5 0H21m-9 2.5V21"/>',
 guard:'<g transform="translate(0 1.2)"><path d="M3 9.8 7.5 5.4 7 .5l2.9 3.2.9-3.5 1.1 2.3c1.2 1.4 3.1 2.4 4.9 3.1l.3 1.3 1.2 1.1c1.5.3 2.7.6 3.9.9.8.4.7 1.4.1 1.8l-1 .7h-2.7l1.5.9-.3.9h-5.4c-1 1.8-2.9 3.8-4 6.6Z"/><path d="M.6 11.5 8 21.4"/><circle cx="4.5" cy="14.1" r=".7"/><circle cx="7.1" cy="17.6" r=".7"/><path d="m14.3 7.5 1.5.6"/></g>',
 question:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5m0 3v.2"/>',
 heart:'<path d="M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20Z"/>',
 js:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M11 11v5a2 2 0 0 1-3.6 1.2m10.1-5.2a2 2 0 0 0-1.9-1h-.3a1.7 1.7 0 0 0 0 3.5h.6a1.75 1.75 0 0 1 0 3.5h-.4a2 2 0 0 1-2-1.2"/>',
 node:'<path d="M12 2 20.7 7v10L12 22l-8.7-5V7Z"/><path d="M9 15.5v-7l6 7v-7"/>',
 java:'<path d="M4 10h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z"/><path d="M16 11.5h1.5a2.5 2.5 0 0 1 0 5h-1.8M3 22h16M7 2.5c-1 1.3 1 2.2 0 3.5m3.5-3.5c-1 1.3 1 2.2 0 3.5M14 2.5c-1 1.3 1 2.2 0 3.5"/>',
 html:'<path d="M4 2h16l-1.5 17L12 22l-6.5-3Z"/><path d="M15.5 6.5h-7l.4 5h6l-.5 5-2.4.8-2.4-.8-.1-1.8"/>',
 css:'<path d="M4 2h16l-1.5 17L12 22l-6.5-3Z"/><path d="M8.5 6.5h7l-1 10.3-2.5.9-2.5-.9-.2-1.8M9.5 11.5h5.6"/>',
 angular:'<path d="M12 2 21 5.2l-1.4 11.9L12 22l-7.6-4.9L3 5.2Z"/><path d="M8.5 16.5 12 7l3.5 9.5m-5.7-3.5h4.4"/>',
 react:'<circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="10.5" ry="3.4"/><ellipse cx="12" cy="12" rx="10.5" ry="3.4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10.5" ry="3.4" transform="rotate(120 12 12)"/>',
 vue:'<path d="M2 3.5 12 21 22 3.5M6.5 3.5 12 13l5.5-9.5M9.8 3.5 12 7.5l2.2-4M2 3.5h7.8m4.4 0H22"/>',
 csharp:'<path d="M12 2 20.7 7v10L12 22l-8.7-5V7Z"/><path d="M12.3 9.3a3.5 3.5 0 1 0 0 5.4M15 10.3v3.8m1.7-3.8v3.8m-2.4-2.9h3.1m-3.1 1.9h3.1"/>',
 typescript:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M6.5 11h5M9 11v7m8.5-6a2 2 0 0 0-1.9-1h-.3a1.7 1.7 0 0 0 0 3.5h.6a1.75 1.75 0 0 1 0 3.5h-.4a2 2 0 0 1-2-1.2"/>',
 rust:'<circle cx="12" cy="12" r="7.6"/><path d="M19.6 12.0L21.6 12.0M18.6 15.8L20.3 16.8M15.8 18.6L16.8 20.3M12.0 19.6L12.0 21.6M8.2 18.6L7.2 20.3M5.4 15.8L3.7 16.8M4.4 12.0L2.4 12.0M5.4 8.2L3.7 7.2M8.2 5.4L7.2 3.7M12.0 4.4L12.0 2.4M15.8 5.4L16.8 3.7M18.6 8.2L20.3 7.2"/><path d="M9.8 15.8V8.2h3a2.1 2.1 0 0 1 0 4.2h-3m2.8 0 2.2 3.4"/>',
 spring:'<path d="M19 4C11 4 5 7.5 5 14c0 1.5.4 2.9 1 4 2-4.5 6-7 10-8.5-4 2-7.5 5-9 9.5 1.4 1 3 1.5 4.8 1.5C18 20.5 20.5 13 19 4Z"/>',
 screwdriver:'<path d="M18.5 1.8 22.2 5.5 15.8 11.9 12.1 8.2Z"/><path d="m16.8 5.4 1.8 1.8m-4.3.7 1.8 1.8M14 10 5 19m-2.2-.6 2.8 2.8"/>',
 dice:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 8h.01M16 8h.01M12 12h.01M8 16h.01M16 16h.01" stroke-width="2.6"/>',
 tower:'<path d="M5 9V3h3v2.5h2.5V3h3v2.5H16V3h3v6ZM6.5 9 6 21h12l-.5-12"/><path d="M10 21v-2.5a2 2 0 0 1 4 0V21M12 11.5v2"/>',
 king:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="m8.5 7.5-.5-3 2 1.3 2-2.3 2 2.3 2-1.3-.5 3ZM9.5 10v8.5m5.5-8.5-5.5 4.8m1.9-1.6L15 18.5"/>',
 queen:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="m9 7.5.4-2.7 1.5 1.1L12 4l1.1 1.9 1.5-1.1.4 2.7Z"/><ellipse cx="12" cy="14" rx="3" ry="4.2"/><path d="m13.2 16.4 2.3 2.8"/>',
 jack:'<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8.5 7.5h7m-6-.2c0-1.8 1.1-2.8 2.5-2.8s2.5 1 2.5 2.8m-.5-2.6 2-1.4M14 10v6a2.6 2.6 0 0 1-5.2.3"/>',
 'rotate-left':'<path d="M3 4v5h5"/><path d="M3.5 9A9 9 0 1 1 5 17"/>',
 'rotate-right':'<path d="M21 4v5h-5"/><path d="M20.5 9A9 9 0 1 0 19 17"/>',
 // Map side controls (data-icon in shell.html), minimal outlines: hex with a skyline (city), open isometric room (office), ringed
 // planet, magnifier zoom, framing corners around a dot (center), a flat tile on an orbit arrow, the frame with its side panels.
 'map-city':'<path d="M12 3 19.8 7.5v9L12 21l-7.8-4.5v-9Z"/><path d="M8 15.5v-3.5h2.4V8.5h3.2V11H16v4.5"/>',
 'map-office':'<path d="M4 16 12 20l8-4-8-4Z"/><path d="M4 16V8l8-4v8M20 16V8l-8-4"/>',
 'map-planet':'<circle cx="12" cy="12" r="5.5"/><path d="M6.8 10.2C4 11.3 2.6 12.6 3 13.6c.6 1.6 5.3 1.4 10.4-.5s8.7-4.4 8.1-6c-.3-.9-2-1.3-4.4-1"/>',
 'map-zoom-in':'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M8 10.5h5M10.5 8v5"/>',
 'map-zoom-out':'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M8 10.5h5"/>',
 'map-follow':'<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="8" stroke-dasharray="2 3"/>',
 'map-center':'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
 'map-rot-left':'<path d="m12 6 6 3-6 3-6-3Z"/><path d="M19.5 13.5a9 4.5 0 0 1-13.8 5"/><path d="m8.2 21-2.9-2.3 2.2-3"/>',
 'map-rot-right':'<path d="m12 6 6 3-6 3-6-3Z"/><path d="M4.5 13.5a9 4.5 0 0 0 13.8 5"/><path d="m15.8 21 2.9-2.3-2.2-3"/>',
 'map-panels':'<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M8 5v14M16 5v14"/>',
 home:'<path d="M3 11 12 3l9 8"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>',
 skull:'<path d="M12 2a8 8 0 0 0-8 8c0 2.5 1 4.3 3 5.5V19h10v-3.5c2-1.2 3-3 3-5.5a8 8 0 0 0-8-8Z"/><circle cx="9" cy="10.5" r="1.8"/><circle cx="15" cy="10.5" r="1.8"/><path d="m12 13.3-1 2h2ZM7 19v2.5h10V19m-7 0v2.5m4-2.5v2.5"/>'
});
// Squad presets (bee, slashed zero) and the main technologies of the dev market.
Object.assign(ICONS,{
 bee:'<ellipse cx="12" cy="14.5" rx="4.6" ry="6"/><path d="M7.6 12.6h8.8M7.5 16h9M12 20.5V22"/><circle cx="12" cy="7" r="2.2"/><path d="M11 5.1 9.4 2.6m3.6 2.5 1.6-2.5"/><ellipse cx="6.8" cy="9.6" rx="3.6" ry="2" transform="rotate(-28 6.8 9.6)"/><ellipse cx="17.2" cy="9.6" rx="3.6" ry="2" transform="rotate(28 17.2 9.6)"/>',
 zero:'<ellipse cx="12" cy="12" rx="6" ry="9"/><path d="M17 4.5 7 19.5"/>',
 python:'<path d="M11.8 3C8.9 3 8 4.2 8 6v2h4.2v.9H6.1C4.3 8.9 3 10.3 3 12.3s1.3 3.4 3.1 3.4H8v-2.4c0-1.6 1.2-2.6 2.8-2.6h4.3c1.4 0 2.7-1.2 2.7-2.7V6c0-1.8-1.6-3-4-3Z"/><path d="M12.2 21c2.9 0 3.8-1.2 3.8-3v-2h-4.2v-.9h6.1c1.8 0 3.1-1.4 3.1-3.4s-1.3-3.4-3.1-3.4H16v2.4c0 1.6-1.2 2.6-2.8 2.6H8.9c-1.4 0-2.7 1.2-2.7 2.7V18c0 1.8 1.6 3 4 3Z"/><circle cx="10.3" cy="5.4" r=".5"/><circle cx="13.7" cy="18.6" r=".5"/>',
 go:'<path d="M2 9.5h3.5M1.5 12h4M2.5 14.5h3"/><path d="M13.6 10a3.3 3.3 0 1 0 .3 3.4h-2.4"/><circle cx="19" cy="12" r="3.3"/>',
 php:'<ellipse cx="12" cy="12" rx="10.5" ry="6.5"/><path d="M5.5 15V9h1.8a1.5 1.5 0 0 1 0 3H5.5M10.2 8.3V15m0-3.2c.6-1.1 3-1.2 3 .6V15M15.8 15V9h1.8a1.5 1.5 0 0 1 0 3h-1.8"/>',
 ruby:'<path d="M6.5 3.5h11l4 5.5L12 20.5 2.5 9Z"/><path d="M2.5 9h19M8.5 3.5 7 9l5 11.5L17 9l-1.5-5.5M7 9l5-5.5L17 9"/>',
 kotlin:'<path d="M4 4h16l-8 8 8 8H4Z"/><path d="M4 20 16 8"/>',
 swift:'<path d="M3.5 13.2c3.6 3 7.4 4.2 10.7 3.2-2 1.8-5.2 2.4-8.8 1.8 4 2.7 9 2.8 11.8.1 1-.9 2.4-.9 3.3.1.8-3.1 0-6.4-2.6-9.2.9 2.3.5 4.3-.5 5.5C14.3 12 9.9 9 5.8 5.4c1.9 2.4 4.4 4.7 6.9 6.6C9.5 10.7 6.4 8.8 3.8 6.5c1.7 2.6 4.1 5.1 6.7 7.1-2.4.3-4.8-.1-7-.4Z"/>',
 flutter:'<path d="M14.5 2.5h6L8.2 14.8l-3-3Z"/><path d="M14.5 11.3h6l-5.6 5.6 5.6 5.6h-6l-5.6-5.6Z"/>',
 cpp:'<path d="M12 2 20.7 7v10L12 22l-8.7-5V7Z"/><path d="M11.3 9.6a3.1 3.1 0 1 0 0 4.8M14 12h3.4m-1.7-1.7v3.4"/>',
 docker:'<path d="M2 12.5h17.2c.9 0 1.5-.6 1.9-1.5.6-.2 1.3 0 1.9.4-.5.8-1.3 1.2-2.2 1.2-1.2 4.3-5 7.4-10.3 7.4-4.8 0-7.8-2.8-8.5-7.5Z"/><path d="M5 9.5h3v3H5Zm3 0h3v3H8Zm3 0h3v3h-3Zm-3-3h3v3H8Zm3 0h3v3h-3Zm0-3h3v3h-3Z"/>',
 kubernetes:'<path d="M12 2.4 19.5 6l1.9 8.1-5.2 6.5H7.8l-5.2-6.5L4.5 6Z"/><circle cx="12" cy="12" r="2.6"/><path d="M12 5.6v3.8M12 14.6v3.8M6.2 9.8l3.3 1.3M14.5 12.9l3.3 1.3M17.8 9.8l-3.3 1.3M9.5 12.9l-3.3 1.3"/>',
 aws:'<path d="M6 12V8.4a1.7 1.7 0 0 0-3.2-.7M6 9.8c-3-.4-3.9 2.2-1.5 2.2.8 0 1.3-.4 1.5-1M7.3 7l1.5 5 1.6-3.6 1.6 3.6 1.5-5M18.8 7.7a1.8 1.8 0 0 0-3.2.8c0 1.8 3.5 1.1 3.5 2.9a1.8 1.8 0 0 1-3.5.5"/><path d="M3 15.5c5.2 3.6 12.8 3.6 18 0M18.2 14.2l2.8 1.3-1 2.9"/>',
 azure:'<path d="M10 3 3 20h6.2l3-5.5M13.5 5.5 21 20H8.5"/>',
 gcloud:'<path d="M7 18.5a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 17.8 9.6a4.5 4.5 0 0 1-.4 8.9Z"/><path d="M13.9 12.6a2.3 2.3 0 1 0 .2 2.2h-1.8"/>',
 git:'<path d="M12 2.5 21.5 12 12 21.5 2.5 12Z"/><circle cx="10" cy="8.6" r="1.2"/><circle cx="14.6" cy="13.2" r="1.2"/><circle cx="10" cy="15.6" r="1.2"/><path d="M10 9.8v4.6M10.8 9.4l2.9 2.9"/>',
 github:'<path d="M9 19.5c-4.2 1.3-4.2-2.2-6-2.6M15 21.5v-3.6c0-1 .1-1.5-.5-2.1 2.8-.3 5.7-1.4 5.7-6.2a4.8 4.8 0 0 0-1.3-3.3 4.4 4.4 0 0 0-.1-3.3s-1.1-.3-3.6 1.3a12.4 12.4 0 0 0-6.4 0C6.3 2.7 5.2 3 5.2 3a4.4 4.4 0 0 0-.1 3.3 4.8 4.8 0 0 0-1.3 3.3c0 4.8 2.9 5.9 5.7 6.2-.6.6-.6 1.2-.5 2.1v3.6"/>',
 linux:'<path d="M12 2.5c-2.6 0-3.8 2.2-3.8 4.6 0 1.6-.4 2.8-1.4 4.1C5.3 13.2 4.5 15 4.8 17.4"/><path d="M12 2.5c2.6 0 3.8 2.2 3.8 4.6 0 1.6.4 2.8 1.4 4.1 1.5 2 2.3 3.8 2 6.2"/><ellipse cx="12" cy="15.5" rx="3.6" ry="4.6"/><circle cx="10.6" cy="6.7" r=".6"/><circle cx="13.4" cy="6.7" r=".6"/><path d="M11 8.7h2l-1 1.1Z"/><path d="M4 20.5c1.5.4 3.5.4 5-.8M20 20.5c-1.5.4-3.5.4-5-.8"/>',
 postgres:'<path d="M8.4 6.6C6 5 3 6 3 9.2s2.6 4.4 5.4 3.9M15.6 6.6C18 5 21 6 21 9.2s-2.6 4.4-5.4 3.9"/><path d="M8 7.6C8 5.1 9.8 3.5 12 3.5s4 1.6 4 4.1v3.9c0 1.8-.9 3-2 3.8v3.9a1.5 1.5 0 0 1-3 0v-.8"/><path d="M8 7.6v3.9c0 1.5.6 2.6 1.6 3.4"/><circle cx="10.3" cy="9" r=".6"/><circle cx="13.7" cy="9" r=".6"/>',
 mysql:'<path d="M2.5 17.5c3.1-5 7.3-8 12.4-8 2.5 0 4.2 1 5.3 3.1-2 0-3.2.5-4.2 1.5 1 1.5 1.5 3.1 1 5.1-1.5-1.5-3-2.2-4.6-2.1-3 .1-6.2 1-9.9.4Z"/><path d="M13.4 9.6c-.6-2 0-4.1 1.6-5.2.3 2.1.9 3.6 2.1 4.7"/><circle cx="17.4" cy="11.9" r=".5"/>',
 mongodb:'<path d="M12 2c4.1 4.1 5.6 8.1 4.6 12.1-.6 2.6-2.3 4.4-4.6 5.6-2.3-1.2-4-3-4.6-5.6C6.4 10.1 7.9 6.1 12 2Z"/><path d="M12 5.5V22"/>',
 redis:'<path d="M2.5 8.2 12 4.5l9.5 3.7L12 12Z"/><path d="M2.5 12.3 12 16l9.5-3.7M2.5 16.4 12 20.1l9.5-3.7"/><path d="M8 8.1h2.4M13.2 7.4l2.8 1.3M15.2 6.9v2.3"/>',
 graphql:'<path d="M12 3.2 19.6 7.6v8.8L12 20.8l-7.6-4.4V7.6Z"/><path d="M12 3.2 4.4 16.4h15.2Z"/><circle cx="12" cy="3.2" r="1.3"/><circle cx="19.6" cy="7.6" r="1.3"/><circle cx="19.6" cy="16.4" r="1.3"/><circle cx="12" cy="20.8" r="1.3"/><circle cx="4.4" cy="16.4" r="1.3"/><circle cx="4.4" cy="7.6" r="1.3"/>',
 nextjs:'<circle cx="12" cy="12" r="9.5"/><path d="M9 16.5v-9l8 11.2M15.5 7.5v5.5"/>',
 svelte:'<path d="M16.6 4.3c-2.1-1.7-5.3-1.4-7.1.6L5.9 8.7c-1.9 2-1.7 5 .3 6.6M7.4 19.7c2.1 1.7 5.3 1.4 7.1-.6l3.6-3.8c1.9-2 1.7-5-.3-6.6"/><path d="M14.8 8.4 9.4 13.2M9.2 15.6l5.4-4.8"/>',
 tailwind:'<path d="M5.5 10.5c1.4-2.9 3.4-3.9 5.9-3 1.5.6 2.3 2 3.9 2.3 2 .3 3.4-.5 4.9-2.3-1.4 2.9-3.4 3.9-5.9 3-1.5-.6-2.3-2-3.9-2.3-2-.3-3.4.5-4.9 2.3Z"/><path d="M2.5 16.5c1.4-2.9 3.4-3.9 5.9-3 1.5.6 2.3 2 3.9 2.3 2 .3 3.4-.5 4.9-2.3-1.4 2.9-3.4 3.9-5.9 3-1.5-.6-2.3-2-3.9-2.3-2-.3-3.4.5-4.9 2.3Z"/>',
 terraform:'<path d="M9 6.2 14 9.1v5.8L9 12Zm6 2.9 5-2.9V12l-5 2.9ZM3 3l5 2.9v5.8L3 8.8Zm6 10.2 5 2.9v5.8L9 19Z"/>',
 firebase:'<path d="M4.8 18.2 7.9 2.8l3.2 6 2.3-4.2 5.8 13.6L12 22Z"/><path d="M4.8 18.2 13.4 4.6"/>',
 supabase:'<path d="M11.2 2.3 11.9 14.8H3.8Z"/><path d="M12.8 21.7 12.1 9.2h8.1Z"/>',
 sqlite:'<path d="M20 3.5c-5.6.3-10.4 3.8-12 9.3L6.6 18l5-1.6C17 14.7 20.3 9.6 20 3.5Z"/><path d="M4 21l9.5-10.5M9 14.2h3.8M11.6 10.8h3.6"/>',
 figma:'<path d="M8.5 2.5H12v6.3H8.5a3.15 3.15 0 0 1 0-6.3ZM12 2.5h3.5a3.15 3.15 0 0 1 0 6.3H12Zm-3.5 6.3H12v6.3H8.5a3.15 3.15 0 0 1 0-6.3Zm0 6.3H12v3.2a3.15 3.15 0 1 1-3.5-3.2Z"/><circle cx="15.3" cy="12" r="3.15"/>',
 kafka:'<circle cx="12" cy="12" r="2.3"/><circle cx="12" cy="4.3" r="1.8"/><circle cx="12" cy="19.7" r="1.8"/><circle cx="18.6" cy="8.4" r="1.8"/><circle cx="18.6" cy="15.6" r="1.8"/><path d="M12 6.1v3.6M12 14.3v3.6M14 10.9l3-1.7M14 13.1l3 1.7"/>'
});
export const AGENT_ICONS=['crown','file','layers','code','screen','shield','calendar','palette','phone','server','lock','database','book','sparkle','terminal','cpu','lightning','target','flow','radio','flag','eye','search','link','bug','rocket','cog','cloud','branch','key','wrench','hammer','compass','globe','brain','robot','paw','bird','anchor','star','flame','atom','puzzle','flask','satellite','package','braces','chart','chat','fingerprint','wheel','guard','question','heart','js','node','java','html','css','angular','react','vue','csharp','typescript','rust','spring','screwdriver','home','skull','tower','king','queen','jack','bee','zero','python','go','php','ruby','kotlin','swift','flutter','cpp','docker','kubernetes','aws','azure','gcloud','git','github','linux','postgres','mysql','mongodb','redis','graphql','nextjs','svelte','tailwind','terraform','firebase','supabase','sqlite','figma','kafka'];
export const ICON_LABELS={crown:'Coroa',file:'Documento',layers:'Camadas',code:'Código',screen:'Tela',shield:'Escudo',calendar:'Calendário',palette:'Paleta',phone:'Celular',server:'Servidor',lock:'Cadeado',database:'Banco de dados',book:'Livro',sparkle:'Brilho',terminal:'Terminal',cpu:'Processador',lightning:'Raio',target:'Alvo',flow:'Fluxo',radio:'Sinal',flag:'Bandeira',eye:'Olho',search:'Busca',link:'Conexão',bug:'Bug',rocket:'Foguete',cog:'Engrenagem',cloud:'Nuvem',branch:'Branch Git',key:'Chave',wrench:'Chave inglesa',hammer:'Martelo',compass:'Bússola',globe:'Globo',brain:'Cérebro',robot:'Robô',paw:'Pata',bird:'Pássaro',anchor:'Âncora',star:'Estrela',flame:'Chama',atom:'Átomo',puzzle:'Quebra-cabeça',flask:'Frasco',satellite:'Satélite',package:'Pacote',braces:'Chaves {}',chart:'Gráfico',chat:'Conversa',fingerprint:'Digital',wheel:'Volante',guard:'Cão de guarda',question:'Dúvida',heart:'Coração',js:'JavaScript',node:'Node.js',java:'Java',html:'HTML',css:'CSS',angular:'Angular',react:'React',vue:'Vue',csharp:'C#',typescript:'TypeScript',rust:'Rust',spring:'Spring',screwdriver:'Chave de fenda',home:'Casa',skull:'Caveira',tower:'Torre',king:'Rei (carta)',queen:'Rainha (carta)',jack:'Valete (carta)',bee:'Abelha',zero:'Zero cortado',python:'Python',go:'Go',php:'PHP',ruby:'Ruby',kotlin:'Kotlin',swift:'Swift',flutter:'Flutter / Dart',cpp:'C / C++',docker:'Docker',kubernetes:'Kubernetes',aws:'AWS',azure:'Azure',gcloud:'Google Cloud',git:'Git',github:'GitHub',linux:'Linux',postgres:'PostgreSQL',mysql:'MySQL',mongodb:'MongoDB',redis:'Redis',graphql:'GraphQL',nextjs:'Next.js',svelte:'Svelte',tailwind:'Tailwind CSS',terraform:'Terraform',firebase:'Firebase',supabase:'Supabase',sqlite:'SQLite',figma:'Figma',kafka:'Kafka'};
const ICON_LABELS_EN={crown:'Crown',file:'Document',layers:'Layers',code:'Code',screen:'Screen',shield:'Shield',calendar:'Calendar',palette:'Palette',phone:'Phone',server:'Server',lock:'Lock',database:'Database',book:'Book',sparkle:'Sparkle',terminal:'Terminal',cpu:'Processor',lightning:'Lightning',target:'Target',flow:'Flow',radio:'Signal',flag:'Flag',eye:'Eye',search:'Search',link:'Link',bug:'Bug',rocket:'Rocket',cog:'Gear',cloud:'Cloud',branch:'Git branch',key:'Key',wrench:'Wrench',hammer:'Hammer',compass:'Compass',globe:'Globe',brain:'Brain',robot:'Robot',paw:'Paw',bird:'Bird',anchor:'Anchor',star:'Star',flame:'Flame',atom:'Atom',puzzle:'Puzzle',flask:'Flask',satellite:'Satellite',package:'Package',braces:'Braces {}',chart:'Chart',chat:'Chat',fingerprint:'Fingerprint',wheel:'Steering wheel',guard:'Watchdog',question:'Question',heart:'Heart',screwdriver:'Screwdriver',home:'Home',skull:'Skull',tower:'Tower',king:'King (card)',queen:'Queen (card)',jack:'Jack (card)',bee:'Bee',zero:'Slashed zero'};
export const iconLabel=k=>lang()==='pt-BR'?ICON_LABELS[k]||k:ICON_LABELS_EN[k]||ICON_LABELS[k]||k;
export const TECH_ICONS=new Set(['js','typescript','node','java','csharp','html','css','angular','react','vue','rust','spring','database','python','go','php','ruby','kotlin','swift','flutter','cpp','docker','kubernetes','aws','azure','gcloud','git','github','linux','postgres','mysql','mongodb','redis','graphql','nextjs','svelte','tailwind','terraform','firebase','supabase','sqlite','figma','kafka']);
export const agentIcon=a=>(a?.icon&&AGENT_ICONS.includes(a.icon))?a.icon:roleOf(a).icon;
// Agent appearance: photo + icon cards; each opens its own gallery over the studio.
export const draftRole=()=>$('#agentRole')?.value||ui.draft?.agent.role;
export const draftAutoPortrait=()=>ui.draft.isNew?rolePortrait(draftRole()):autoPortrait(ui.draft.agent);
export function appearanceHTML(a){
 const current=a.icon&&AGENT_ICONS.includes(a.icon)?a.icon:'';
 return`<div class="look-cards"><button type="button" class="look-card" data-action="look-open" data-kind="photo" id="lookPhotoCard" aria-haspopup="dialog"><img id="lookPhoto" src="${portrait(a)}" alt=""><span class="grow"><strong>${E(t('look.photo'))}</strong><small id="lookPhotoLabel">${E(a.image?t('look.gallery'):t('common.auto'))}</small></span>${icon('edit')}</button><button type="button" class="look-card" data-action="look-open" data-kind="icon" id="lookIconCard" aria-haspopup="dialog"><span class="look-diamond" aria-hidden="true"><span class="node-diamond"></span><span class="node-icon" id="lookIcon">${icon(current||roleOf(a).icon)}</span></span><span class="grow"><strong>${E(t('look.icon'))}</strong><small id="lookIconLabel">${E(current?iconLabel(current):t('common.auto'))}</small></span>${icon('edit')}</button></div><input type="hidden" name="icon" id="agentIcon" value="${E(current)}">`;
}
export function lookPickerHTML(kind){
 const photo=kind==='photo',title=t(photo?'look.pickPhoto':'look.pickIcon');let grid;
 if(photo){
  const img=ui.draft.agent.image,auto=draftAutoPortrait();
  grid=`<div class="portrait-grid look-grid"><button type="button" class="portrait-choice ${img?'':'selected'}" data-action="portrait-pick" data-preset="" title="${E(t('look.autoPhotoTip'))}"><img src="${auto}" alt="${E(t('common.auto'))}"><span>AUTO</span></button>${portraitChoices().map(({key,label,short,src})=>`<button type="button" class="portrait-choice ${img===src?'selected':''}" data-action="portrait-pick" data-preset="${key}" title="${E(label)}"><img src="${src}" alt="${E(t('look.portraitAlt',{label}))}"><span>${short}</span></button>`).join('')}</div>`;
 }else{
  const current=$('#agentIcon')?.value||'',auto=ROLES[draftRole()]?.icon||'target';
  const iconBtn=k=>{const lbl=iconLabel(k);return`<button type="button" class="icon-choice ${k===current?'selected':''}" data-action="icon-pick" data-icon-key="${k}" title="${E(lbl)}" aria-label="${E(lbl)}">${icon(k)}</button>`;};
  grid=`<div class="icon-group-label">${E(t('look.groupGeneral'))}</div><div class="icon-picker look-grid"><button type="button" class="icon-choice auto ${current?'':'selected'}" data-action="icon-pick" data-icon-key="" title="${E(t('look.autoIconTip'))}" aria-label="${E(t('common.auto'))}">${icon(auto)}<small>AUTO</small></button>${AGENT_ICONS.filter(k=>!TECH_ICONS.has(k)).map(iconBtn).join('')}</div><div class="icon-group-label">${E(t('look.groupTech'))}</div><div class="icon-picker look-grid">${AGENT_ICONS.filter(k=>TECH_ICONS.has(k)).map(iconBtn).join('')}</div>`;
 }
 return`<div class="look-picker-backdrop" data-action="look-close"></div><div class="look-picker-panel" role="dialog" aria-label="${E(title)}"><header class="look-picker-head"><span class="eyebrow">${E(title)}</span><button type="button" class="icon-button small" data-action="look-close" aria-label="${E(t('look.closeAria'))}">${icon('close')}</button></header>${grid}</div>`;
}
export function openLookPicker(kind){
 const el=$('#lookPicker');if(!el||ui.draft?.kind!=='agent')return;
 el.innerHTML=lookPickerHTML(kind);el.dataset.kind=kind;el.hidden=false;
 requestAnimationFrame(()=>($('.look-grid .selected',el)||$('.look-grid button',el))?.focus({preventScroll:false}));
}
export function closeLookPicker(){
 const el=$('#lookPicker');if(!el||el.hidden)return;const kind=el.dataset.kind;
 el.hidden=true;el.innerHTML='';$(kind==='photo'?'#lookPhotoCard':'#lookIconCard')?.focus({preventScroll:true});
}
export function pickAgentIcon(key){
 const input=$('#agentIcon');if(!input)return;const value=AGENT_ICONS.includes(key)?key:'';input.value=value;
 $('#lookIcon').innerHTML=icon(value||ROLES[draftRole()]?.icon||'target');
 $('#lookIconLabel').textContent=value?iconLabel(value):t('common.auto');
}
export const portraitChoices=()=>[...Object.keys(PORTRAITS).filter(key=>ROLES[key]).map(key=>({key,label:roleName(key),short:ROLES[key].short,src:PORTRAITS[key]})),...AVATARS.map(({key,label})=>({key,label,short:label,src:PORTRAITS[key]}))];
export function refreshPortraitPicker(){const preview=$('#editorPortrait'), code=$('.photo-code'), stage=$('.photo-stage'); if(!preview||ui.draft?.kind!=='agent')return; const role=$('#agentRole')?.value||ui.draft.agent.role; const img=ui.draft.agent.image||draftAutoPortrait(); preview.src=img; if(code)code.textContent='IDENTITY // '+ROLES[role].short; if(stage)stage.textContent='STAGE // '+stageShort($('#agentStage')?.value||ui.draft.agent.productionStage); const lp=$('#lookPhoto');if(lp)lp.src=img;const ll=$('#lookPhotoLabel');if(ll)ll.textContent=ui.draft.agent.image?t('look.gallery'):t('common.auto');}
