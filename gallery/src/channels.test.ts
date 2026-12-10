// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
    ALL_LICENSE_NOTE,
    aliasRoles,
    atReleaseSize,
    CHANNELS,
    channelFileName,
    channelFor,
    channelLinks,
    channelModule,
    dungeondraftLink,
    RELEASE_LABELS,
    releasesHolding,
    SCENES_PACK,
    SCENES_PACK_PATH,
    channelPack,
    isAiFree,
    isCc0Only,
    type JsonObject,
    nearestStep,
    nightlyVersion,
    RELEASE_STEP,
    releaseLinks,
    releaseSized,
    withoutAliases,
} from './channels';

const LINKS = {
    manifest: 'https://github.com/o/r/releases/latest/download/module.json',
    download: 'https://github.com/o/r/releases/download/v1.0.0/zephyr-cartography-assets.zip',
};

const ai = { source: 'Zephyr Cartography Assets', license: 'CC0-1.0', ai: true };
const cc0 = { source: 'Poly Haven', license: 'CC0-1.0', author: 'A', url: 'https://x', ai: false };
const ccBy = { source: 'Elsewhere', license: 'CC-BY-4.0', author: 'B', url: 'https://y', ai: false };

const PACK: JsonObject = {
    id: 'zephyr-cartography-assets',
    license: 'CC0-1.0',
    stamps: [
        { id: 'ai', provenance: ai, variants: [{ image: 'ai/a.webp' }] },
        { id: 'legacy', variants: [{ image: 'ai/b.webp' }] },
        { id: 'by', provenance: ccBy, variants: [{ image: 'ext/c.webp' }] },
        { id: 'photo', provenance: cc0, variants: [{ image: 'cc0/p.webp' }] },
        { id: 'voiced', provenance: cc0, variants: [{ image: 'cc0/d.webp' }], sound: { path: 'ext/hum.ogg', provenance: ccBy } },
    ],
    textureSets: [
        { id: 'painted', license: 'CC0-1.0', provenance: ai, textures: { floor: 'ai/floor.webp' } },
        {
            id: 'photo',
            license: 'CC0-1.0',
            textures: { floor: 'p/floor.jpg', wall: 'p/wall.jpg' },
            sources: { floor: cc0, wall: ccBy },
            resolutions: { floor: '1K', wall: '1K' },
        },
        { id: 'byset', license: 'CC-BY-4.0', provenance: ccBy, textures: { floor: 'q/floor.jpg' } },
    ],
    ambience: {
        sounds: { fire: { path: 'cc0/fire.ogg', provenance: cc0 }, hum: { path: 'ext/hum2.ogg', provenance: ccBy } },
        particles: {
            brazier: [
                { textures: ['cc0/smoke.webp'], provenance: cc0 },
                { textures: ['ext/spark.webp'], provenance: ccBy },
            ],
        },
    },
};

/** The ids of a pack's stamps, texture sets or tiles. */
function ids(pack: JsonObject, key: 'stamps' | 'textureSets' | 'tiles'): unknown[] {
    const list = pack[key];
    return Array.isArray(list) ? list.map((entry) => (entry !== null && typeof entry === 'object' && !Array.isArray(entry) ? entry['id'] : null)) : [];
}

describe('the channels', () => {
    it('are CC0 or Everything, each also AI-free, chosen by the two boxes (none ticked: CC0, AI art included)', () => {
        expect(CHANNELS).toEqual(['cc0', 'everything', 'cc0-ai-free', 'everything-ai-free']);
        expect(channelFor({ everything: false, aiFree: false })).toBe('cc0');
        expect(channelFor({ everything: true, aiFree: false })).toBe('everything');
        expect(channelFor({ everything: false, aiFree: true })).toBe('cc0-ai-free');
        expect(channelFor({ everything: true, aiFree: true })).toBe('everything-ai-free');
        expect(CHANNELS.map((channel) => [isCc0Only(channel), isAiFree(channel)])).toEqual([
            [true, false],
            [false, false],
            [true, true],
            [false, true],
        ]);
    });

    it('name their files with their suffix before the extension, the default with none', () => {
        expect(CHANNELS.map((channel) => channelFileName('module.json', channel))).toEqual([
            'module.json',
            'module-everything.json',
            'module-ai-free.json',
            'module-everything-ai-free.json',
        ]);
        expect(channelLinks(LINKS, 'cc0')).toEqual(LINKS);
        expect(releaseLinks(LINKS)['everything-ai-free']).toEqual({
            manifest: 'https://github.com/o/r/releases/latest/download/module-everything-ai-free.json',
            download: 'https://github.com/o/r/releases/download/v1.0.0/zephyr-cartography-assets-everything-ai-free.zip',
        });
        expect(() => channelLinks({ ...LINKS, download: 'https://x/file.tar' }, 'everything')).toThrow(/\.zip/u);
    });

    it('names each release’s Dungeondraft asset pack after its archive', () => {
        expect(dungeondraftLink(releaseLinks(LINKS)['cc0-ai-free'].download)).toBe(
            'https://github.com/o/r/releases/download/v1.0.0/zephyr-cartography-assets-ai-free.dungeondraft_pack',
        );
        expect(channelFileName('zephyr-cartography-assets.dungeondraft_pack', 'everything')).toBe('zephyr-cartography-assets-everything.dungeondraft_pack');
        expect(() => dungeondraftLink('https://x/file.tar')).toThrow(/\.zip/u);
    });
});

