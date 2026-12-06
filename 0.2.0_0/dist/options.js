import { SETTINGS, getSettings, setSetting } from './settings.js';

const h = (tag, props, ...kids) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids);
    return el;
};

// One renderer per option type: (option, current value, save callback) -> element.
const controls = {
    boolean: (o, v, save) => {
        const input = h('input', { type: 'checkbox', checked: v, onchange: () => save(input.checked) });
        return h('label', { className: 'switch' }, input, h('i'));
    },
    select: (o, v, save) => {
        const sel = h('select', { onchange: () => save(sel.value) },
            ...o.options.map(([value, label]) => h('option', { value, textContent: label })));
        sel.value = v;
        return sel;
    },
    number: (o, v, save) => {
        const input = h('input', { type: 'number', value: v, min: o.min ?? '', max: o.max ?? '', onchange: () => save(Number(input.value)) });
        return input;
    },
};

const toast = document.getElementById('saved');
let timer;
const saver = (key) => async (value) => {
    await setSetting(key, value);
    toast.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(() => toast.classList.remove('on'), 1200);
};

const current = await getSettings();
document.getElementById('list').append(...SETTINGS.map((o) =>
    h('div', { className: 'row' },
        h('div', {}, h('div', { className: 'name', textContent: o.title }), h('div', { className: 'hint', textContent: o.hint })),
        controls[o.type](o, current[o.key], saver(o.key)))));
