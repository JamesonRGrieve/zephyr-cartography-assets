// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * The audit page's logic: every stamp as a group of its variants, a mark per variant the operator clicks
 * (a problem with the picture, or a picture that does not belong in its group), and the marks as the CSV
 * copied to the clipboard on every click, so the stamp steward can trace each one to the cell and the rule
 * that put it there.
 */
import { z } from 'zod';
import type { GalleryItem } from './catalog';

/** What a click says about a variant: nothing, a problem with the picture, or it is in the wrong group. */
export type Mark = 'problem' | 'wrong-group';

/** One click cycles a variant none → problem → wrong group → none. */
export function nextMark(mark: Mark | undefined): Mark | undefined {
    if (mark === undefined) {
        return 'problem';
    }
    return mark === 'problem' ? 'wrong-group' : undefined;
}

/** One variant on the page: its published file (its permanent id), its group and its state. */
export interface AuditVariant {
    readonly file: string;
    readonly thumb: string;
    readonly state: string;
}

/** One stamp: its variants side by side, so a picture that belongs elsewhere stands out. */
export interface AuditGroup {
    readonly id: string;
    readonly name: string;
    readonly scale: string;
    readonly category: string;
    readonly variants: readonly AuditVariant[];
}

/** The index's stamps as groups, ordered by scale, category and name as the pack is. */
export function auditGroups(items: readonly GalleryItem[]): AuditGroup[] {
    return items
        .filter((item) => item.kind === 'stamp')
        .map((item) => ({
            id: item.id,
            name: item.name,
            scale: item.scale ?? '',
            category: item.category,
            variants: item.variants.map((v) => ({ file: v.file, thumb: v.thumb, state: v.state })),
        }))
        .sort((a, b) => a.scale.localeCompare(b.scale) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}

/** Words a restored picture's state carries (the steward's build): shown so the flaw can be judged too. */
export const FLAW_WORDS = ['side view', 'painted ground', 'cut flaw', 'white cut holes', 'superseded', 'full square', 'unsorted', 'wrong subject'];

/** The flaw words a state carries. */
export function flawsOf(state: string): string[] {
    return FLAW_WORDS.filter((word) => state.includes(word));
}

function csvField(value: string): string {
    return /[",\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** The marks as CSV, one row per marked variant in page order: file (the permanent id), stamp id and name, state, mark. */
export function marksCsv(groups: readonly AuditGroup[], marks: ReadonlyMap<string, Mark>): string {
    const rows = ['file,stamp_id,stamp,state,mark'];
    for (const group of groups) {
        for (const variant of group.variants) {
            const mark = marks.get(variant.file);
            if (mark !== undefined) {
                rows.push([variant.file, group.id, group.name, variant.state, mark].map(csvField).join(','));
            }
        }
    }
    return `${rows.join('\n')}\n`;
}

/** The marks as stored between visits: [file, mark] pairs. */
export function serializeMarks(marks: ReadonlyMap<string, Mark>): string {
    return JSON.stringify([...marks]);
}

const storedList = z.array(z.unknown());
const storedEntry = z.tuple([z.string(), z.enum(['problem', 'wrong-group'])]);

/** Stored marks read back; anything malformed is skipped, never trusted. */
export function parseMarks(text: string | null): Map<string, Mark> {
    const marks = new Map<string, Mark>();
    if (text === null) {
        return marks;
    }
    let list: ReturnType<typeof storedList.safeParse>;
    try {
        list = storedList.safeParse(JSON.parse(text));
    } catch {
        return marks;
    }
    for (const entry of list.success ? list.data : []) {
        const pair = storedEntry.safeParse(entry);
        if (pair.success) {
            marks.set(pair.data[0], pair.data[1]);
        }
    }
    return marks;
}

/** The groups a search shows: a name, category, scale, state or file containing every word. */
export function searchGroups(groups: readonly AuditGroup[], query: string, flawedOnly: boolean): AuditGroup[] {
    const words = query.toLowerCase().split(/\s+/u).filter(Boolean);
    return groups.filter((group) => {
        if (flawedOnly && !group.variants.some((v) => flawsOf(v.state).length > 0)) {
            return false;
        }
        const text = [group.name, group.category, group.scale, ...group.variants.flatMap((v) => [v.state, v.file])].join(' ').toLowerCase();
        return words.every((word) => text.includes(word));
    });
}
