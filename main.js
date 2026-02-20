const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

// ffmpeg setup
let ffmpegPath, ffprobePath;
try {
  ffmpegPath = require('ffmpeg-static');
  ffprobePath = require('ffprobe-static').path;
} catch (e) {
  console.warn('ffmpeg-static not found, will use system ffmpeg');
  ffmpegPath = 'ffmpeg';
  ffprobePath = 'ffprobe';
}

const ffmpeg = require('fluent-ffmpeg');
ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 700,
    title: 'Chopped Meat – Video Editor',
    backgroundColor: '#0a0a0c',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'src', 'preload.js')
    },
    icon: path.join(__dirname, 'assets', 'icon.png'),
    show: false
  });

  mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Remove menu bar on Windows
  if (process.platform === 'win32') {
    mainWindow.setMenu(null);
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ─── IPC: Open file dialog ───
ipcMain.handle('open-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Medien importieren',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Alle Medien', extensions: ['mp4','webm','mov','avi','mkv','m4v','flv','wmv','mp3','wav','ogg','aac','flac','m4a','wma','opus','png','jpg','jpeg','gif','webp','bmp'] },
      { name: 'Video', extensions: ['mp4','webm','mov','avi','mkv','m4v','flv','wmv'] },
      { name: 'Audio', extensions: ['mp3','wav','ogg','aac','flac','m4a','wma','opus'] },
      { name: 'Bilder', extensions: ['png','jpg','jpeg','gif','webp','bmp'] }
    ]
  });
  if (result.canceled) return [];

  const files = [];
  for (const filePath of result.filePaths) {
    const info = await getMediaInfo(filePath);
    files.push(info);
  }
  return files;
});

// ─── IPC: Get media info via ffprobe ───
function getMediaInfo(filePath) {
  return new Promise((resolve) => {
    const ext = path.extname(filePath).toLowerCase();
    const name = path.basename(filePath);
    const videoExts = ['.mp4','.webm','.mov','.avi','.mkv','.m4v','.flv','.wmv'];
    const audioExts = ['.mp3','.wav','.ogg','.aac','.flac','.m4a','.wma','.opus'];
    const imageExts = ['.png','.jpg','.jpeg','.gif','.webp','.bmp'];

    let type = 'video';
    if (audioExts.includes(ext)) type = 'audio';
    else if (imageExts.includes(ext)) type = 'image';

    if (type === 'image') {
      resolve({ path: filePath, name, type, duration: 5, width: 0, height: 0, hasAudio: false });
      return;
    }

    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err) {
        resolve({ path: filePath, name, type, duration: 10, width: 0, height: 0, hasAudio: false });
        return;
      }
      const duration = metadata.format.duration || 0;
      const videoStream = metadata.streams.find(s => s.codec_type === 'video');
      const audioStream = metadata.streams.find(s => s.codec_type === 'audio');
      const width = videoStream ? videoStream.width : 0;
      const height = videoStream ? videoStream.height : 0;

      resolve({
        path: filePath,
        name,
        type,
        duration: parseFloat(duration),
        width,
        height,
        hasAudio: !!audioStream,
        codec: videoStream ? videoStream.codec_name : (audioStream ? audioStream.codec_name : ''),
        bitrate: metadata.format.bit_rate ? Math.round(metadata.format.bit_rate / 1000) : 0,
        fps: videoStream ? (() => { try { const parts = videoStream.r_frame_rate.split('/'); return parts.length === 2 ? parseInt(parts[0])/parseInt(parts[1]) : parseFloat(videoStream.r_frame_rate); } catch(e) { return 0; } })() : 0,
        size: metadata.format.size || 0
      });
    });
  });
}

ipcMain.handle('get-media-info', async (event, filePath) => {
  return await getMediaInfo(filePath);
});

