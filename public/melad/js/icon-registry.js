/**
 * Geometric Duotone Squircle Cutout Icon System
 * Engineered for Festival Admin & Super Admin — zero stock outlines, zero UI emojis.
 * Pure string generator (safe for both Browser ESM and Node unit tests).
 */

const ICON_MAP = Object.freeze({
    // Custom Optical Aperture Eye (replaces generic oval eye everywhere)
    eye: {
        tone: '<path d="M12 5.2L19.4 12L12 18.8L4.6 12Z" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<path d="M4.2 12L8.4 6.6H15.6L19.8 12L15.6 17.4H8.4Z"/><path d="M12 8.7L15.1 12L12 15.3L8.9 12Z"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>'
    },
    dashboard: {
        tone: '<rect x="4.5" y="4.5" width="6.2" height="6.2" rx="1.8" fill="var(--geo-accent)" fill-opacity="0.22"/><rect x="13.3" y="13.3" width="6.2" height="6.2" rx="1.8" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<rect x="4.5" y="4.5" width="6.2" height="6.2" rx="1.8"/><rect x="13.3" y="4.5" width="6.2" height="9.2" rx="1.8"/><rect x="4.5" y="13.3" width="6.2" height="6.2" rx="1.8"/><rect x="13.3" y="16.3" width="6.2" height="3.2" rx="1.4"/>'
    },
    megaphone: {
        tone: '<path d="M5 10.2L17.5 6V17.8L5 13.8Z" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<path d="M5 10.2L17.8 5.8V18L5 13.6Z"/><path d="M8.4 14.8L9.6 19.2H12.4L11.4 15.7"/><path d="M19.8 9.6V14.2"/>'
    },
    teams: {
        tone: '<rect x="4.5" y="4.8" width="9" height="9" rx="2.8" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<circle cx="9" cy="8.2" r="2.7"/><path d="M4.2 18.2C4.6 15.1 6.7 13.6 9 13.6C11.3 13.6 13.4 15.1 13.8 18.2"/><circle cx="16.3" cy="9.4" r="2.1"/><path d="M15.4 14C17.4 14.3 19.1 15.7 19.6 18.2"/>'
    },
    students: {
        tone: '<path d="M4.2 10L12 6.2L19.8 10L12 13.8Z" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<path d="M4.2 10L12 6.2L19.8 10L12 13.8Z"/><path d="M7.4 11.7V16.4C7.4 17.8 9.5 18.9 12 18.9C14.5 18.9 16.6 17.8 16.6 16.4V11.7"/><path d="M19.8 10V15.2"/>'
    },
    programs: {
        tone: '<rect x="5.2" y="4.5" width="13.6" height="15" rx="2.6" fill="var(--geo-accent)" fill-opacity="0.16"/>',
        stroke: '<rect x="5.2" y="4.5" width="13.6" height="15" rx="2.6"/><path d="M8.6 9H15.4"/><path d="M8.6 12.5H15.4"/><path d="M8.6 16H12.5"/>'
    },
    judges: {
        tone: '<path d="M12 4.8L18.4 8.2V13.8C18.4 16.9 15.6 19.1 12 19.8C8.4 19.1 5.6 16.9 5.6 13.8V8.2Z" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<circle cx="12" cy="8.4" r="2.8"/><path d="M6.4 18.4C7.2 15.3 9.3 13.8 12 13.8C14.7 13.8 16.8 15.3 17.6 18.4"/><path d="M9.6 5.2H14.4"/>'
    },
    marks: {
        tone: '<path d="M15.8 5.2L18.8 8.2L9.8 17.2L6.2 17.8L6.8 14.2Z" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<path d="M15.8 5.2L18.8 8.2L9.8 17.2L6.2 17.8L6.8 14.2Z"/><path d="M13.6 7.4L16.6 10.4"/><path d="M5.5 19.5H18.5"/>'
    },
    results: {
        tone: '<path d="M7.5 5.2H16.5V10.6C16.5 13.1 14.5 15.1 12 15.1C9.5 15.1 7.5 13.1 7.5 10.6Z" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<path d="M7.5 5.2H16.5V10.4C16.5 13 14.5 15 12 15C9.5 15 7.5 13 7.5 10.4Z"/><path d="M7.5 6.8H4.8V9.2C4.8 10.6 5.9 11.7 7.5 11.7"/><path d="M16.5 6.8H19.2V9.2C19.2 10.6 18.1 11.7 16.5 11.7"/><path d="M12 15V19"/><path d="M8.5 19H15.5"/>'
    },
    trophy: {
        tone: '<path d="M7.5 5.2H16.5V10.6C16.5 13.1 14.5 15.1 12 15.1C9.5 15.1 7.5 13.1 7.5 10.6Z" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<path d="M7.5 5.2H16.5V10.4C16.5 13 14.5 15 12 15C9.5 15 7.5 13 7.5 10.4Z"/><path d="M7.5 6.8H4.8V9.2C4.8 10.6 5.9 11.7 7.5 11.7"/><path d="M16.5 6.8H19.2V9.2C19.2 10.6 18.1 11.7 16.5 11.7"/><path d="M12 15V19"/><path d="M8.5 19H15.5"/>'
    },
    star: {
        tone: '<polygon points="12 4.5 14.4 9.3 19.6 10.1 15.8 13.7 16.7 18.9 12 16.4 7.3 18.9 8.2 13.7 4.4 10.1 9.6 9.3" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<polygon points="12 4.5 14.4 9.3 19.6 10.1 15.8 13.7 16.7 18.9 12 16.4 7.3 18.9 8.2 13.7 4.4 10.1 9.6 9.3"/>'
    },
    schedule: {
        tone: '<rect x="4.6" y="6.2" width="14.8" height="4" rx="1.2" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<rect x="4.6" y="6.2" width="14.8" height="13.2" rx="2.4"/><path d="M8.5 4.2V7.2M15.5 4.2V7.2M4.6 10.2H19.4"/><path d="M8.5 14H12.5"/>'
    },
    qr: {
        tone: '<rect x="4.8" y="4.8" width="5.6" height="5.6" rx="1.2" fill="var(--geo-accent)" fill-opacity="0.22"/><rect x="13.6" y="13.6" width="5.6" height="5.6" rx="1.2" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<rect x="4.8" y="4.8" width="5.6" height="5.6" rx="1.2"/><rect x="13.6" y="4.8" width="5.6" height="5.6" rx="1.2"/><rect x="4.8" y="13.6" width="5.6" height="5.6" rx="1.2"/><path d="M13.6 13.6H16.4V16.4H13.6ZM17.6 17.6H19.2V19.2H17.6Z"/>'
    },
    exports: {
        tone: '<rect x="5" y="14.2" width="14" height="4.8" rx="1.5" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<path d="M12 14.5V5.2"/><path d="M8.2 9L12 5.2L15.8 9"/><path d="M5 15.2V17.4C5 18.3 5.7 19 6.6 19H17.4C18.3 19 19 18.3 19 17.4V15.2"/>'
    },
    finance: {
        tone: '<rect x="4.4" y="6.6" width="15.2" height="10.8" rx="2.4" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<rect x="4.4" y="6.6" width="15.2" height="10.8" rx="2.4"/><path d="M4.4 10.6H19.6"/><path d="M14.5 14H16.8"/>'
    },
    shield: {
        tone: '<path d="M12 4.5L18.4 7.4V11.8C18.4 15.7 15.7 18.7 12 19.8C8.3 18.7 5.6 15.7 5.6 11.8V7.4Z" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<path d="M12 4.5L18.4 7.4V11.8C18.4 15.7 15.7 18.7 12 19.8C8.3 18.7 5.6 15.7 5.6 11.8V7.4Z"/><path d="M9.4 12.1L11.2 13.9L14.9 10.1"/>'
    },
    settings: {
        tone: '<circle cx="12" cy="12" r="3.2" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<polygon points="12 4.6 14.3 6.2 17 5.9 17.8 8.5 19.8 10.4 18.7 12.9 19.6 15.5 17.3 17 16.2 19.4 13.5 18.8 12 20 10.5 18.8 7.8 19.4 6.7 17 4.4 15.5 5.3 12.9 4.2 10.4 6.2 8.5 7 5.9 9.7 6.2"/><circle cx="12" cy="12" r="2.6"/>'
    },
    logout: {
        tone: '<rect x="4.8" y="4.8" width="7.2" height="14.4" rx="2" fill="var(--geo-accent)" fill-opacity="0.16"/>',
        stroke: '<path d="M11 5H6.8C5.8 5 5 5.8 5 6.8V17.2C5 18.2 5.8 19 6.8 19H11"/><path d="M15.4 8.5L19 12L15.4 15.5"/><path d="M18.6 12H10.2"/>'
    },
    edit: {
        tone: '<path d="M14.8 5.2L18.8 9.2L10.6 17.4L6.6 17.8L7 13.8Z" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<path d="M14.8 5.2L18.8 9.2L10.6 17.4L6.6 17.8L7 13.8Z"/><path d="M13.1 6.9L17.1 10.9"/>'
    },
    trash: {
        tone: '<path d="M7.2 8.2H16.8L15.9 18.4C15.8 19.1 15.2 19.6 14.5 19.6H9.5C8.8 19.6 8.2 19.1 8.1 18.4Z" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<path d="M5.5 7.8H18.5"/><path d="M9.4 7.8V5.6C9.4 5 9.9 4.5 10.5 4.5H13.5C14.1 4.5 14.6 5 14.6 5.6V7.8"/><path d="M7.5 7.8L8.3 18.2C8.4 19 9 19.5 9.8 19.5H14.2C15 19.5 15.6 19 15.7 18.2L16.5 7.8"/><path d="M10.5 11.2V16M13.5 11.2V16"/>'
    },
    globe: {
        tone: '<circle cx="12" cy="12" r="7.2" fill="var(--geo-accent)" fill-opacity="0.16"/>',
        stroke: '<circle cx="12" cy="12" r="7.2"/><ellipse cx="12" cy="12" rx="3.3" ry="7.2"/><path d="M5.2 12H18.8"/>'
    },
    key: {
        tone: '<circle cx="8.6" cy="12" r="3.4" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<circle cx="8.6" cy="12" r="3.4"/><path d="M12 12H19.4V15"/><path d="M16.4 12V14.4"/>'
    },
    search: {
        tone: '<circle cx="10.8" cy="10.8" r="5.6" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<circle cx="10.8" cy="10.8" r="5.6"/><path d="M15.1 15.1L19.4 19.4"/><path d="M10.8 8.6V10.8H13"/>'
    },
    plus: {
        tone: '<circle cx="12" cy="12" r="6.8" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<path d="M12 6.8V17.2M6.8 12H17.2"/>'
    },
    play: {
        tone: '<polygon points="8.5 6.4 18 12 8.5 17.6" fill="var(--geo-accent)" fill-opacity="0.24"/>',
        stroke: '<polygon points="8.5 6.4 18 12 8.5 17.6"/>'
    },
    pause: {
        tone: '<rect x="7" y="6.4" width="3.5" height="11.2" rx="1" fill="var(--geo-accent)" fill-opacity="0.22"/><rect x="13.5" y="6.4" width="3.5" height="11.2" rx="1" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<rect x="7" y="6.4" width="3.5" height="11.2" rx="1"/><rect x="13.5" y="6.4" width="3.5" height="11.2" rx="1"/>'
    },
    menu: {
        tone: '<rect x="3.5" y="10.2" width="17" height="3.6" rx="1.8" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<path d="M4 7H20"/><path d="M4 12H20"/><path d="M4 17H20"/>'
    },
    command: {
        tone: '<polygon points="13 4.5 6.5 13 11.5 13 10.5 19.5 17.5 11 12.5 11" fill="var(--geo-accent)" fill-opacity="0.24"/>',
        stroke: '<polygon points="13 4.5 6.5 13 11.5 13 10.5 19.5 17.5 11 12.5 11"/>'
    },
    sliders: {
        tone: '<circle cx="9" cy="7.5" r="2.2" fill="var(--geo-accent)" fill-opacity="0.25"/><circle cx="15" cy="12" r="2.2" fill="var(--geo-accent)" fill-opacity="0.25"/><circle cx="10" cy="16.5" r="2.2" fill="var(--geo-accent)" fill-opacity="0.25"/>',
        stroke: '<path d="M4.8 7.5H6.8M11.2 7.5H19.2"/><circle cx="9" cy="7.5" r="2.2"/><path d="M4.8 12H12.8M17.2 12H19.2"/><circle cx="15" cy="12" r="2.2"/><path d="M4.8 16.5H7.8M12.2 16.5H19.2"/><circle cx="10" cy="16.5" r="2.2"/>'
    },
    close: {
        tone: '<circle cx="12" cy="12" r="6.5" fill="var(--geo-accent)" fill-opacity="0.14"/>',
        stroke: '<path d="M7.5 7.5L16.5 16.5M16.5 7.5L7.5 16.5"/>'
    },
    chevronLeft: {
        tone: '',
        stroke: '<path d="M14.5 6.5L8.5 12L14.5 17.5"/>'
    },
    chevronRight: {
        tone: '',
        stroke: '<path d="M9.5 6.5L15.5 12L9.5 17.5"/>'
    },
    sort: {
        tone: '',
        stroke: '<path d="M8.5 15V6.5M8.5 6.5L5.8 9.2M8.5 6.5L11.2 9.2"/><path d="M15.5 9V17.5M15.5 17.5L12.8 14.8M15.5 17.5L18.2 14.8"/>'
    },
    lock: {
        tone: '<rect x="6" y="10.5" width="12" height="8.5" rx="2.2" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<rect x="6" y="10.5" width="12" height="8.5" rx="2.2"/><path d="M8.5 10.5V8C8.5 6.1 10.1 4.5 12 4.5C13.9 4.5 15.5 6.1 15.5 8V10.5"/>'
    },
    copy: {
        tone: '<rect x="8.5" y="8.5" width="10" height="10.5" rx="2" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<rect x="8.5" y="8.5" width="10" height="10.5" rx="2"/><path d="M15 8.5V6.8C15 5.8 14.2 5 13.2 5H6.8C5.8 5 5 5.8 5 6.8V13.8C5 14.8 5.8 15.6 6.8 15.6H8.5"/>'
    },
    share: {
        tone: '<circle cx="16.8" cy="6.6" r="2.2" fill="var(--geo-accent)" fill-opacity="0.25"/><circle cx="16.8" cy="17.4" r="2.2" fill="var(--geo-accent)" fill-opacity="0.25"/>',
        stroke: '<circle cx="6.8" cy="12" r="2.3"/><circle cx="16.8" cy="6.6" r="2.2"/><circle cx="16.8" cy="17.4" r="2.2"/><path d="M8.9 10.9L14.7 7.7M8.9 13.1L14.7 16.3"/>'
    },
    tv: {
        tone: '<rect x="4.5" y="5.5" width="15" height="10.5" rx="2.2" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<rect x="4.5" y="5.5" width="15" height="10.5" rx="2.2"/><path d="M9 19H15M12 16V19"/>'
    },
    phone: {
        tone: '<rect x="7" y="4.5" width="10" height="15" rx="2.4" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<rect x="7" y="4.5" width="10" height="15" rx="2.4"/><path d="M10.5 16.6H13.5"/>'
    },
    home: {
        tone: '<path d="M5 11L12 5L19 11V18.6H5Z" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<path d="M4.5 11.2L12 5L19.5 11.2"/><path d="M6.5 9.8V18.6H17.5V9.8"/><path d="M10.2 18.6V13.8H13.8V18.6"/>'
    },
    pending: {
        tone: '<circle cx="12" cy="12" r="7" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<circle cx="12" cy="12" r="7.2"/><path d="M12 8.2V12.2L14.8 14"/>'
    },
    check: {
        tone: '<circle cx="12" cy="12" r="7" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<circle cx="12" cy="12" r="7.2"/><path d="M8.8 12.2L11 14.4L15.4 9.8"/>'
    },
    warning: {
        tone: '<polygon points="12 4.8 19.6 18.4 4.4 18.4" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<polygon points="12 4.8 19.6 18.4 4.4 18.4"/><path d="M12 9.8V13.6"/><circle cx="12" cy="16.1" r="0.9" fill="currentColor" stroke="none"/>'
    },
    refresh: {
        tone: '',
        stroke: '<path d="M18.4 9.2A7 7 0 0 0 6.5 7.6"/><path d="M5.6 14.8A7 7 0 0 0 17.5 16.4"/><path d="M18.8 5.4V9.4H14.8"/><path d="M5.2 18.6V14.6H9.2"/>'
    },
    arrowRight: {
        tone: '',
        stroke: '<path d="M5.5 12H18.5"/><path d="M13.5 7L18.5 12L13.5 17"/>'
    },
    keyboard: {
        tone: '<rect x="4.4" y="6.8" width="15.2" height="10.4" rx="2.2" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<rect x="4.4" y="6.8" width="15.2" height="10.4" rx="2.2"/><path d="M7.6 10.4H7.7M10.6 10.4H10.7M13.6 10.4H13.7M16.5 10.4H16.6M8.5 14H15.5"/>'
    },
    more: {
        tone: '<circle cx="6.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="17.5" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
        stroke: ''
    },
    mic: {
        tone: '<rect x="9.2" y="4.8" width="5.6" height="8.8" rx="2.8" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<rect x="9.2" y="4.8" width="5.6" height="8.8" rx="2.8"/><path d="M6.4 11.8C6.4 14.9 8.9 17.2 12 17.2C15.1 17.2 17.6 14.9 17.6 11.8"/><path d="M12 17.2V19.6M9 19.6H15"/>'
    },
    tag: {
        tone: '<path d="M5 5.2H11.6L19 12.6L12.6 19L5.2 11.6Z" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<path d="M5 5.2H11.6L19 12.6L12.6 19L5.2 11.6Z"/><circle cx="8.6" cy="8.6" r="1.1" fill="currentColor" stroke="none"/>'
    },
    upload: {
        tone: '<rect x="5" y="14.2" width="14" height="4.8" rx="1.5" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<path d="M12 15.2V5.4"/><path d="M8.2 9.2L12 5.4L15.8 9.2"/><path d="M5 15.2V17.4C5 18.3 5.7 19 6.6 19H17.4C18.3 19 19 18.3 19 17.4V15.2"/>'
    },
    chart: {
        tone: '<rect x="5.5" y="11" width="3.2" height="8" rx="1" fill="var(--geo-accent)" fill-opacity="0.20"/><rect x="15.3" y="6.5" width="3.2" height="12.5" rx="1" fill="var(--geo-accent)" fill-opacity="0.26"/>',
        stroke: '<rect x="5.5" y="11" width="3.2" height="8" rx="1"/><rect x="10.4" y="8.5" width="3.2" height="10.5" rx="1"/><rect x="15.3" y="5.5" width="3.2" height="13.5" rx="1"/>'
    },
    printer: {
        tone: '<rect x="5" y="9" width="14" height="6.8" rx="2" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<path d="M7.5 9V5.2H16.5V9"/><rect x="5" y="9" width="14" height="6.8" rx="2"/><rect x="7.8" y="14" width="8.4" height="5" rx="1"/>'
    },
    judge: {
        tone: '<path d="M12 4.6L18.4 7.8V13.4C18.4 16.8 15.6 19.2 12 20C8.4 19.2 5.6 16.8 5.6 13.4V7.8Z" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<circle cx="12" cy="9" r="2.7"/><path d="M6.8 18.2C7.6 15.4 9.5 14 12 14C14.5 14 16.4 15.4 17.2 18.2"/><path d="M8.5 5.4L12 4.2L15.5 5.4"/>'
    },
    layers: {
        tone: '<polygon points="12 4.6 19.4 8.6 12 12.6 4.6 8.6" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<polygon points="12 4.6 19.4 8.6 12 12.6 4.6 8.6"/><path d="M4.6 12.2L12 16.2L19.4 12.2"/><path d="M4.6 15.8L12 19.8L19.4 15.8"/>'
    },
    users: {
        tone: '<circle cx="9.2" cy="8.5" r="3" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<circle cx="9.2" cy="8.5" r="2.8"/><path d="M4.4 18.4C4.9 15.3 6.8 13.8 9.2 13.8C11.6 13.8 13.5 15.3 14 18.4"/><circle cx="16.2" cy="9.4" r="2.2"/><path d="M15.4 14C17.4 14.3 19 15.7 19.6 18.4"/>'
    },
    user: {
        tone: '<circle cx="12" cy="8.5" r="3.2" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<circle cx="12" cy="8.5" r="3.2"/><path d="M5.6 18.8C6.4 15.3 8.9 13.6 12 13.6C15.1 13.6 17.6 15.3 18.4 18.8"/>'
    },
    bolt: {
        tone: '<polygon points="13.2 4.4 6.2 13.2 11.4 13.2 10.4 19.6 17.8 10.8 12.6 10.8" fill="var(--geo-accent)" fill-opacity="0.24"/>',
        stroke: '<polygon points="13.2 4.4 6.2 13.2 11.4 13.2 10.4 19.6 17.8 10.8 12.6 10.8"/>'
    },
    stage: {
        tone: '<rect x="4.5" y="13.8" width="15" height="5" rx="1.6" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<path d="M5.5 13.8V7.2L12 4.6L18.5 7.2V13.8"/><rect x="4.5" y="13.8" width="15" height="5" rx="1.6"/><path d="M12 4.6V10.4"/>'
    },
    clipboard: {
        tone: '<rect x="6" y="5.6" width="12" height="14" rx="2.4" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<rect x="6" y="5.6" width="12" height="14" rx="2.4"/><rect x="9.2" y="4" width="5.6" height="3.2" rx="1"/><path d="M9 11H15M9 14.5H13.5"/>'
    },
    download: {
        tone: '<rect x="5" y="14.4" width="14" height="4.6" rx="1.5" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<path d="M12 4.8V14.2"/><path d="M8.4 10.8L12 14.4L15.6 10.8"/><path d="M5 15.2V17.4C5 18.3 5.7 19 6.6 19H17.4C18.3 19 19 18.3 19 17.4V15.2"/>'
    },
    sun: {
        tone: '<circle cx="12" cy="12" r="4.2" fill="var(--geo-accent)" fill-opacity="0.24"/>',
        stroke: '<circle cx="12" cy="12" r="3.8"/><path d="M12 4.2V5.8M12 18.2V19.8M4.2 12H5.8M18.2 12H19.8M6.5 6.5L7.7 7.7M16.3 16.3L17.5 17.5M17.5 6.5L16.3 7.7M7.7 16.3L6.5 17.5"/>'
    },
    moon: {
        tone: '<path d="M18.4 14.2A6.6 6.6 0 0 1 9.8 5.6A6.8 6.8 0 1 0 18.4 14.2Z" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<path d="M18.4 14.2A6.6 6.6 0 0 1 9.8 5.6A6.8 6.8 0 1 0 18.4 14.2Z"/>'
    },
    pin: {
        tone: '<polygon points="12 4.5 16.5 9 14.2 13.5 9.8 13.5 7.5 9" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<path d="M8.5 5.2H15.5L14 10.6L16.4 13.2H7.6L10 10.6Z"/><path d="M12 13.2V19.5"/>'
    },
    calendar: {
        tone: '<rect x="4.6" y="6.2" width="14.8" height="4" rx="1.2" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<rect x="4.6" y="6.2" width="14.8" height="13.2" rx="2.4"/><path d="M8.5 4.2V7.2M15.5 4.2V7.2M4.6 10.2H19.4"/><rect x="8" y="13" width="3" height="3" rx="0.8"/>'
    },
    filter: {
        tone: '<polygon points="4.8 6 19.2 6 13.8 12.6 13.8 18 10.2 19.2 10.2 12.6" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<polygon points="4.8 6 19.2 6 13.8 12.6 13.8 18 10.2 19.2 10.2 12.6"/>'
    },
    sparkles: {
        tone: '<polygon points="12 4.2 13.8 9.2 18.8 11 13.8 12.8 12 17.8 10.2 12.8 5.2 11 10.2 9.2" fill="var(--geo-accent)" fill-opacity="0.22"/>',
        stroke: '<polygon points="12 4.2 13.8 9.2 18.8 11 13.8 12.8 12 17.8 10.2 12.8 5.2 11 10.2 9.2"/><path d="M18 4.8V7.2M16.8 6H19.2M6 16.2V18.6M4.8 17.4H7.2"/>'
    },
    palette: {
        tone: '<circle cx="12" cy="12" r="7.2" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<path d="M12 4.8A7.2 7.2 0 1 0 19.2 12C19.2 13.6 17.8 14.5 16.4 14.5H14.8C13.8 14.5 13 15.3 13 16.3C13 17.1 13.4 17.8 13.4 18.4C13.4 19 12.8 19.2 12 19.2"/><circle cx="8.5" cy="10.2" r="1" fill="currentColor" stroke="none"/><circle cx="11.8" cy="8.2" r="1" fill="currentColor" stroke="none"/><circle cx="15.2" cy="10.2" r="1" fill="currentColor" stroke="none"/>'
    },
    unlock: {
        tone: '<rect x="6" y="10.5" width="12" height="8.5" rx="2.2" fill="var(--geo-accent)" fill-opacity="0.20"/>',
        stroke: '<rect x="6" y="10.5" width="12" height="8.5" rx="2.2"/><path d="M8.5 10.5V8C8.5 6.1 10.1 4.5 12 4.5C13.5 4.5 14.8 5.4 15.3 6.8"/>'
    },
    building: {
        tone: '<rect x="5.5" y="5.5" width="13" height="14" rx="2" fill="var(--geo-accent)" fill-opacity="0.18"/>',
        stroke: '<rect x="5.5" y="5.5" width="13" height="14" rx="2"/><path d="M9 9.5H10.5M13.5 9.5H15M9 13H10.5M13.5 13H15M10.5 19.5V16.2H13.5V19.5"/>'
    }
});

