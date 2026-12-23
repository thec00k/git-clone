import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const scripts = [
  'check-card-binders.mjs',
  'check-neon-assets.mjs',
  'check-then-now.mjs',
  'check-memory-expansion.mjs',
  'check-workbench.mjs',
  'check-furniture.mjs',
  'check-woodland.mjs',
  'check-woodland-study-assets.mjs',
  'check-room-assets.mjs',
  'check-editor.mjs',
  'check-photo-batch.mjs',
  'check-free-spot.mjs',
  'check-hung-photos.mjs',
  'check-import-limits.mjs',
  'check-photo-import.mjs',
  'check-framed-photo.mjs',
  'check-friend-notes.mjs',
  'check-memory-features.mjs',
  'check-discoveries.mjs',
  'check-discovery-geometry.mjs',
  'check-room-music.mjs',
  'check-seasons.mjs',
  'check-storage.mjs',
  'check-original-cleanup.mjs',
  'check-sync.mjs',
  'check-limits.mjs',
  'check-moderation.mjs',
  'check-image-processing.mjs',
  'check-licences.mjs',
  'check-strip-metadata.mjs',
  'check-stamps.mjs',
  'check-room-age.mjs',
  'check-lettering.mjs',
  'check-security-headers.mjs',
  'check-site-lock.mjs',
  'check-feedback.mjs',
  'check-asset-credits.mjs',
  'check-room-shop.mjs',
  'check-soundcloud.mjs',
  'check-spotify.mjs',
  'check-room-themes.mjs',
  'check-display-case-leak.mjs',
  'check-model-cache-eviction.mjs',
  'check-frame-allocations.mjs',
  'check-start-camera.mjs',
  'check-constant-lights.mjs',
  'check-render-stability.mjs',
];
for (const script of scripts) {
  process.stdout.write(`\nChecking ${script}\n`);
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url))], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stdio: 'inherit',
  });
  if (result.error || result.status !== 0) {
    if (result.error) console.error(result.error.message);
    process.exit(result.status ?? 1);
  }
}
console.log(
  '\nAll automated acceptance checks passed. Browser and real-device checks are tracked in docs/project-status.md.',
);
