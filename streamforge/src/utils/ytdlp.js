import { Command } from '@tauri-apps/plugin-shell';
import { downloadDir } from '@tauri-apps/api/path';

// Helper to turn raw bytes into readable MB/GB
function formatBytes(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `~${(mb / 1024).toFixed(1)} GB` : `~${mb.toFixed(1)} MB`;
}

// Parse info.formats from yt-dlp --dump-json into clean dropdown options
export function extractAvailableFormats(info) {
  if (!info || !Array.isArray(info.formats)) {
    return { videoOptions: [], audioOptions: [] };
  }

  // Grab the best audio stream size so we can estimate total merged MP4 file size
  const audioStreams = info.formats.filter(
    (f) => f.vcodec === 'none' && f.acodec !== 'none'
  );
  const bestAudioSize = audioStreams.reduce(
    (max, f) => Math.max(max, f.filesize || f.filesize_approx || 0),
    0
  );

  // 1. Scan & deduplicate Video streams by height + fps (e.g., 1080p60 vs 1080p)
  const videoMap = new Map();
  info.formats.forEach((f) => {
    if (f.vcodec && f.vcodec !== 'none' && f.height) {
      const fpsTag = f.fps && f.fps > 30 ? `${Math.round(f.fps)}` : '';
      const key = `${f.height}p${fpsTag}`;
      const videoSize = f.filesize || f.filesize_approx || 0;
      const totalSize = videoSize ? videoSize + bestAudioSize : 0;

      // Prefer H.264 (avc1) or larger/clearer stream when deduplicating identical resolutions
      const existing = videoMap.get(key);
      if (!existing || (f.vcodec.startsWith('avc1') && !existing.isAvc)) {
        videoMap.set(key, {
          id: f.format_id,
          height: f.height,
          fps: f.fps || 30,
          isAvc: f.vcodec.startsWith('avc1'),
          label: `${f.height}p${fpsTag ? ` (${fpsTag}fps)` : ''}${
            totalSize ? ` • ${formatBytes(totalSize)}` : ''
          }`,
        });
      }
    }
  });

  // Sort highest resolution first
  const videoOptions = Array.from(videoMap.values()).sort(
    (a, b) => b.height - a.height || b.fps - a.fps
  );

  // 2. Scan Audio streams by bitrate (abr)
  const audioOptions = audioStreams
    .filter((f) => f.abr)
    .sort((a, b) => (b.abr || 0) - (a.abr || 0))
    .reduce((acc, f) => {
      const bitrate = Math.round(f.abr);
      if (!acc.some((item) => item.abr === bitrate)) {
        const size = f.filesize || f.filesize_approx || 0;
        acc.push({
          id: f.format_id,
          abr: bitrate,
          ext: f.ext,
          label: `${bitrate} kbps (${f.ext.toUpperCase()})${
            size ? ` • ${formatBytes(size)}` : ''
          }`,
        });
      }
      return acc;
    }, []);

  return { videoOptions, audioOptions };
}

export async function fetchMediaInfo(url) {
  const command = Command.sidecar('binaries/yt-dlp', [
    '--dump-json',
    '--no-playlist',
    url,
  ]);

  const result = await command.execute();
  if (result.code !== 0) {
    throw new Error('Could not scan video formats.');
  }
  return JSON.parse(result.stdout);
}

export async function buildDownloadArgs({
  url,
  mode,
  selectedFormatId,
  audioTargetFormat,
  embedMeta,
  customDir,
}) {
  const outputDir = customDir || (await downloadDir());
  const outputTemplate = `${outputDir}/%(title)s.%(ext)s`;
  const args = ['--newline', '--no-playlist', '-o', outputTemplate];

  if (mode === 'audio') {
    // Use the exact scanned audio stream if selected, or bestaudio fallback
    const streamSelector = selectedFormatId || 'bestaudio/best';
    args.push(
      '-f',
      streamSelector,
      '-x',
      '--audio-format',
      audioTargetFormat || 'mp3',
      '--audio-quality',
      '0'
    );
    if (embedMeta) {
      args.push('--embed-thumbnail', '--add-metadata');
    }
  } else {
    // Merge the exact selected video format_id with the best available audio into MP4
    const streamSelector = selectedFormatId
      ? `${selectedFormatId}+bestaudio/best`
      : 'bestvideo+bestaudio/best';

    args.push('-f', streamSelector, '--merge-output-format', 'mp4');
    if (embedMeta) {
      args.push('--embed-subs', '--add-metadata');
    }
  }

  args.push(url);
  return args;
}