export const UI_ICON_NAMES = Object.freeze(Object.keys(ICON_MAP));

export function getIconSpec(name) {
    return ICON_MAP[name] || ICON_MAP.dashboard;
}

/**
 * Generates an unmistakable Geometric Duotone Squircle Cutout inline SVG.
 * @param {string} name
 * @param {{ size?: number, frame?: boolean, className?: string, strokeWidth?: number }} [opts]
 */
export function uiIcon(name, opts = {}) {
    const spec = getIconSpec(name);
    const size = Math.max(12, Math.min(48, Number(opts.size) || 18));
    const frame = opts.frame !== false;
    const strokeWidth = Number(opts.strokeWidth) || 1.85;
    const cls = opts.className ? ` class="geo-sq-svg ${String(opts.className).replace(/"/g, '')}"` : ' class="geo-sq-svg"';
    const plate = frame
        ? '<rect x="1.6" y="1.6" width="20.8" height="20.8" rx="6.2" fill="var(--geo-accent-soft, rgba(16,185,129,0.12))" stroke="var(--geo-border-strong, currentColor)" stroke-opacity="0.45" stroke-width="1.1"/>'
        : '';

    return `<svg data-ui-icon="${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"${cls}>${plate}${spec.tone}<g stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${spec.stroke}</g></svg>`;
}

/**
 * Replaces declarative `[data-ui-glyph="iconName"]` spans in the DOM with bespoke SVGs.
 */
export function hydrateUiIcons(root = typeof document !== 'undefined' ? document : null) {
    if (!root || typeof root.querySelectorAll !== 'function') return 0;
    let count = 0;
    root.querySelectorAll('[data-ui-glyph]').forEach(el => {
        const name = el.getAttribute('data-ui-glyph');
        if (!name) return;
        const size = Number(el.getAttribute('data-size')) || 18;
        const frame = el.getAttribute('data-frame') !== 'false';
        el.innerHTML = uiIcon(name, { size, frame });
        count++;
    });
    return count;
}

if (typeof window !== 'undefined') {
    window.uiIcon = uiIcon;
    window.hydrateUiIcons = hydrateUiIcons;
}