describe('channelPack', () => {
    it('ships everything in Everything', () => {
        expect(channelPack(PACK, 'everything')).toEqual(PACK);
    });

    it('leaves non-CC0 parts out of CC0: stamps, a kept stamp’s sound, texture roles and sets, ambience', () => {
        const out = channelPack(PACK, 'cc0');
        expect(JSON.stringify(out)).not.toContain('ext/');
        expect(ids(out, 'stamps')).toEqual(['ai', 'legacy', 'photo', 'voiced']);
        expect(JSON.stringify(out['stamps'])).not.toContain('"sound"');
        expect(ids(out, 'textureSets')).toEqual(['painted', 'photo']);
        expect(JSON.stringify(out['textureSets'])).toContain('"resolutions":{"floor":"1K"}');
        expect(out['ambience']).toEqual({
            sounds: { fire: { path: 'cc0/fire.ogg', provenance: cc0 } },
            particles: { brazier: [{ textures: ['cc0/smoke.webp'], provenance: cc0 }] },
        });
    });

    it('carries no music, character art or tokens in any release: they are gallery-only', () => {
        const library = {
            ...PACK,
            tokens: [{ id: 't', provenance: cc0 }],
            characterArt: [{ id: 'c', provenance: cc0 }],
            music: [{ id: 'm', provenance: cc0, path: 'cc0/music/m.ogg' }],
            tiles: [{ id: 'tile', provenance: cc0 }],
        };
        for (const channel of CHANNELS) {
            const out = channelPack(library, channel);
            expect(Object.keys(out)).not.toEqual(expect.arrayContaining(['tokens']));
            expect(['tokens', 'characterArt', 'music'].filter((key) => key in out)).toEqual([]);
            expect(ids(out, 'tiles')).toEqual(['tile']);
        }
    });

    it('leaves out of the AI-free channels whatever its provenance flags as AI-generated, from any source', () => {
        const broughtIn = { ...PACK, stamps: [{ id: 'elsewhere-ai', provenance: { ...cc0, ai: true }, variants: [{ image: 'cc0/e.webp' }] }] };
        expect(ids(channelPack(broughtIn, 'cc0-ai-free'), 'stamps')).toEqual([]);
        expect(ids(channelPack(broughtIn, 'cc0'), 'stamps')).toEqual(['elsewhere-ai']);
    });

    it('leaves AI-generated parts out of the AI-free channels, a stamp recording no provenance among them', () => {
        expect(ids(channelPack(PACK, 'everything-ai-free'), 'stamps')).toEqual(['by', 'photo', 'voiced']);
        expect(ids(channelPack(PACK, 'everything-ai-free'), 'textureSets')).toEqual(['photo', 'byset']);
        const cc0AiFree = channelPack(PACK, 'cc0-ai-free');
        expect(ids(cc0AiFree, 'stamps')).toEqual(['photo', 'voiced']);
        expect(ids(cc0AiFree, 'textureSets')).toEqual(['photo']);
    });
});

describe('releasesHolding', () => {
    it('holds a CC0 piece made by people in every release, an AI one in the two that keep AI art, CC BY in Everything alone', () => {
        expect(releasesHolding({ license: 'CC0-1.0', ai: false }, false)).toEqual(['cc0', 'everything', 'cc0-ai-free', 'everything-ai-free']);
        expect(releasesHolding({ license: 'CC0-1.0', ai: true }, false)).toEqual(['cc0', 'everything']);
        expect(releasesHolding({ license: 'CC-BY-4.0', ai: false }, false)).toEqual(['everything', 'everything-ai-free']);
        expect(releasesHolding({ license: 'CC0-1.0', ai: false }, true)).toEqual([]);
        expect(RELEASE_LABELS['cc0-ai-free']).toBe('CC0 AI-free');
    });
});

