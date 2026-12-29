// The script for every homepage film: what the pointer and keys do, and when.
// Durations are in frames. record.cjs runs this once for each film and size.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { writeFileSync } = require('node:fs')
const { once } = require('node:events')
const { resolve } = require('node:path')
const { path: ffmpeg } = require('@ffmpeg-installer/ffmpeg')
const sharp = require('sharp')
const design = resolve(__dirname, '../../design')
const [film, variant] = process.argv.slice(2), small = variant === 'small', name = film + (small ? '-small' : '')
const out = resolve(__dirname, 'out')
const theme = 'dark'
const start = new Date('2026-06-12T09:41:00-05:00')

// Sixteen milliseconds is one tick of the page's frame clock, so every frame
// advances springs by the same amount. Played back at 60 fps.
const TICK = 16

function instrument() {
  const seen = new Map()
  let cursor, keys, drag, finger, layers = 0
  const overlay = css => {
    const el = document.createElement('div')
    el.popover = 'manual'
    el.style.cssText = 'position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;color:inherit;' + css
    document.body.append(el)
    el.showPopover()
    return el
  }
  // The recorder stands in for the studio page around the desktop.
  if (location.hash === '#banners') window.parent = { postMessage() {} }
  // The homepage calls the product Mineral.
  const rename = n => {
    const walk = document.createTreeWalker(n, NodeFilter.SHOW_TEXT)
    for (let t = n.nodeType === 3 ? n : walk.nextNode(); t; t = walk.nextNode()) if (t.data.includes('Mineral OS') && !t.parentElement?.closest('script,style')) t.data = t.data.replaceAll('Mineral OS', 'Mineral')
  }
  new MutationObserver(list => { for (const m of list) { if (m.type === 'characterData') rename(m.target); for (const n of m.addedNodes) rename(n) } }).observe(document, { childList: true, subtree: true, characterData: true })
  window.rec = {
    async advance(ms) {
      const handled = [], begin = a => { a.pause(); a.currentTime = 0; seen.set(a, 0) }
      // The browser stops listing an animation during its end delay.
      for (const a of new Set([...document.getAnimations(), ...seen.keys()])) {
        if (a.playState === 'finished' || a.playState === 'idle') { seen.delete(a); continue }
        if (!seen.has(a)) begin(a)
        const t = seen.get(a) + ms
        seen.set(a, t)
        if (t >= a.effect.getComputedTiming().endTime) {
          if (a.onfinish) handled.push(new Promise(done => { a.addEventListener('finish', done); a.addEventListener('cancel', done) }))
          a.finish(); seen.delete(a)
        } else a.currentTime = t
      }
      // A finish handler can start the next animation. Hold it on its first frame.
      if (!handled.length) return
      await Promise.all(handled)
      for (const a of document.getAnimations()) if (!seen.has(a) && a.playState === 'running') begin(a)
    },
    // Keep the pointer above dialogs opened since the last frame.
    draw(x, y, show) {
      const open = [...document.querySelectorAll('dialog:modal,:popover-open')].filter(el => ![cursor, drag, keys, finger].includes(el)).length
      cursor ??= overlay('')
      if (open !== layers) { for (const el of [drag, keys, finger, cursor]) if (el) { el.hidePopover(); el.showPopover() } layers = open }
      cursor.style.visibility = show ? 'visible' : 'hidden'
      if (drag) drag.style.left = x + 'px', drag.style.top = y + 'px'
      const css = getComputedStyle(document.elementFromPoint(x, y) ?? document.body).cursor
      const [, url, hx, hy] = css.match(/url\("(.*?)"\)[^,]*?\s([\d.]+)\s([\d.]+),/) ?? css.match(/url\("(.*?)"\).*?([\d.]+)\s([\d.]+),/) ?? []
      if (url && cursor.dataset.url !== url) { cursor.dataset.url = url; cursor.innerHTML = '<img alt="" style="display:block">'; cursor.firstChild.src = url }
      if (url) { cursor.style.left = x - hx + 'px'; cursor.style.top = y - hy + 'px' }
      return !!url
    },
    // The browser draws a dragged file outside the page, so draw its icon here.
    carry(selector) {
      if (!selector) { drag?.remove(); drag = null; return }
      const art = document.querySelector(selector), r = art.getBoundingClientRect()
      drag = overlay('opacity:.82;width:' + r.width + 'px;height:' + r.height + 'px;transform:translate(-12px,-12px)')
      const copy = art.cloneNode(true)
      const from = [art, ...art.querySelectorAll('*')], to = [copy, ...copy.querySelectorAll('*')]
      from.forEach((el, i) => { if (el.tagName === 'CANVAS') to[i].getContext('2d').drawImage(el, 0, 0) })
      copy.style.cssText += ';width:' + r.width + 'px;height:' + r.height + 'px;margin:0'
      drag.append(copy)
      cursor.hidePopover(); cursor.showPopover()
    },
    touch(x, y, on) {
      finger ??= overlay('width:44px;height:44px;border-radius:50%;background:#ffffff8c;box-shadow:0 0 0 1.5px #23344e66,0 4px 14px #0b143840')
      finger.style.left = x - 22 + 'px'; finger.style.top = y - 22 + 'px'; finger.style.visibility = on ? 'visible' : 'hidden'
    },
    keys(list, css) {
      if (!keys) { keys = overlay('display:flex;gap:8px;align-items:center;font:600 17px var(--font);transition:none;' + css); }
      keys.innerHTML = list.map(([label, down]) => '<kbd style="font:inherit;color:var(--ink);padding:9px 17px 10px;border-radius:11px;background:' + (down ? 'var(--selection)' : 'var(--pane)') +
        ';box-shadow:' + (down ? 'inset 0 0 0 1.5px var(--active),0 1px 1px #0b143838;transform:translateY(2px)' : '0 3px 0 light-dark(#a9b3cc,#0d0d11),0 8px 18px #0b143840') + '">' + label + '</kbd>').join('')
      keys.style.visibility = list.length ? 'visible' : 'hidden'
    },
  }
}

