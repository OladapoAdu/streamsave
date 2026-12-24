# StreamSave

Got tired of IDM registration popups and subscription-locked downloaders, so I built **StreamSave** — a fast, lightweight cross-platform desktop video and audio downloader built with **React** and **Tauri**.

Instead of bundling a heavy Chromium browser like Electron apps, StreamSave uses your OS's native webview alongside `yt-dlp` and `FFmpeg` to deliver instant startup, low RAM usage, and full-speed stream merging.

## Features
- **Video & Audio Modes:** Download full high-definition MP4 videos (up to 4K/60fps) or extract standalone audio tracks in MP3, M4A, Opus, or WAV.
- **Smart Stream Scanning:** Automatically inspects pasted URLs to display real available resolutions, frame rates, audio bitrates, and estimated file sizes before downloading.
- **Seamless Stream Merging:** Automatically pairs `yt-dlp` and `FFmpeg` to merge separate high-bitrate video and audio streams cleanly.
- **Multi-Item Download Queue:** Queue up multiple videos and audio tracks at once with live, per-item progress bars.
- **Metadata & Cover Art Embedding:** Automatically embeds video thumbnails as album art and attaches metadata/subtitles to finished files.
- **Custom Save Directory:** Pick and remember your preferred output folder using the native OS file picker.

## Tech Stack
- **Frontend:** React (JavaScript), Vite, CSS3
- **Desktop Runtime:** Tauri v2 (Rust)
- **Media Engine:** `yt-dlp` & `FFmpeg` (Sidecar binaries)

## Installation (Windows)
1. Go to the [Releases](../../releases) page.
2. Download the latest `StreamSave_x.x.x_x64-setup.exe` installer.
3. Run the setup wizard and launch **StreamSave** from your Start Menu.

## Local Development Setup

### Prerequisites
- [Node.js](https://nodejs.org) (LTS)
- [Rust (`rustup`)](https://rustup.rs) + OS C++ Build Tools

### 1. Clone & Install Dependencies
```bash
git clone https://github.com
cd streamsave
npm install
