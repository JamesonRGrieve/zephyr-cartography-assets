// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { mediaUrl } from './media';

const BASE = 'https://raw.githubusercontent.com/o/r/abc123/gallery/public/';

describe('mediaUrl', () => {
    it('loads thumbnails and previews from the media base', () => {
        expect(mediaUrl('thumbs/pack/a.webp', BASE)).toBe(`${BASE}thumbs/pack/a.webp`);
        expect(mediaUrl('previews/pack/a.webp', BASE)).toBe(`${BASE}previews/pack/a.webp`);
    });

    it('keeps files the site still carries, and web links, as they are', () => {
        expect(mediaUrl('audio/rain.ogg', BASE)).toBe('audio/rain.ogg');
        expect(mediaUrl('scenes/inn/level0.webp', BASE)).toBe('scenes/inn/level0.webp');
        expect(mediaUrl('https://example.org/thumbs/a.webp', BASE)).toBe('https://example.org/thumbs/a.webp');
    });

    it('serves everything from the site itself when there is no media base (a local build, the tests)', () => {
        expect(mediaUrl('thumbs/pack/a.webp', '')).toBe('thumbs/pack/a.webp');
        expect(mediaUrl('previews/pack/a.webp')).toBe('previews/pack/a.webp');
    });
});
