// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Where the gallery's own image copies are served from. The thumbnails and
 * previews (about 4 GB) outgrew GitHub Pages: its file sync times out past
 * 10 minutes and its published-site limit is 1 GB. So the Pages site carries
 * only the page, its index, audio and scenes, and the images are loaded from
 * the repository on GitHub, pinned to the commit the site was built from, so
 * they always match its index (operator, qq #270, 2026-12-09: "Shrink below
 * 1gb and serve the files from the release / GitHub not pages"). Pure.
 */
import { isExternal } from './external';

/** The folders under gallery/public/ that the Pages site no longer carries. */
export const OFF_SITE_FOLDERS = ['thumbs/', 'previews/'] as const;

/** The build's media base (vite.config.ts), or '' for a local build, which serves the images itself. */
declare const __MEDIA_BASE__: string | undefined;
const MEDIA_BASE = typeof __MEDIA_BASE__ === 'string' ? __MEDIA_BASE__ : '';

/**
 * The address to load the gallery file at `path` (relative to gallery/public/)
 * from: `base` + path for a thumbnail or preview, else `path` as it is (a web
 * link, or a file the site still carries).
 */
export function mediaUrl(path: string, base: string = MEDIA_BASE): string {
    if (base === '' || isExternal(path) || !OFF_SITE_FOLDERS.some((folder) => path.startsWith(folder))) {
        return path;
    }
    return `${base}${path}`;
}
