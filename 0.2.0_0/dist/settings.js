// The single place that describes the extension options (used by the options page and by worker.js).
//
// To add an option:
//   1. add an entry to SETTINGS below (the options page draws it by itself);
//   2. read it where it is needed:  (await getSettings()).<key>
// Option types: 'boolean' (switch), 'select' (needs options: [[value, label], ...]), 'number' (optional min / max).
// New type: add a renderer to `controls` in options.js.
export const SETTINGS = [
    {
        key: 'saveCookies',
        type: 'boolean',
        default: true,
        title: 'Save cookies',
        hint: 'Store the cookies of the page inside the .mht file, so the logged-in session can be restored when the saved page is opened.',
    },
    {
        key: 'saveDecorVideos',
        type: 'boolean',
        default: true,
        title: 'Save decorative videos',
        hint: 'Embed background videos (muted, looping, no controls) in the .mht so they keep playing. When off, only a screenshot of every video is saved: a smaller file and a faster save.',
    },
];

const STORAGE_KEY = 'settings'; // one object { key: value }; only the values changed by the user are stored
export const defaults = Object.fromEntries(SETTINGS.map((s) => [s.key, s.default]));

export async function getSettings() {
    const stored = (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY];
    return { ...defaults, ...stored };
}

export async function setSetting(key, value) {
    const stored = (await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY];
    await chrome.storage.local.set({ [STORAGE_KEY]: { ...stored, [key]: value } });
}
