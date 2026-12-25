import { execFile } from 'node:child_process'
import { mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'

const run = promisify(execFile)
const photosDir = path.resolve(import.meta.dirname, '..', 'src', 'photos')
const IMAGE = /\.(jpe?g|png|webp|avif)$/i
const VIDEO = /\.(mp4|m4v|mov|webm|ogv|mkv|avi|mpe?g|3gp)$/i
const tmp = await mkdtemp(path.join(os.tmpdir(), 'photos-'))

// Work on several files at once; split libvips threads between them so the cores aren't oversubscribed.
const cores = os.availableParallelism()
const WORKERS = Math.min(4, cores)
sharp.concurrency(Math.max(1, Math.floor(cores / WORKERS)))

// Write to a temp name then rename, so an interrupted run never leaves a half-written file that later gets skipped.
async function save(pipeline, destination) {
  const partial = `${destination}.partial`
  await pipeline.toFile(partial)
  if ((await stat(partial)).size === 0) throw new Error(`${path.basename(destination)}: produced an empty file`)
  await rename(partial, destination)
}

const thumbOf = (pipeline) => pipeline.resize({ width: 600, withoutEnlargement: true }).webp({ quality: 82 })

async function processFile(albumName, dir, file) {
  const isVideo = VIDEO.test(file)
  const label = `${albumName}/${file}`

  if (isVideo) {
    const thumb = path.join(dir, file.replace(VIDEO, '-thumb.webp'))
    if (existsSync(thumb)) return
    const work = await mkdtemp(path.join(tmp, 'video-'))
    try {
      await run('qlmanage', ['-t', '-s', '600', '-o', work, path.join(dir, file)])
      await save(thumbOf(sharp(path.join(work, `${file}.png`))), thumb)
      console.log(`[photos] ${label} -> thumb`)
    } catch {
      console.warn(`[photos] ${label}: couldn't make a video thumbnail (needs macOS)`)
    }
    return
  }

  const isWebp = /\.webp$/i.test(file)
  const converted = isWebp ? path.join(dir, file) : path.join(dir, file.replace(IMAGE, '.webp'))
  const thumb = converted.replace(/\.webp$/i, '-thumb.webp')
  const needsConvert = !isWebp
  const needsThumb = !existsSync(thumb)
  if (!needsConvert && !needsThumb) return

  if (needsConvert) {
    // Decode the original once and write both the full-size WebP and the thumbnail from it.
    const original = path.join(dir, file)
    const lossless = /\.png$/i.test(file)
    const decoded = sharp(original).rotate()
    const jobs = [save(decoded.clone().webp(lossless ? { lossless: true } : { quality: 100 }), converted)]
    if (needsThumb) jobs.push(save(thumbOf(decoded.clone()), thumb))
    await Promise.all(jobs)
    await rm(original)
    console.log(`[photos] ${label} -> webp${needsThumb ? ' + thumb' : ''}`)
  } else {
    await save(thumbOf(sharp(converted)), thumb)
    console.log(`[photos] ${label} -> thumb`)
  }
}

// Collect the work first.
const tasks = []
for (const album of await readdir(photosDir, { withFileTypes: true })) {
  if (!album.isDirectory()) continue
  const dir = path.join(photosDir, album.name)
  for (const file of await readdir(dir)) {
    if (file.endsWith('-thumb.jpg')) {
      await rm(path.join(dir, file))
      continue
    }
    if (!(VIDEO.test(file) || IMAGE.test(file)) || file.endsWith('-thumb.webp')) continue
    tasks.push({ album: album.name, dir, file })
  }
}

// Simple worker pool.
let next = 0
let failed = 0
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    while (next < tasks.length) {
      const { album, dir, file } = tasks[next++]
      try {
        await processFile(album, dir, file)
      } catch (err) {
        failed++
        console.error(`[photos] ${album}/${file}: ${err.message}`)
      }
    }
  }),
)

await rm(tmp, { recursive: true, force: true })
if (failed) {
  console.error(`[photos] ${failed} file(s) failed`)
  process.exitCode = 1
}
