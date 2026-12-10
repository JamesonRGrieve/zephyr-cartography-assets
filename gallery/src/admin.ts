// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The audit page's entry: every stamp in the index as a group of its variants. A click on a variant marks it
 * (problem → wrong group → clear), and every click copies the whole marked list as CSV to the clipboard, so the
 * operator can paste it to the stamp steward. Groups draw their pictures only as they scroll into view; the marks
 * are kept in this browser between visits.
 */
import './admin.css';
import { type AuditGroup, auditGroups, flawsOf, type Mark, marksCsv, nextMark, parseMarks, searchGroups, serializeMarks } from './audit';
import { parseGalleryIndex } from './catalog';
import { mediaUrl } from './media';

const STORE = 'cartography-audit-marks';
const LABEL: Record<Mark, string> = { 'problem': 'problem', 'wrong-group': 'wrong group' };

function loadMarks(): Map<string, Mark> {
    try {
        return parseMarks(localStorage.getItem(STORE));
    } catch {
        return new Map();
    }
}

function saveMarks(marks: ReadonlyMap<string, Mark>): void {
    try {
        localStorage.setItem(STORE, serializeMarks(marks));
    } catch {
        // storage blocked: the clipboard still carries every mark
    }
}

async function start(): Promise<void> {
    const list = document.querySelector<HTMLElement>('#groups');
    const statusLine = document.querySelector<HTMLElement>('#status');
    const search = document.querySelector<HTMLInputElement>('#search');
    const flawed = document.querySelector<HTMLInputElement>('#flawed');
    const marked = document.querySelector<HTMLInputElement>('#marked');
    const copy = document.querySelector<HTMLButtonElement>('#copy');
    const clear = document.querySelector<HTMLButtonElement>('#clear');
    const backdrop = document.querySelector<HTMLSelectElement>('#backdrop');
    const fallback = document.querySelector<HTMLTextAreaElement>('#fallback');
    if (!list || !statusLine || !search || !flawed || !marked || !copy || !clear || !backdrop || !fallback) {
        return;
    }
    const response = await fetch(`./stamps.json?v=${__DATA_VERSION__}`);
    const index = parseGalleryIndex(response.ok ? await response.json() : null);
    if (!index.ok) {
        list.textContent = 'The gallery’s index could not be read.';
        return;
    }
    const groups = auditGroups(index.value.items);
    const marks = loadMarks();
    const total = groups.reduce((n, g) => n + g.variants.length, 0);

    const report = (copied: boolean | null): void => {
        const problems = [...marks.values()].filter((m) => m === 'problem').length;
        const note = copied === null ? '' : copied ? ' · CSV copied' : ' · copy failed: select the text below';
        statusLine.textContent = `${groups.length} stamps, ${total} variants · marked: ${problems} problem, ${marks.size - problems} wrong group${note}`;
    };

    const copyCsv = async (): Promise<void> => {
        const csv = marksCsv(groups, marks);
        fallback.value = csv;
        try {
            await navigator.clipboard.writeText(csv);
            fallback.hidden = true;
            report(true);
        } catch {
            fallback.hidden = false;
            report(false);
        }
    };

    const observer = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                if (entry.isIntersecting) {
                    const target = entry.target as HTMLElement;
                    observer.unobserve(target);
                    fill(target);
                }
            }
        },
        { rootMargin: '1200px 0px' },
    );
    const byId = new Map(groups.map((g) => [g.id, g]));

    const paint = (tile: HTMLElement, file: string): void => {
        const mark = marks.get(file);
        tile.dataset['mark'] = mark ?? '';
        const badge = tile.querySelector<HTMLElement>('.mark');
        if (badge) {
            badge.textContent = mark ? LABEL[mark] : '';
        }
    };

    function fill(groupEl: HTMLElement): void {
        const group = byId.get(groupEl.dataset['id'] ?? '');
        const grid = groupEl.querySelector<HTMLElement>('.variants');
        if (!group || !grid) {
            return;
        }
        for (const v of group.variants) {
            const tile = document.createElement('button');
            tile.type = 'button';
            tile.className = 'tile';
            tile.title = v.file;
            const img = document.createElement('img');
            img.loading = 'lazy';
            img.decoding = 'async';
            img.src = mediaUrl(v.thumb);
            img.alt = v.state;
            const caption = document.createElement('span');
            caption.className = 'state';
            caption.textContent = v.state;
            const flaws = flawsOf(v.state);
            if (flaws.length > 0) {
                tile.classList.add('flawed');
            }
            const badge = document.createElement('span');
            badge.className = 'mark';
            tile.append(img, caption, badge);
            paint(tile, v.file);
            tile.addEventListener('click', () => {
                const next = nextMark(marks.get(v.file));
                if (next === undefined) {
                    marks.delete(v.file);
                } else {
                    marks.set(v.file, next);
                }
                paint(tile, v.file);
                saveMarks(marks);
                void copyCsv();
            });
            grid.append(tile);
        }
    }

    const groupSection = (group: AuditGroup): HTMLElement => {
        const el = document.createElement('section');
        el.className = 'group';
        el.dataset['id'] = group.id;
        const head = document.createElement('h2');
        head.textContent = `${group.name} `;
        const meta = document.createElement('small');
        meta.textContent = `${group.scale} · ${group.category} · ${group.variants.length} · ${group.id}`;
        head.append(meta);
        const grid = document.createElement('div');
        grid.className = 'variants';
        grid.style.minHeight = `${Math.ceil(group.variants.length / 8) * 150}px`;
        el.append(head, grid);
        observer.observe(el);
        return el;
    };

    const render = (): void => {
        observer.disconnect();
        let shown = searchGroups(groups, search.value, flawed.checked);
        if (marked.checked) {
            shown = shown.filter((g) => g.variants.some((v) => marks.has(v.file)));
        }
        list.replaceChildren(...shown.map(groupSection));
    };

    let timer = 0;
    search.addEventListener('input', () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(render, 250);
    });
    flawed.addEventListener('change', render);
    marked.addEventListener('change', render);
    backdrop.addEventListener('change', () => {
        document.body.dataset['backdrop'] = backdrop.value;
    });
    copy.addEventListener('click', () => void copyCsv());
    // Two clicks clear: the first arms the button for three seconds, so a stray click never loses an audit.
    let armed = 0;
    clear.addEventListener('click', () => {
        if (marks.size === 0) {
            return;
        }
        if (armed === 0) {
            clear.textContent = `Click again to clear ${marks.size}`;
            armed = window.setTimeout(() => {
                armed = 0;
                clear.textContent = 'Clear marks';
            }, 3000);
            return;
        }
        window.clearTimeout(armed);
        armed = 0;
        clear.textContent = 'Clear marks';
        marks.clear();
        saveMarks(marks);
        render();
        fallback.value = '';
        report(null);
    });
    report(null);
    render();
}

void start();