;(async () => {
  // Closer framing for films whose action is in one small area.
  const close = ['launcher', 'corner'].includes(film)
  const width = small ? (close ? 720 : 768) : close ? 960 : 1152, height = small ? width * .75 : width * .625
  const scale = (small ? 1080 : 1920) / width
  const hash = { spaces: 'workspaces', files: 'destinations', corner: 'banners', startup: 'boot', link: 'app-drops', touch: 'keyboard', look: 'settings-appearance', settings: 'settings-trackpad' }[film] ?? ''
  const browser = await chromium.launch({ channel: 'chrome', args: ['--force-color-profile=srgb', '--disable-lcd-text'] })
  const context = await browser.newContext({ offline: true, viewport: { width, height }, deviceScaleFactor: scale, locale: 'en-US', timezoneId: 'America/Chicago' })
  await context.addInitScript(instrument)
  const page = await context.newPage()
  page.on('pageerror', e => { console.error(name, 'page error:', e.message); process.exitCode = 1 })
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(+start + 1000))
  await page.goto('file://' + design + '/design/current/index.html?theme=' + theme + (hash && '#' + hash))
  const ready = () => page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))) })
  // Chrome drops the wallpaper beneath the clipped end of an opaque scrolling
  // sidebar. A trace of transparency keeps it painted.
  const patch = () => page.addStyleTag({ content: '.app-side,.app-info{opacity:.999!important}' })
  await patch(); await ready()

  let x = -99, y = -99, frame = 0, recording = false, shown = true, encoder, last
  const marks = []
  // Don't call Page.captureScreenshot with a scaled clip. It makes the page load
  // pictures again, and some frames are taken before they arrive.
  const shoot = () => page.screenshot({ scale: 'device', animations: 'allow', caret: 'initial' })
  async function tick() {
    await page.clock.runFor(TICK)
    await page.evaluate(async ([ms, x, y, show]) => { await rec.advance(ms); rec.draw(x, y, show) }, [TICK, x, y, shown])
    if (!recording) return
    last = await shoot()
    if (!encoder.stdin.write(last)) await once(encoder.stdin, 'drain')
    frame++
  }
  const hold = async n => { for (let i = 0; i < n; i++) await tick() }
  function record() {
    encoder = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', '60', '-c:v', 'png', '-i', '-', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', small ? '20' : '19', '-tune', 'animation',
      '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int', '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709', '-pix_fmt', 'yuv420p', '-g', '120', '-movflags', '+faststart', `${out}/${name}.mp4`], { stdio: ['pipe', 'inherit', 'inherit'] })
    recording = true
  }
  const mark = async (label, poster) => { const still = sharp(last ?? await shoot()), hole = (await still.stats()).channels[3]; assert.equal((await still.metadata()).width, small ? 1080 : 1920); if (hole && hole.min < 250) { console.error(name, frame, label, 'has a hole'); process.exitCode = 1 }; marks.push([frame, label]); writeFileSync(`${out}/${name}@${String(frame).padStart(4, '0')}-${label}.png`, last ?? await shoot()); if (poster) await still.removeAlpha().webp({ quality: 86 }).toFile(`${out}/${name}.webp`) }
  const move = async (nx, ny) => { x = nx; y = ny; await page.mouse.move(x, y) }
  // Arc toward the target, slowing before it comes to rest.
  async function glide([tx, ty], n, bend = .06) {
    const sx = x, sy = y, dx = tx - x, dy = ty - y
    for (let i = 1; i <= n; i++) {
      const p = i / n, t = p + .22 * p * (1 - p), s = t * t * (3 - 2 * t), o = bend * 4 * s * (1 - s)
      await move(sx + dx * s - dy * o, sy + dy * s + dx * o)
      await tick()
    }
  }
  const box = async s => { const b = await page.locator(s).first().boundingBox(); assert.ok(b, 'missing ' + s); return b }
  const at = async (s, px = .5, py = .5) => { const b = await box(s); return [b.x + b.width * px, b.y + b.height * py] }
  const press = async () => { await hold(6); await page.mouse.down(); await hold(5); await page.mouse.up() }
  // Press the real shortcut while its keycaps show on screen.
  const place = small ? 'left:18px;bottom:18px' : 'left:30px;bottom:26px'
  const caps = list => page.evaluate(([l, css]) => rec.keys(l, css), [list, place])
  async function shortcut(mod, name, key, wait) {
    await caps([[mod, 1], [name, 0]]); await page.keyboard.down('Meta'); await hold(9)
    await caps([[mod, 1], [name, 1]]); await page.keyboard.press(key); await hold(8)
    await caps([[mod, 0], [name, 0]]); await page.keyboard.up('Meta'); await hold(wait)
  }
  const visible = async s => assert.equal(await page.locator(s).first().isVisible(), true, `${name} f${frame}: ${s}`)
  const here = (px, py) => [width * px, height * py]

  if (film === 'snap') {
    await move(...here(.497, .174)); await hold(4); record(); await hold(30)
    for (const [id, side] of [[0, 'Left'], [1, 'Right']]) {
      const win = `.win[data-id="${id}"]`
      await glide(await at(win + ' .bar', id ? .53 : .38, .48), id ? 52 : 38, id ? -.065 : .09)
      await hold(7); await page.mouse.down(); await hold(5)
      await glide([id ? width - 15.9 : 15, height * (id ? .379 : .28)], id ? 44 : 48, id ? .09 : -.10)
      await hold(26)
      assert.equal(await page.locator('.snap-preview').innerText(), side + ' half')
      await mark(side + '-preview')
      await page.mouse.up(); await hold(36); await visible(win + '.snapped')
      await mark(side + '-placed', !id)
    }
    await glide(here(.87, .635), 32, -.13); await hold(50)
  } else if (film === 'switch') {
    shown = false
    const keys = (alt, tab) => page.evaluate(([a, t, css]) => rec.keys(a === null ? [] : [['Alt', a], ['Tab', t]], css), [alt, tab, place])
    const tab = async wait => { await keys(1, 1); await page.keyboard.press('Tab'); await hold(7); await keys(1, 0); await hold(wait) }
    await keys(0, 0); await hold(4); record(); await hold(34)
    await keys(1, 0); await page.keyboard.down('Alt'); await hold(14)
    await tab(34); await visible('.window-picker[open]'); await mark('open')
    await tab(30); await tab(30); await tab(38); await mark('chosen', true)
    await keys(0, 0); await page.keyboard.up('Alt'); await hold(12); await mark('rising'); await hold(56); await mark('front')
    await keys(1, 0); await page.keyboard.down('Alt'); await hold(8); await tab(16); await tab(16); await tab(26)
    await keys(0, 0); await page.keyboard.up('Alt'); await hold(66); await mark('second')
    await keys(1, 0); await page.keyboard.down('Alt'); await hold(6); await tab(20)
    await keys(0, 0); await page.keyboard.up('Alt'); await hold(66); await mark('back')
  } else if (film === 'spaces') {
    await page.keyboard.press('Escape'); await hold(50); await page.mouse.click(...here(.34, .8)); await move(...here(.34, .8)); await hold(30)
    record(); await hold(30)
    await glide(await at('.group'), 34, -.1); await press(); await hold(14); await mark('entering'); await hold(38); await mark('overview')
    await glide(await at('.win[data-id="1"] .select', .5, .5), 42, .08); await hold(7); await page.mouse.down(); await hold(5)
    await glide(await at('.space-card:nth-child(3)', .5, .4), 56, -.09); await hold(16); await mark('carrying')
    await page.mouse.up(); await hold(48); await mark('dropped', true)
    await glide(await at('.space-card:nth-child(3) .space', .3, .5), 16, .05); await press(); await hold(14); await mark('switching'); await hold(40)
    await glide(here(.8, .56), 36, .1); await hold(50); await mark('arrived')
  } else if (film === 'launcher') {
    await move(...here(.36, .7)); await hold(4); record(); await hold(26)
    await glide(await at('.launch-apps'), 32, -.1); await press(); await hold(9); await mark('opening'); await hold(50); await mark('open', true)
    for (const [i, key] of [...'files'].entries()) { await page.keyboard.type(key); await hold([9, 7, 10, 8, 26][i]) }
    await mark('results')
    await glide(await at('.launcher button:has-text("Files"):visible', .5, .4), 40, .09); await press(); await hold(10); await mark('leaving'); await hold(80); await mark('files')
  } else if (film === 'dock') {
    await move(...here(.5, .56)); await hold(4); record(); await hold(28)
    await glide(await at('.shelf [data-app="0"]'), 36, .07); await hold(20); await mark('rising'); await hold(26); await mark('previews')
    await glide(await at('.window-previews [data-window]:nth-child(2) canvas'), 26, .08); await hold(34); await mark('peek', true)
    await glide(await at('.window-previews [data-window]:nth-child(3) canvas'), 22, .03); await hold(34); await mark('peek2')
    await press(); await hold(56)
    const id = await page.locator('.win.front').getAttribute('data-id')
    await mark('front')
    await glide(await at(`.win[data-id="${id}"] .min`), 44, -.08); await press(); await hold(12); await mark('tucking'); await hold(38)
    await glide(await at('.shelf [data-app="0"]', .5, .5), 1, 0).catch(() => {}); await hold(40)
  } else if (film === 'files') {
    for (const app of [0, 1]) { await page.locator(`.shelf [data-app="${app}"]`).click(); await hold(40) }
    const win = '.win[data-id="2"]'
    await page.mouse.click(...await at(win + ' .bar', .3, .3)); await hold(30)
    await page.keyboard.press('Meta+ArrowLeft'); await hold(60)
    await move(...here(.62, .82)); await hold(10); record(); await hold(26)
    const art = win + ` [data-item=${small ? 'ticket' : 'photo0'}] .file-art`
    await glide(await at(art, .4, .4), 42, .08); await hold(7); await page.mouse.down(); await hold(4)
    await move(x + 6, y + 4); await page.evaluate(s => rec.carry(s), art)
    await glide(await at('.shelf [data-app="2"]'), 58, -.07); await hold(8); await mark('waiting'); await hold(22); await mark('entering'); await hold(24); await visible('.file-overview'); await mark('overview')
    await glide(await at('.file-destination[data-destination=downloads]'), 44, .1); await hold(24); await mark('over', true)
    await page.mouse.up(); await page.evaluate(() => rec.carry(null)); await hold(14); await mark('landing'); await hold(66); await mark('moved')
  } else if (film === 'link') {
    await move(...here(.44, .86)); await hold(10); record(); await hold(24)
    const drop = async (item, target, label, poster) => {
      const art = `.win[data-id="2"] [data-item=${item}] .file-art`
      await glide(await at(art, .4, .4), 40, .08); await hold(7); await page.mouse.down(); await hold(4)
      await move(x + 6, y + 4); await page.evaluate(s => rec.carry(s), art)
      await glide(await at(target, .5, .55), 52, -.09); await hold(20); await mark(label + '-over', poster)
      await page.mouse.up(); await page.evaluate(() => rec.carry(null)); await hold(50); await mark(label)
    }
    await drop('ticket', '.win[data-id="1"]', 'note', true)
    await hold(10); await drop(small ? 'photo1' : 'photo2', small ? '.shelf [data-app="0"]' : '.win[data-id="0"]', 'photo')
    await hold(40)
  } else if (film === 'keys') {
    shown = false; await caps([['Super', 0], ['D', 0]]); await hold(4); record(); await hold(30)
    await shortcut('Super', 'D', 'd', 0); await mark('hiding'); await hold(42); await mark('desktop')
    await shortcut('Super', 'D', 'd', 6); await mark('returning'); await hold(46)
    await shortcut('Super', '←', 'ArrowLeft', 50); await mark('left', true)
    await shortcut('Super', '→', 'ArrowRight', 50); await mark('right')
    await shortcut('Super', '↑', 'ArrowUp', 54); await mark('full')
    await shortcut('Super', '↓', 'ArrowDown', 60); await mark('restored')
  } else if (film === 'touch') {
    shown = false
    const key = name => `.screen-keys button[aria-label="${name}"]`
    const tap = async (p, wait) => {
      await move(...p); await page.evaluate(([x, y]) => rec.touch(x, y, true), p); await page.mouse.down(); await hold(5)
      await page.mouse.up(); await hold(2); await page.evaluate(([x, y]) => rec.touch(x, y, false), p); await hold(wait)
    }
    const text = '.win.front textarea', word = await page.locator(text).evaluate(el => {
      const css = getComputedStyle(el), ghost = document.createElement('div'), mark = document.createElement('span'), i = el.value.indexOf('Maya')
      for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'tabSize', 'padding', 'lineHeight']) ghost.style[p] = css[p]
      ghost.style.cssText += ';position:absolute;left:0;top:0;white-space:pre;visibility:hidden'
      mark.textContent = 'Maya'; ghost.append(el.value.slice(0, i), mark); el.parentElement.append(ghost)
      const a = ghost.getBoundingClientRect(), b = mark.getBoundingClientRect(); ghost.remove()
      return [b.left - a.left + b.width / 2, b.top - a.top + b.height / 2 - el.scrollTop]
    })
    await page.locator(key('Hide keyboard')).click(); await hold(50)
    record(); await hold(30); await mark('closed')
    const spot = async () => { const b = await box(text); return [b.x + word[0], b.y + word[1]] }
    await tap(await spot(), 6); await mark('rising'); await hold(44); await mark('open')
    const p = await spot(), finger = on => page.evaluate(([x, y, on]) => rec.touch(x, y, on), [...p, on])
    await move(...p)
    for (const clickCount of [1, 2]) { await finger(true); await page.mouse.down({ clickCount }); await hold(4); await page.mouse.up({ clickCount }); await finger(false); await hold(clickCount === 1 ? 5 : 26) }
    assert.equal(await page.locator(text).evaluate(el => el.value.slice(el.selectionStart, el.selectionEnd)), 'Maya')
    for (const [i, k] of ['Shift', 'K', 'e', 'n', 'j', 'i'].entries()) { if (i === 2) await mark('typing', true); await tap(await at(key(k)), [12, 11, 9, 13, 10, 40][i]) }
    await mark('typed'); await tap(await at(key('Hide keyboard')), 60); await mark('hidden')
  } else if (film === 'look') {
    await move(...here(.93, .6)); await hold(30); record(); await hold(26)
    for (const [i, [pref, choice, wait]] of [['style', 'light', 50], ['wallpaper', 'inland-sea', 90], ['style', 'dark', 50], ['wallpaper', 'night-train', 100]].entries()) {
      await glide(await at(`[data-pref=${pref}] [data-choice=${choice}]`, .5, .45), i ? 34 : 44, i % 2 ? .08 : -.08); await press(); await ready(); await hold(wait); await mark(choice, i === 3)
    }
  } else if (film === 'settings') {
    const section = id => `.settings-app [data-category=${id}]`, step = dir => page.locator('.swipe-guide small', { hasText: `Swipe ${dir} ` }).count()
    const until = async dir => { for (let i = 0; !await step(dir); i++) { assert.ok(i < 500, 'no swipe ' + dir); await tick() } }
    // Start in the pause before the swipe demo repeats.
    await move(...here(.94, .7)); await until('down'); await hold(68)
    record(); await until('up'); await hold(52); await mark('overview', true)
    await until('left'); await hold(24); await mark('swiping'); await until('right'); await until('down'); await hold(44); await mark('returned')
    await glide(await at(section('display'), .4), 44, -.08); await press(); await hold(26); await mark('display')
    const one = await box('.monitor-screen:nth-child(1)'), two = await box('.monitor-screen:nth-child(2)')
    await glide([two.x + two.width * .5, two.y + two.height * .7], 34, .08); await hold(7); await page.mouse.down(); await hold(5)
    await glide([x - (two.x - one.x) - two.width * .08, y + 3], 56, -.07); await hold(12); await mark('carrying')
    await page.mouse.up(); await hold(34); await mark('arranged')
    await glide(await at(section('pointer'), .4), 38, .07); await press(); await hold(22); await mark('pointer')
    const slider = '[data-pref=size] input', b = await box(slider)
    const thumb = v => [b.x + 8 + (b.width - 16) * v, b.y + b.height / 2]
    await glide(thumb(await page.locator(slider).evaluate(el => (el.value - el.min) / (el.max - el.min))), 36, -.07); await hold(6); await page.mouse.down(); await hold(4)
    await glide(thumb(1), 60, 0); await hold(14); await mark('large')
    await glide(thumb(.45), 40, 0); await hold(5); await page.mouse.up(); await hold(50); await mark('sized')
  } else if (film === 'corner') {
    const notify = async source => { await page.evaluate(source => { window.parent = window; window.postMessage({ type: 'mineral:notification', source }, '*') }, source); await new Promise(r => setTimeout(r, 60)) }
    await move(...here(.4, .72)); await hold(400)
    record(); await hold(24)
    await notify('boarding'); await hold(9); await mark('banner-in'); await hold(56); await mark('banner')
    await glide(await at('.indicators'), 44, -.06); await press(); await hold(8); await mark('opening'); await hold(34); await mark('controls')
    await glide(await at('.fly button:has-text("Focus")', .3, .5), 30, .06); await press(); await hold(28); await mark('focus', true)
    const slider = '.fly [data-level=volume]'
    const b = await box(slider), v = Number(await page.locator(slider).inputValue()) / 100
    await glide([b.x + 8 + (b.width - 16) * v, b.y + b.height / 2], 28, .05); await hold(5); await page.mouse.down(); await hold(3)
    await glide([b.x + 8 + (b.width - 16) * .8, b.y + b.height / 2], 34, 0); await hold(4); await page.mouse.up(); await hold(20); await mark('volume')
    await notify('followup'); await hold(44); await mark('quiet')
    await glide(await at('.inbox'), 36, .08); await press(); await hold(9); await mark('history-in'); await hold(66); await mark('history')
  } else if (film === 'startup') {
    // Log in by loading the signed-in desktop at the wallpaper's current phase.
    await page.evaluate(() => {
      const show = window.showLogin
      window.showLogin = (dialog, options) => show(dialog, { ...options, login(user, scene, play, elapsed) { rec.next = { profile: user.id, wallpaper: scene.pack?.id ?? scene.id, ...scene.mode && { timeOfDay: scene.mode }, animate: play ? '1' : '0', elapsed: Math.round(elapsed) } } })
    })
    shown = false
    record(); await hold(100); await mark('dawn')
    for (let i = 0; i < 400 && !await page.locator('.login').count(); i++) await tick()
    await ready(); await page.evaluate(() => { document.querySelector('#login-hint').style.visibility = 'hidden' })
    await hold(44); await mark('sunrise'); await hold(28); await mark('sunrise2', true); await hold(74); await mark('login')
    for (let i = 0; i < 9; i++) { await page.keyboard.type('m'); await hold([7, 6, 9, 6, 7, 8, 6, 7, 20][i]) }
    await mark('typed')
    // The sample login accepts only an empty field. Leave the dots on screen.
    await page.evaluate(() => Object.defineProperty(document.querySelector('.login-field input'), 'value', { get: () => '', set() {} }))
    await page.keyboard.press('Enter')
    let next
    for (let i = 0; i < 90 && !next; i++) { await tick(); if (i === 24) await mark('leaving'); next = await page.evaluate(() => rec.next) }
    assert.ok(next, 'login never finished')
    await mark('left')
    const { elapsed, ...query } = next
    await page.goto('file://' + design + '/design/current/index.html?' + new URLSearchParams({ theme, ...query }) + '#signed-in:' + elapsed)
    await patch(); await ready()
    // Login ignores the display brightness that Quick Settings simulates.
    await page.evaluate(() => { document.querySelector('.shade').style.visibility = 'hidden' })
    await hold(1); await mark('first'); await hold(29); await mark('arriving'); await hold(80); await mark('desktop')
    shown = true; await move(...here(.52, 1)); await glide(await at('.shelf [data-app="2"]'), 34, .1); await press(); await hold(70); await mark('open')
  } else throw new Error('Unknown film ' + film)

  encoder.stdin.end(); await once(encoder, 'close')
  console.log(name, `${width}x${height}@${scale}`, frame, 'frames', (frame / 60).toFixed(2) + 's', marks.map(m => m.join(':')).join(' '))
  await browser.close()
})().catch(e => { console.error(name, e.message.split('\n').slice(0, 4).join(' | ')); process.exit(1) })
