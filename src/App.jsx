import { useState, useEffect } from 'react';
import { Command } from '@tauri-apps/plugin-shell';
import { downloadDir } from '@tauri-apps/api/path';
import { open } from '@tauri-apps/plugin-dialog';
import {
  fetchMediaInfo,
  extractAvailableFormats,
  buildDownloadArgs,
} from './utils/ytdlp';
import MediaPreview from './components/MediaPreview';
import DownloadQueue from './components/DownloadQueue';
import './App.css';

function App() {
  const [url, setUrl] = useState('');
  const [mediaInfo, setMediaInfo] = useState(null);
  const [isScanning, setIsScanning] = useState(false);

  // Dynamically scanned formats from the pasted link
  const [scannedFormats, setScannedFormats] = useState({
    videoOptions: [],
    audioOptions: [],
  });

  const [mode, setMode] = useState('video'); // 'video' | 'audio'
  const [selectedFormatId, setSelectedFormatId] = useState('');
  const [audioTargetFormat, setAudioTargetFormat] = useState('mp3');
  const [embedMeta, setEmbedMeta] = useState(true);

  // Custom save directory (persisted in localStorage)
  const [savePath, setSavePath] = useState(
    () => localStorage.getItem('streamsave_save_path') || ''
  );

  const [queue, setQueue] = useState([]);

  useEffect(() => {
    if (!savePath) {
      downloadDir().then((dir) => setSavePath(dir));
    }
  }, [savePath]);

  const handleChooseFolder = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      defaultPath: savePath || undefined,
      title: 'Choose Download Folder',
    });

    if (selected) {
      setSavePath(selected);
      localStorage.setItem('streamforge_save_path', selected);
    }
  };

  // Switch between Video and Audio tabs and pick the best scanned option automatically
  const handleModeChange = (newMode) => {
    setMode(newMode);
    if (newMode === 'video') {
      setSelectedFormatId(scannedFormats.videoOptions[0]?.id || '');
    } else {
      setSelectedFormatId(scannedFormats.audioOptions[0]?.id || '');
    }
  };

  // Scan URL for title, thumbnail, and all available formats
  const handleUrlChange = async (e) => {
    const newUrl = e.target.value;
    setUrl(newUrl);

    if (newUrl.trim().startsWith('http')) {
      setIsScanning(true);
      setMediaInfo(null);
      setScannedFormats({ videoOptions: [], audioOptions: [] });
      setSelectedFormatId('');

      try {
        const info = await fetchMediaInfo(newUrl.trim());
        setMediaInfo(info);

        const formats = extractAvailableFormats(info);
        setScannedFormats(formats);

        // Pre-select the highest quality option for the active mode
        if (mode === 'video' && formats.videoOptions.length > 0) {
          setSelectedFormatId(formats.videoOptions[0].id);
        } else if (mode === 'audio' && formats.audioOptions.length > 0) {
          setSelectedFormatId(formats.audioOptions[0].id);
        }
      } catch {
        setMediaInfo(null);
      } finally {
        setIsScanning(false);
      }
    } else {
      setMediaInfo(null);
      setScannedFormats({ videoOptions: [], audioOptions: [] });
      setSelectedFormatId('');
    }
  };

  const updateJob = (id, updates) => {
    setQueue((prev) =>
      prev.map((job) => (job.id === id ? { ...job, ...updates } : job))
    );
  };

  const handleAddToQueue = (e) => {
    e.preventDefault();
    if (!url.trim()) return;

    // Build a clean label for the queue badge
    let badgeLabel = 'Best MP4';
    if (mode === 'audio') {
      badgeLabel = audioTargetFormat.toUpperCase();
    } else {
      const chosenVideo = scannedFormats.videoOptions.find(
        (v) => v.id === selectedFormatId
      );
      if (chosenVideo) {
        badgeLabel = chosenVideo.label.split(' • ')[0]; // e.g. "1080p (60fps)"
      }
    }

    const newJob = {
      id: Date.now() + Math.random(),
      url: url.trim(),
      title: mediaInfo?.title || url.trim(),
      mode,
      selectedFormatId,
      audioTargetFormat,
      badgeLabel,
      embedMeta,
      customDir: savePath,
      progress: 0,
      status: 'queued',
      statusText: 'Waiting in queue...',
    };

    setQueue((prev) => [...prev, newJob]);
    setUrl('');
    setMediaInfo(null);
    setScannedFormats({ videoOptions: [], audioOptions: [] });
    setSelectedFormatId('');
  };

  useEffect(() => {
    const isBusy = queue.some((job) => job.status === 'downloading');
    if (isBusy) return;

    const nextJob = queue.find((job) => job.status === 'queued');
    if (!nextJob) return;

    const processJob = async (job) => {
      updateJob(job.id, {
        status: 'downloading',
        statusText: 'Starting download...',
      });

      try {
        const args = await buildDownloadArgs(job);
        const command = Command.sidecar('binaries/yt-dlp', args);

        command.stdout.on('data', (line) => {
          const match = line.match(/\[download\]\s+(\d+\.\d+)%/);
          if (match) {
            updateJob(job.id, {
              progress: parseFloat(match[1]),
              statusText: `Downloading: ${match[1]}%`,
            });
          } else if (
            line.includes('[Merger]') ||
            line.includes('[ExtractAudio]') ||
            line.includes('ffmpeg')
          ) {
            updateJob(job.id, {
              statusText: 'Merging & converting with FFmpeg...',
            });
          }
        });

        const result = await command.execute();

        if (result.code === 0) {
          updateJob(job.id, {
            progress: 100,
            status: 'done',
            statusText: 'Download complete!',
          });
        } else {
          const errorLines = result.stderr.trim().split('\n');
          const lastError =
            errorLines[errorLines.length - 1] || 'Download failed.';
          updateJob(job.id, {
            status: 'error',
            statusText: lastError,
          });
        }
      } catch (err) {
        updateJob(job.id, {
          status: 'error',
          statusText: `Error: ${err.message || 'Execution failed'}`,
        });
      }
    };

    processJob(nextJob);
  }, [queue]);

  const removeJob = (id) => {
    setQueue((prev) => prev.filter((job) => job.id !== id));
  };

  const clearCompleted = () => {
    setQueue((prev) =>
      prev.filter((job) => job.status !== 'done' && job.status !== 'error')
    );
  };

  return (
    <main className="container">
      <header className="header">
        <h1>StreamSave</h1>
        <p className="subtitle">Fast, lightweight video & audio downloader</p>
      </header>

      <div className="mode-tabs">
        <button
          type="button"
          className={mode === 'video' ? 'active' : ''}
          onClick={() => handleModeChange('video')}
        >
          Video (MP4)
        </button>
        <button
          type="button"
          className={mode === 'audio' ? 'active' : ''}
          onClick={() => handleModeChange('audio')}
        >
          Audio Only
        </button>
      </div>

      <form onSubmit={handleAddToQueue} className="download-form">
        <input
          type="url"
          placeholder="Paste video URL to scan available formats..."
          value={url}
          onChange={handleUrlChange}
          required
        />

        {isScanning && (
          <p className="hint">Scanning available resolutions & formats...</p>
        )}
        <MediaPreview info={mediaInfo} />

        {/* Dynamic Format Dropdowns */}
        {mode === 'video' ? (
          <div className="controls">
            <select
              value={selectedFormatId}
              onChange={(e) => setSelectedFormatId(e.target.value)}
              disabled={isScanning}
            >
              {scannedFormats.videoOptions.length > 0 ? (
                scannedFormats.videoOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))
              ) : (
                <option value="">
                  {isScanning ? 'Scanning...' : 'Best Available (Auto)'}
                </option>
              )}
            </select>

            <button
              type="submit"
              className="primary-btn"
              disabled={!url.trim() || isScanning}
            >
              + Add to Queue
            </button>
          </div>
        ) : (
          <>
            <div className="controls">
              <select
                value={selectedFormatId}
                onChange={(e) => setSelectedFormatId(e.target.value)}
                disabled={isScanning}
              >
                {scannedFormats.audioOptions.length > 0 ? (
                  scannedFormats.audioOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      Source: {opt.label}
                    </option>
                  ))
                ) : (
                  <option value="">
                    {isScanning ? 'Scanning...' : 'Best Source Audio (Auto)'}
                  </option>
                )}
              </select>

              <select
                value={audioTargetFormat}
                onChange={(e) => setAudioTargetFormat(e.target.value)}
              >
                <option value="mp3">Convert to MP3</option>
                <option value="m4a">Convert to M4A</option>
                <option value="opus">Convert to Opus</option>
                <option value="wav">Convert to WAV</option>
              </select>
            </div>

            <button
              type="submit"
              className="primary-btn full-width"
              disabled={!url.trim() || isScanning}
            >
              + Add Audio to Queue
            </button>
          </>
        )}

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={embedMeta}
            onChange={(e) => setEmbedMeta(e.target.checked)}
          />
          {mode === 'video'
            ? 'Embed subtitles & metadata'
            : 'Embed cover thumbnail & audio tags'}
        </label>
      </form>

      {/* Save Folder Picker Bar */}
      <div className="folder-bar">
        <div className="folder-info">
          <span className="folder-label">Save to:</span>
          <span className="folder-path" title={savePath}>
            {savePath || 'Downloads'}
          </span>
        </div>
        <button
          type="button"
          className="secondary-btn"
          onClick={handleChooseFolder}
        >
          Change
        </button>
      </div>

      <DownloadQueue
        queue={queue}
        onRemove={removeJob}
        onClearCompleted={clearCompleted}
      />
    </main>
  );
}

export default App;
