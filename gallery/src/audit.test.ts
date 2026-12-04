// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { auditGroups, flawsOf, type Mark, marksCsv, nextMark, parseMarks, searchGroups, serializeMarks } from './audit';
import { CRATE, ITEMS, variant } from './fixtures';

describe('audit page', () => {
    it('cycles a click none → problem → wrong group → none', () => {
        expect(nextMark(undefined)).toBe('problem');
        expect(nextMark('problem')).toBe('wrong-group');
        expect(nextMark('wrong-group')).toBeUndefined();
    });

    it('groups every stamp, and only stamps, by scale, category and name', () => {
        const groups = auditGroups(ITEMS);
        expect(groups.map((g) => g.id)).toEqual(['residence', 'altar', 'chest', 'crate']);
        expect(groups.find((g) => g.id === 'crate')?.variants.map((v) => v.state)).toEqual(['shut', 'smashed']);
    });

    it('gives a stamp with no scale an empty one', () => {
        expect(auditGroups([{ ...CRATE, scale: null }])[0]?.scale).toBe('');
    });

    it('copies the marks as CSV keyed by the permanent file, quoting commas', () => {
        const groups = auditGroups([{ ...CRATE, variants: [variant('shut, rusted', 'a.png'), variant('smashed', 'b.png')] }]);
        const marks = new Map<string, Mark>([
            ['b.png', 'wrong-group'],
            ['a.png', 'problem'],
        ]);
        expect(marksCsv(groups, marks)).toBe(
            'file,stamp_id,stamp,state,mark\na.png,crate,Wooden Crate,"shut, rusted",problem\nb.png,crate,Wooden Crate,smashed,wrong-group\n',
        );
        expect(marksCsv(groups, new Map())).toBe('file,stamp_id,stamp,state,mark\n');
    });

    it('quotes a quote', () => {
        const groups = auditGroups([{ ...CRATE, variants: [variant('the "big" one', 'a.png')] }]);
        expect(marksCsv(groups, new Map([['a.png', 'problem']]))).toContain('"the ""big"" one"');
    });

    it('keeps the marks between visits and skips anything malformed', () => {
        const marks = new Map<string, Mark>([['a.png', 'problem']]);
        expect(parseMarks(serializeMarks(marks))).toEqual(marks);
        expect(parseMarks(null).size).toBe(0);
        expect(parseMarks('not json').size).toBe(0);
        expect(parseMarks('{"a":1}').size).toBe(0);
        expect([...parseMarks('[["a.png","problem"],["b.png","bogus"],[3,"problem"],"x"]')]).toEqual([['a.png', 'problem']]);
    });

    it('names the flaws a restored picture carries', () => {
        expect(flawsOf('weathered, side view')).toEqual(['side view']);
        expect(flawsOf('shut')).toEqual([]);
    });

    it('searches every word across names, states and files, and can show flawed groups only', () => {
        const flawed = { ...CRATE, id: 'f', variants: [variant('shut, painted ground', 'f.png')] };
        const groups = auditGroups([CRATE, flawed]);
        expect(searchGroups(groups, 'wooden smashed', false).map((g) => g.id)).toEqual(['crate']);
        expect(searchGroups(groups, '', true).map((g) => g.id)).toEqual(['f']);
        expect(searchGroups(groups, '  ', false)).toHaveLength(2);
        expect(searchGroups(groups, 'nothing', false)).toHaveLength(0);
    });
});