// ─── IPC: Export video ───
ipcMain.handle('export-video', async (event, options) => {
  const {
    outputName,
    format,       // 'mp4' or 'webm'
    quality,      // 'high','medium','low'
    resolution,   // '1920x1080' etc
    fps,
    tracks,       // array of track data with clips
    totalDuration,
    brightness,
    contrast,
    saturation
  } = options;

  // Ask user where to save
  const ext = format === 'mp4' ? 'mp4' : 'webm';
  const saveResult = await dialog.showSaveDialog(mainWindow, {
    title: 'Video exportieren',
    defaultPath: `${outputName}.${ext}`,
    filters: [
      { name: `${ext.toUpperCase()} Video`, extensions: [ext] }
    ]
  });

  if (saveResult.canceled) return { success: false, reason: 'cancelled' };
  const outputPath = saveResult.filePath;

  // Quality presets
  const crfMap = { high: '18', medium: '23', low: '28' };
  const crf = crfMap[quality] || '23';
  const [resW, resH] = resolution.split('x').map(Number);

  try {
    // Build ffmpeg command
    // Collect all video clips from video tracks (non-muted)
    const videoClips = [];
    const audioClips = [];

    for (const track of tracks) {
      if (track.muted) continue;
      for (const clip of track.clips) {
        if (track.type === 'video') {
          videoClips.push({
            path: clip.filePath,
            startTime: clip.startTime,
            duration: clip.duration,
            speed: clip.speed / 100,
            volume: track.removeAudio ? 0 : clip.volume / 100
          });
          if (!track.removeAudio && clip.volume > 0) {
            audioClips.push({
              path: clip.filePath,
              startTime: clip.startTime,
              duration: clip.duration,
              speed: clip.speed / 100,
              volume: clip.volume / 100,
              type: 'video-audio'
            });
          }
        } else if (track.type === 'audio') {
          audioClips.push({
            path: clip.filePath,
            startTime: clip.startTime,
            duration: clip.duration,
            speed: clip.speed / 100,
            volume: clip.volume / 100,
            type: 'audio'
          });
        }
      }
    }

    // Simple export: if single video clip, direct transcode
    if (videoClips.length === 1 && audioClips.length <= 1) {
      const clip = videoClips[0];
      await new Promise((resolve, reject) => {
        let cmd = ffmpeg(clip.path)
          .outputOptions([
            '-c:v', format === 'mp4' ? 'libx264' : 'libvpx-vp9',
            '-crf', crf,
            '-preset', 'medium',
            `-r`, String(fps),
            '-pix_fmt', 'yuv420p',
          ]);

        // Video filters: scale to fit (keep aspect ratio) + pad with black
        const vFilters = [
          `scale=${resW}:${resH}:force_original_aspect_ratio=decrease`,
          `pad=${resW}:${resH}:(ow-iw)/2:(oh-ih)/2:black`,
          `setsar=1`
        ];
        const b = brightness !== 0 ? brightness / 100 : 0;
        const c = contrast !== 0 ? 1 + contrast / 100 : 1;
        const s = saturation !== 0 ? 1 + saturation / 100 : 1;
        if (b !== 0 || c !== 1 || s !== 1) {
          vFilters.push(`eq=brightness=${b}:contrast=${c}:saturation=${s}`);
        }
        cmd = cmd.videoFilters(vFilters);

        // Audio
        const aClip = audioClips[0];
        if (aClip && aClip.volume > 0) {
          cmd = cmd.outputOptions(['-c:a', 'aac', '-b:a', '192k']);
          if (aClip.volume !== 1) {
            cmd = cmd.audioFilters(`volume=${aClip.volume}`);
          }
        } else {
          cmd = cmd.noAudio();
        }

        cmd
          .on('progress', (p) => {
            if (p.percent) {
              mainWindow.webContents.send('export-progress', Math.min(99, Math.round(p.percent)));
            }
          })
          .on('end', () => resolve())
          .on('error', (err) => reject(err))
          .save(outputPath);
      });
    } else if (videoClips.length > 0) {
      // Complex export with multiple clips using concat
      // Create a temporary file list for concat
      const tmpDir = os.tmpdir();
      const listFile = path.join(tmpDir, 'chopped_meat_concat.txt');
      const listContent = videoClips
        .sort((a, b) => a.startTime - b.startTime)
        .map(c => `file '${c.path.replace(/'/g, "'\\''")}'`)
        .join('\n');
      fs.writeFileSync(listFile, listContent);

      await new Promise((resolve, reject) => {
        ffmpeg()
          .input(listFile)
          .inputOptions(['-f', 'concat', '-safe', '0'])
          .videoFilters([
            `scale=${resW}:${resH}:force_original_aspect_ratio=decrease`,
            `pad=${resW}:${resH}:(ow-iw)/2:(oh-ih)/2:black`,
            `setsar=1`
          ])
          .outputOptions([
            '-c:v', format === 'mp4' ? 'libx264' : 'libvpx-vp9',
            '-crf', crf,
            '-preset', 'medium',
            `-r`, String(fps),
            '-pix_fmt', 'yuv420p',
            '-c:a', 'aac',
            '-b:a', '192k'
          ])
          .on('progress', (p) => {
            if (p.percent) {
              mainWindow.webContents.send('export-progress', Math.min(99, Math.round(p.percent)));
            }
          })
          .on('end', () => {
            try { fs.unlinkSync(listFile); } catch(e) {}
            resolve();
          })
          .on('error', (err) => {
            try { fs.unlinkSync(listFile); } catch(e) {}
            reject(err);
          })
          .save(outputPath);
      });
    }

    mainWindow.webContents.send('export-progress', 100);
    return { success: true, path: outputPath };
  } catch (err) {
    console.error('Export error:', err);
    return { success: false, reason: err.message };
  }
});

// ─── IPC: Show file in folder ───
ipcMain.handle('show-in-folder', (event, filePath) => {
  shell.showItemInFolder(filePath);
});

// ─── IPC: Get temp path for thumbnails ───
ipcMain.handle('get-thumbnail', async (event, filePath, time) => {
  const tmpDir = path.join(os.tmpdir(), 'chopped-meat-thumbs');
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

  const hash = filePath.replace(/[^a-z0-9]/gi, '_').slice(-40);
  const thumbPath = path.join(tmpDir, `${hash}_${time}.jpg`);

  if (fs.existsSync(thumbPath)) return thumbPath;

  return new Promise((resolve) => {
    ffmpeg(filePath)
      .seekInput(time)
      .frames(1)
      .size('96x54')
      .output(thumbPath)
      .on('end', () => resolve(thumbPath))
      .on('error', () => resolve(null))
      .run();
  });
});