describe('channelModule', () => {
    it('points each channel’s module.json at its own manifest and archive; beyond CC0 it says no one licence covers it', () => {
        const moduleJson = { id: 'zephyr-cartography-assets', license: 'CC0-1.0', manifest: 'old', download: 'old' };
        expect(channelModule(moduleJson, LINKS, 'cc0', false)).toEqual({ ...moduleJson, ...LINKS });
        expect(channelModule(moduleJson, LINKS, 'cc0-ai-free', false)).toEqual({ ...moduleJson, ...channelLinks(LINKS, 'cc0-ai-free') });
        expect(channelModule(moduleJson, LINKS, 'everything', false)).toEqual({
            ...moduleJson,
            ...channelLinks(LINKS, 'everything'),
            license: ALL_LICENSE_NOTE,
        });
    });

    it('declares the scene compendium where the release carries scenes, GM-only', () => {
        const moduleJson = { id: 'zephyr-cartography-assets', license: 'CC0-1.0', manifest: 'old', download: 'old' };
        expect(channelModule(moduleJson, LINKS, 'cc0', true)['packs']).toEqual([SCENES_PACK]);
        expect(SCENES_PACK).toMatchObject({ path: SCENES_PACK_PATH, type: 'Scene', ownership: { PLAYER: 'NONE' } });
    });
});

describe('nightlyVersion', () => {
    it('stamps the committed version with the UTC build date, so each night is newer', () => {
        expect(nightlyVersion('1.0.0', new Date('2026-11-24T23:30:00Z'))).toBe('1.0.0.20261124');
        expect(nightlyVersion('1.0.0', new Date('2026-12-01T00:00:00Z'))).toBe('1.0.0.20261201');
    });
});

describe('aliasRoles', () => {
    const textures = {
        'floor.hell-scarred-earth': 'ai/textures/painted/hell-scarred-earth.jpg',
        'floor.warp-scarred-earth': 'ai/textures/painted/hell-scarred-earth.jpg',
        'floor.warp-lone': 'ai/textures/painted/warp-lone.jpg',
        'floor.cobbles': 'ai/textures/painted/cobbles.jpg',
    };
    it('names a coined role drawing the image a clean role draws, never a coined role with an image of its own', () => {
        expect([...aliasRoles(textures)]).toEqual(['floor.warp-scarred-earth']);
    });
    it('drops the alias from every per-role field, keeping the set and its provenance', () => {
        const set = {
            id: 'painted',
            provenance: { source: 'x' },
            textures,
            tileSquares: { 'floor.hell-scarred-earth': 4, 'floor.warp-scarred-earth': 4 },
        };
        const kept = withoutAliases(set);
        expect(Object.keys(kept['textures'] as object)).not.toContain('floor.warp-scarred-earth');
        expect(kept['tileSquares']).toEqual({ 'floor.hell-scarred-earth': 4 });
        expect(kept['provenance']).toEqual({ source: 'x' });
        expect(withoutAliases({ id: 'clean', textures: { 'floor.cobbles': 'a.jpg' } })).toEqual({ id: 'clean', textures: { 'floor.cobbles': 'a.jpg' } });
    });
});

describe('release size', () => {
    it('resizes stamp images only, never textures or other files', () => {
        expect(releaseSized('ai/stamps/interior/bench_01.webp')).toBe(true);
        expect(releaseSized('cc0/stamps/kenney/chair.png')).toBe(true);
        expect(releaseSized('ai/textures/painted/cobbles.jpg')).toBe(false);
        expect(releaseSized('ai/stamps/interior/notes.json')).toBe(false);
    });
    it('records a variant above the release side at its step (768 px rounds to 512) and leaves smaller ones alone', () => {
        const pack = {
            stamps: [{ id: 'a', variants: [{ resolution: '2K' }, { resolution: '512' }, { resolution: '8K' }, { resolution: '1K' }, { resolution: '256' }] }],
            textureSets: [],
        };
        expect(RELEASE_STEP).toBe('512');
        expect(atReleaseSize(pack)).toEqual({
            stamps: [
                {
                    id: 'a',
                    variants: [{ resolution: '512' }, { resolution: '512' }, { resolution: '512' }, { resolution: '512' }, { resolution: '256' }],
                },
            ],
            textureSets: [],
        });
    });
    it('rounds a side to the nearest step as the pack does, a tie to the smaller', () => {
        expect([nearestStep(768), nearestStep(1024), nearestStep(800), nearestStep(1), nearestStep(9000)]).toEqual(['512', '1K', '1K', '32', '8K']);
    });
});
