// npm run record [-- <film>...]
// Records the homepage films, then replaces the ones in assets/films.
const { execFile } = require('node:child_process')
const { copyFileSync, mkdirSync, readFileSync, rmSync } = require('node:fs')
const { availableParallelism } = require('node:os')
const { resolve } = require('node:path')
const site = resolve(__dirname, '..'), out = resolve(__dirname, 'out')

const listed = [...readFileSync(site + '/index.html', 'utf8').matchAll(/<a href="assets\/films\/(\w+)\.mp4"/g)].map(m => m[1])
const films = process.argv.length > 2 ? process.argv.slice(2) : listed
const queue = ['large', 'small'].flatMap(size => films.map(film => [film, size]))

rmSync(out, { recursive: true, force: true })
mkdirSync(out)
let failed = false
async function work() {
  for (let take; take = queue.shift();) {
    await new Promise(done => execFile(process.execPath, [resolve(__dirname, 'films.cjs'), ...take], { timeout: 900000 }, (error, stdout, stderr) => {
      process.stdout.write(stdout + stderr)
      if (error) failed = true, console.error(...take, 'failed')
      done()
    }))
  }
}

;(async () => {
  await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() >> 1)) }, work))
  if (failed) {
    console.error('Nothing was replaced. The takes are in films/out.')
    process.exit(1)
  }
  for (const film of films) for (const name of [film, film + '-small']) for (const type of ['mp4', 'webp']) copyFileSync(`${out}/${name}.${type}`, `${site}/assets/films/${name}.${type}`)
  console.log(`Replaced ${films.length} films in assets/films. Watch them before you push.`)
})()
