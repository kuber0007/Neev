import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { stat, rm, rename } from 'node:fs/promises'
import { check } from './guards.js'
import { accounts } from './providers.js'

const run = promisify(execFile)
let busy = false
const common = ['-v', 'error', '-protocol_whitelist', 'file', '-format_whitelist', 'mov,matroska,webm']
async function probe(file) {
  const { stdout } = await run(
    'ffprobe',
    [
      ...common,
      '-show_entries',
      'format=duration:stream=codec_type,width,height,duration:stream_disposition=attached_pic',
      '-of',
      'json',
      file,
    ],
    { timeout: 10000, killSignal: 'SIGKILL' },
  )
  const { streams, format } = JSON.parse(stdout)
  const tracks = streams.filter((s) => s.codec_type === 'video' && !s.disposition?.attached_pic)
  const track = tracks[0]
  check(
    tracks.length === 1 &&
      track.width * track.height > 0 &&
      track.width * track.height <= 9000000 &&
      Math.max(track.width, track.height) <= 4096,
    'Choose a single video track up to 4K.',
  )
  const duration = Number(format.duration)
  check(
    duration > 0 && duration <= 180 && streams.every((s) => !s.duration || Number(s.duration) <= 180),
    'Choose a video up to 3 minutes long with a readable duration.',
  )
  return duration
}

export async function optimizeVideo(input, destination, signal) {
  check(!busy, 'Another tour is processing. Try again shortly.', 503)
  busy = true
  const output = input + '.mp4'
  try {
    if (process.env.VIDEO_CLOUD_PROFILE) {
      const driver = accounts().get(process.env.VIDEO_CLOUD_PROFILE)
      check(driver?.transcode, 'Configure the private Cloudinary video profile in server settings.', 503)
      await driver.transcode(input, destination, signal)
      return
    }
    const duration = await probe(input)
    await run(
      'ffmpeg',
      [
        ...common,
        '-nostdin',
        '-xerror',
        '-threads',
        '2',
        '-i',
        input,
        '-map',
        '0:V:0',
        '-map',
        '0:a:0?',
        '-map_metadata',
        '-1',
        '-map_chapters',
        '-1',
        '-vf',
        "scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1",
        '-fpsmax',
        '30',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'veryfast',
        '-threads',
        '2',
        '-crf',
        '25',
        '-maxrate',
        '1800k',
        '-bufsize',
        '3600k',
        '-c:a',
        'aac',
        '-ac',
        '2',
        '-b:a',
        '96k',
        '-t',
        '180',
        '-fs',
        '52428800',
        '-movflags',
        '+faststart',
        output,
      ],
      { signal, timeout: 180000, killSignal: 'SIGKILL' },
    )
    const saved = await probe(output)
    check(
      saved >= duration - 0.25 && (await stat(output)).size <= 52428800,
      'Tour could not fit within 50 MiB. Choose a shorter video.',
    )
    await rename(output, destination)
  } catch (error) {
    if (error.publicStatus) throw error
    if (error.code === 'ENOENT')
      check(false, 'Video processing is unavailable. Install FFmpeg and ffprobe on the server.', 503)
    if (error.killed || signal.aborted)
      check(false, 'Video processing timed out. Choose a shorter clip.', 408)
    console.error('[video]', error.code)
    check(false, 'Unable to convert this tour. Check the file or export it as MP4.', 422)
  } finally {
    busy = false
    await rm(output, { force: true }).catch(() => console.error('[video] temporary cleanup failed'))
  }
}
