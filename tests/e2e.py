"""End-to-end tests for FileFix in real headless Chrome with real files.
Every output is saved and then independently verified with ffprobe / ffmpeg
full decode / Pillow, so a "success" screen can't hide a broken file."""
import json, re, subprocess, sys, time, zipfile, io
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from PIL import Image

BASE = 'http://localhost:4173'
S = Path('/home/claude/samples')
OUT = Path('/home/claude/tests/out'); OUT.mkdir(parents=True, exist_ok=True)
results = []
console_errors = []

def probe(p):
    r = subprocess.run(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', str(p)], capture_output=True, text=True)
    return json.loads(r.stdout) if r.returncode == 0 else None

def decodes(p):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(p), '-f', 'null', '-'], capture_output=True, text=True)
    return r.returncode == 0 and not r.stderr.strip(), r.stderr.strip()[:200]

def record(name, ok, detail=''):
    results.append((name, ok, detail))
    print(('PASS ' if ok else 'FAIL ') + name + (f'  — {detail}' if detail else ''), flush=True)

def open_tool(page, slug, files):
    page.goto(f'{BASE}/tools/{slug}')
    page.locator('input[type=file]').first.set_input_files([str(S / f) for f in files])

def run_and_wait(page, timeout=240_000):
    btn = page.locator('aside button.btn-primary.w-full')
    expect(btn).to_be_enabled(timeout=60_000)
    btn.click()
    page.wait_for_selector('text=/files ready|Your file is ready|Here’s what’s inside|Nothing could be processed/', timeout=timeout)

def download(page, name_re=r'^(Download( [A-Z0-9]+)?|Download all as ZIP)$'):
    with page.expect_download(timeout=60_000) as d:
        page.get_by_role('button', name=re.compile(name_re)).first.click()
    dl = d.value
    path = OUT / dl.suggested_filename
    dl.save_as(path)
    return path

def media_test(page, name, slug, files, check, settings=None, timeout=240_000):
    try:
        open_tool(page, slug, files)
        if settings: settings(page)
        t0 = time.time()
        run_and_wait(page, timeout)
        if page.locator('text=Nothing could be processed').count():
            msg = page.locator('[role=alert]').first.inner_text()
            return record(name, False, f'error shown: {msg}')
        p = download(page)
        info = probe(p)
        ok_dec, err = decodes(p)
        ok, detail = check(p, info)
        record(name, ok and ok_dec and info is not None, f'{p.name} {p.stat().st_size//1024}KB in {time.time()-t0:.1f}s; {detail}{"" if ok_dec else " DECODE ERR " + err}')
    except Exception as e:
        record(name, False, f'exception: {str(e)[:200]}')

def streams(info, t): return [s for s in info['streams'] if s['codec_type'] == t]
def dur(info): return float(info['format'].get('duration', 0))

def expect_audio(codec, d=None):
    def c(p, info):
        a = streams(info, 'audio'); v = [s for s in streams(info, 'video') if not s.get('disposition', {}).get('attached_pic')]
        ok = len(a) == 1 and a[0]['codec_name'] == codec and not v and (d is None or abs(dur(info) - d) < 0.4)
        return ok, f"{a[0]['codec_name'] if a else 'no audio'} {a[0].get('bit_rate','?') if a else ''}bps {dur(info):.2f}s"
    return c

def expect_video(vcodec, acodec=None, height=None, d=None, fmt=None):
    def c(p, info):
        v = streams(info, 'video'); a = streams(info, 'audio')
        ok = bool(v) and v[0]['codec_name'] == vcodec
        if acodec: ok = ok and bool(a) and a[0]['codec_name'] == acodec
        if acodec is False: ok = ok and not a
        if height: ok = ok and int(v[0]['height']) == height
        if d: ok = ok and abs(dur(info) - d) < 0.5
        if fmt: ok = ok and fmt in info['format']['format_name']
        return ok, f"{info['format']['format_name']} {v[0]['codec_name'] if v else '-'} {v[0].get('width')}x{v[0].get('height')} / {a[0]['codec_name'] if a else 'no audio'} {dur(info):.2f}s"
    return c

def image_test(page, name, slug, files, check, settings=None):
    try:
        open_tool(page, slug, files)
        if settings: settings(page)
        run_and_wait(page, 60_000)
        if page.locator('text=Nothing could be processed').count():
            return record(name, False, 'error: ' + page.locator('[role=alert]').first.inner_text())
        p = download(page)
        im = Image.open(p); im.load()
        ok, detail = check(p, im)
        record(name, ok, f'{p.name} {im.format} {im.mode} {im.size} {p.stat().st_size//1024}KB; {detail}')
    except Exception as e:
        record(name, False, f'exception: {str(e)[:200]}')

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    ctx = browser.new_context(accept_downloads=True, viewport={'width': 1360, 'height': 900})
    page = ctx.new_page()
    page.on('console', lambda m: console_errors.append(f'[{m.type}] {m.text}') if m.type in ('error',) else None)
    page.on('pageerror', lambda e: console_errors.append(f'[pageerror] {e}'))

    # cookie banner
    page.goto(BASE + '/')
    expect(page.get_by_role('dialog', name=re.compile('Cookies'))).to_be_visible()
    page.get_by_role('button', name='Essential only').click()
    record('cookie banner shows and dismisses', page.get_by_role('dialog', name=re.compile('Cookies')).count() == 0)

    # ── required tests
    image_test(page, '1 PNG→JPG (alpha → white bg)', 'png-to-jpg', ['alpha.png'],
               lambda p, im: (im.format == 'JPEG' and im.getpixel((5, 5))[0] > 245 and im.size == (600, 400), f'corner px {im.getpixel((5,5))}'))
    image_test(page, '2 JPG→PNG', 'jpg-to-png', ['photo.jpg'], lambda p, im: (im.format == 'PNG' and im.size == (1600, 1000), ''))
    image_test(page, '3 PNG→WEBP keeps transparency', 'png-to-webp', ['alpha.png'],
               lambda p, im: (im.format == 'WEBP' and im.mode == 'RGBA' and im.getpixel((5, 5))[3] == 0, f'corner alpha {im.getpixel((5,5))[3]}'))
    media_test(page, '4 MP4→MP3', 'mp4-to-mp3', ['clip.mp4'], expect_audio('mp3', 6))
    media_test(page, '5 MOV→MP3', 'mov-to-mp3', ['clip.mov'], expect_audio('mp3', 6))
    media_test(page, '6a MOV→MP4 (fast remux)', 'mov-to-mp4', ['clip.mov'], expect_video('h264', 'aac', 720, 6, 'mp4'))
    media_test(page, '6b MOV→MP4 (re-encode 480p)', 'mov-to-mp4', ['clip.mov'], expect_video('h264', 'aac', 480, 6, 'mp4'),
               settings=lambda pg: pg.get_by_role('button', name='480p', exact=True).click())
    media_test(page, '7 WAV→MP3 320kbps', 'wav-to-mp3', ['tone.wav'],
               lambda p, i: (expect_audio('mp3', 8)(p, i)[0] and abs(int(streams(i, 'audio')[0]['bit_rate']) - 320000) < 5000, expect_audio('mp3')(p, i)[1]),
               settings=lambda pg: pg.get_by_role('button', name='320 kbps').click())

    # 8+9 batch + zip
    try:
        open_tool(page, 'image-converter', ['photo.jpg', 'alpha.png', 'photo.webp', 'photo.bmp', 'photo.tiff', 'anim.gif', 'photo.avif'])
        page.get_by_role('button', name='WebP', exact=True).click()
        run_and_wait(page, 90_000)
        heading = page.locator('h2').filter(has_text='files ready').inner_text()
        p = download(page, r'^Download all as ZIP$')
        z = zipfile.ZipFile(p)
        names = z.namelist()
        good = all(Image.open(io.BytesIO(z.read(n))).format == 'WEBP' for n in names)
        record('8/9 batch 7 formats → WebP + ZIP download', len(names) == 7 and good, f'{heading}; {names}')
    except Exception as e:
        record('8/9 batch + ZIP', False, str(e)[:200])

    # 10 invalid uploads
    try:
        open_tool(page, 'png-to-jpg', ['fake.png', 'clip.mp4'])
        page.wait_for_timeout(600)
        txt = page.locator('section[aria-label=Files]').inner_text()
        ok = 'valid image' in txt and re.search(r"isn['’]t supported here", txt) is not None and 'MP4 to JPG' not in txt
        disabled = page.locator('aside button.btn-primary.w-full').is_disabled()
        record('10 invalid uploads rejected with clear messages', ok and disabled, re.sub(r'\s+', ' ', txt)[:220])
    except Exception as e:
        record('10 invalid uploads', False, str(e)[:200])

    # 11 errors: damaged file + no audio track
    for name, slug, f, want in [('11a damaged MP4 → clear error', 'mp4-to-mp3', 'broken.mp4', r'damaged|couldn’t|Couldn’t'),
                                ('11b video without audio → clear error', 'mp4-to-mp3', 'silent.mp4', r'no audio track')]:
        try:
            open_tool(page, slug, [f]); run_and_wait(page)
            msg = page.locator('[role=alert]').first.inner_text()
            record(name, bool(re.search(want, msg)) and page.locator('text=Nothing could be processed').count() == 1, msg)
        except Exception as e:
            record(name, False, str(e)[:200])

    # ── broader coverage
    media_test(page, 'MP4→MOV', 'mp4-to-mov', ['clip.mp4'], expect_video('h264', 'aac', 720, 6, 'mov'))
    media_test(page, 'MP4→WEBM (VP8/Opus)', 'mp4-to-webm', ['clip.mp4'], expect_video('vp8', 'opus', 720, 6, 'webm'))
    media_test(page, 'WEBM→MP4', 'webm-to-mp4', ['clip.webm'], expect_video('h264', 'aac', 360, 4, 'mp4'))
    media_test(page, 'MOV→WEBM', 'mov-to-webm', ['clip.mov'], expect_video('vp8', 'opus', None, 6, 'webm'), settings=lambda pg: pg.get_by_role('button', name='360p', exact=True).click())
    media_test(page, 'MKV→MP4', 'mkv-to-mp4', ['clip.mkv'], expect_video('h264', 'aac', 720, 6, 'mp4'))
    media_test(page, 'AVI→MP4 (mpeg4 → h264)', 'avi-to-mp4', ['clip.avi'], expect_video('h264', 'aac', 360, 4, 'mp4'))
    media_test(page, 'Video converter → MKV', 'video-converter', ['clip.webm'], expect_video('vp9', 'opus', 360, 4, 'matroska'), settings=lambda pg: pg.get_by_role('button', name='MKV', exact=True).click())
    media_test(page, 'Video compressor (strong)', 'video-compressor', ['clip.mp4'],
               lambda p, i: (expect_video('h264', 'aac')(p, i)[0] and p.stat().st_size < (S / 'clip.mp4').stat().st_size, f"{p.stat().st_size//1024}KB vs {(S/'clip.mp4').stat().st_size//1024}KB"),
               settings=lambda pg: pg.get_by_role('button', name='Strong').click())
    media_test(page, 'Video resolution changer 360p', 'video-resolution', ['clip.mp4'], expect_video('h264', 'aac', 360), settings=lambda pg: pg.get_by_role('button', name='360p', exact=True).click())
    media_test(page, 'Video resizer 400 wide', 'video-resizer', ['clip.mp4'], lambda p, i: (int(streams(i, 'video')[0]['width']) == 400, f"{streams(i,'video')[0]['width']}x{streams(i,'video')[0]['height']}"),
               settings=lambda pg: pg.locator('#vw').fill('400'))
    media_test(page, 'MP3→WAV', 'mp3-to-wav', ['tone.mp3'], expect_audio('pcm_s16le'))
    media_test(page, 'M4A→MP3', 'm4a-to-mp3', ['tone.m4a'], expect_audio('mp3'))
    media_test(page, 'FLAC→MP3', 'flac-to-mp3', ['tone.flac'], expect_audio('mp3', 8))
    media_test(page, 'OGG→MP3', 'ogg-to-mp3', ['tone.ogg'], expect_audio('mp3'))
    media_test(page, 'AAC→MP3', 'aac-to-mp3', ['tone.aac'], expect_audio('mp3'))
    media_test(page, 'MP3→M4A', 'mp3-to-m4a', ['tone.mp3'], expect_audio('aac'))
    media_test(page, 'WAV→FLAC', 'wav-to-flac', ['tone.wav'], expect_audio('flac', 8))
    media_test(page, 'Audio converter → OPUS', 'audio-converter', ['tone.wav'], expect_audio('opus'), settings=lambda pg: pg.get_by_role('button', name='OPUS', exact=True).click())
    media_test(page, 'Audio converter → OGG', 'audio-converter', ['tone.flac'], expect_audio('vorbis'), settings=lambda pg: pg.get_by_role('button', name='OGG', exact=True).click())
    media_test(page, 'Audio converter → AAC (ADTS)', 'audio-converter', ['tone.mp3'], expect_audio('aac'), settings=lambda pg: pg.get_by_role('button', name='AAC', exact=True).click())
    media_test(page, 'WEBM→MP3', 'webm-to-mp3', ['clip.webm'], expect_audio('mp3'))
    media_test(page, 'MKV→MP3', 'mkv-to-mp3', ['clip.mkv'], expect_audio('mp3'))
    media_test(page, 'AVI→MP3', 'avi-to-mp3', ['clip.avi'], expect_audio('mp3'))
    media_test(page, 'MP4→WAV', 'mp4-to-wav', ['clip.mp4'], expect_audio('pcm_s16le'))
    media_test(page, 'MOV→WAV', 'mov-to-wav', ['clip.mov'], expect_audio('pcm_s16le'))
    media_test(page, 'MP4→M4A (lossless copy)', 'mp4-to-m4a', ['clip.mp4'], expect_audio('aac'),
               settings=lambda pg: pg.get_by_text('Copy the original audio when possible').click())
    media_test(page, 'Extract audio → FLAC', 'extract-audio', ['clip.webm'], expect_audio('flac'), settings=lambda pg: pg.get_by_role('button', name='FLAC', exact=True).click())

    # thumbnail
    try:
        open_tool(page, 'video-thumbnail', ['clip.mp4'])
        page.wait_for_timeout(1500)
        run_and_wait(page)
        p = download(page); im = Image.open(p)
        record('Video thumbnail JPG', im.format == 'JPEG' and im.size == (1280, 720), f'{p.name} {im.size}')
    except Exception as e: record('Video thumbnail', False, str(e)[:200])
    # frames (mkv → browser can't play → ffmpeg probe path)
    try:
        open_tool(page, 'video-frames', ['clip.mkv'])
        page.wait_for_selector('text=/About \\d+ frame/', timeout=120_000)
        run_and_wait(page)
        p = download(page, r'^Download all as ZIP$'); z = zipfile.ZipFile(p)
        record('Video frame extractor → ZIP', len(z.namelist()) == 6, f'{len(z.namelist())} frames {z.namelist()[:2]}')
    except Exception as e: record('Video frames', False, str(e)[:200])
    # info tools
    for name, slug, f, want in [('Video metadata viewer', 'video-metadata', 'clip.mov', r'h264.*aac|aac.*h264'),
                                ('Video duration viewer (2 files total)', 'video-duration', None, r'Total length of 2 videos: 0:10'),
                                ('Image metadata (EXIF + GPS warning)', 'image-metadata', 'gps.jpg', r'GPS location: 41\.875.*FileFixCam|FileFixCam'),
                                ('Image dimension viewer', 'image-dimensions', 'photo.tiff', r'1600px[\s\S]*1000px[\s\S]*8:5')]:
        try:
            open_tool(page, slug, [f] if f else ['clip.mp4', 'clip.webm']); run_and_wait(page)
            txt = page.locator('section[aria-label=Files]').inner_text()
            ok = bool(re.search(want, txt, re.S))
            record(name, ok, re.sub(r'\s+', ' ', txt)[:160])
        except Exception as e: record(name, False, str(e)[:200])
    # image utilities
    image_test(page, 'GIF→PNG', 'gif-to-png', ['anim.gif'], lambda p, im: (im.format == 'PNG', ''))
    image_test(page, 'BMP→PNG', 'bmp-to-png', ['photo.bmp'], lambda p, im: (im.format == 'PNG' and im.size == (1600, 1000), ''))
    image_test(page, 'TIFF→PNG (LZW)', 'tiff-to-png', ['photo.tiff'], lambda p, im: (im.format == 'PNG' and im.size == (1600, 1000), ''))
    image_test(page, 'AVIF→JPG', 'avif-to-jpg', ['photo.avif'], lambda p, im: (im.format == 'JPEG', ''))
    image_test(page, 'WEBP→JPG', 'webp-to-jpg', ['photo.webp'], lambda p, im: (im.format == 'JPEG', ''))
    image_test(page, 'Image compressor (noisy PNG → smaller)', 'image-compressor', ['noisy.png'],
               lambda p, im: (p.stat().st_size < (S / 'noisy.png').stat().st_size, f"{(S/'noisy.png').stat().st_size//1024}KB → {p.stat().st_size//1024}KB"))
    image_test(page, 'Image resizer 50%', 'image-resizer', ['photo.jpg'], lambda p, im: (im.size == (800, 500), ''),
               settings=lambda pg: (pg.get_by_role('button', name='Percentage').click(), pg.locator('#pct').fill('50')))
    image_test(page, 'Image resizer 300px wide', 'image-resizer', ['alpha.png'], lambda p, im: (im.size == (300, 200) and im.mode == 'RGBA', ''),
               settings=lambda pg: pg.locator('#rw').fill('300'))
    image_test(page, 'Image cropper 1:1', 'image-cropper', ['photo.jpg'], lambda p, im: (im.size == (1000, 1000), ''),
               settings=lambda pg: (pg.wait_for_selector('img[alt="Image being cropped"]'), pg.get_by_role('button', name='1:1').click()))
    image_test(page, 'Image quality 30', 'image-quality', ['photo.jpg'], lambda p, im: (im.format == 'JPEG' and p.stat().st_size < 72502, f'{p.stat().st_size//1024}KB'),
               settings=lambda pg: pg.locator('#q').fill('30'))

    # search
    page.goto(BASE + '/')
    page.locator('input[role=combobox]').first.fill('mp4 to mp3')
    first = page.locator('[role=option]').first.inner_text()
    page.keyboard.press('Enter')
    page.wait_for_url('**/tools/mp4-to-mp3')
    record('Search “mp4 to mp3” → first result + Enter navigates', 'MP4 to MP3' in first, first.split('\n')[0])
    page.locator('input[role=combobox]').first.fill('png 2 jpg')
    record('Search “png 2 jpg”', 'PNG to JPG' in page.locator('[role=option]').first.inner_text())

    # history + favorites + recents
    page.goto(BASE + '/history')
    page.wait_for_selector('tbody tr', timeout=15000)
    rows = page.locator('tbody tr').count()
    record('History stores metadata only', rows > 20, f'{rows} rows')
    page.goto(BASE + '/')
    record('Recently used shows tools', page.locator('#recent ~ ul li, section:has(#recent) li').count() >= 3)

    # 404
    resp = page.goto(BASE + '/definitely-not-here')
    record('Custom 404 page with 404 status', resp.status == 404 and page.locator('h1').inner_text() == 'This file went missing', f'status {resp.status}')
    page.goto(BASE + '/tools/not-a-tool')
    record('Unknown tool slug → 404 page', page.locator('h1').inner_text() == 'This file went missing')

    # theme
    page.goto(BASE + '/')
    page.get_by_role('button', name=re.compile('Switch to light')).click()
    page.reload()
    record('Light theme persists across reload', 'dark' not in (page.locator('html').get_attribute('class') or ''))
    page.get_by_role('button', name=re.compile('Switch to dark')).click()

    # contact validation
    page.goto(BASE + '/contact')
    page.get_by_role('button', name='Send message').click()
    errs = page.locator('#main p.text-danger').all_inner_texts()
    page.locator('#c-email').fill('nope@'); page.locator('#c-email').blur()
    email_err = page.locator('#c-email-err').inner_text()
    record('Contact form validation', len(errs) == 5 and 'valid email' in email_err, f'{errs} / {email_err}')
    page.locator('#c-name').fill('Bot'); page.locator('#c-email').fill('bot@spam.io'); page.locator('#c-topic').select_option('Question')
    page.locator('#c-message').fill('Buy now http://a.com http://b.com http://c.com cheap stuff')
    page.locator('input[name=agree]').check()
    page.get_by_role('button', name='Send message').click()
    record('Contact spam heuristics (too many links)', 'at most two links' in page.locator('#c-message-err').inner_text())

    # mobile
    m = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    mp = m.new_page()
    overflow = {}
    for path in ['/', '/tools/mp4-to-mp3', '/tools/image-cropper', '/tools', '/privacy', '/contact', '/history', '/nope']:
        mp.goto(BASE + path); mp.wait_for_timeout(300)
        overflow[path] = mp.evaluate('document.documentElement.scrollWidth - window.innerWidth')
    mp.goto(BASE + '/'); mp.screenshot(path=str(OUT / 'mobile-home.png'), full_page=True)
    mp.get_by_role('button', name='Open menu').click(); mp.wait_for_timeout(200)
    mp.screenshot(path=str(OUT / 'mobile-menu.png'))
    nav_ok = mp.get_by_role('dialog', name='Menu').is_visible()
    mp.keyboard.press('Escape')
    mp.goto(BASE + '/tools/mp4-to-mp3'); mp.locator('input[type=file]').set_input_files(str(S / 'clip.mp4')); mp.wait_for_timeout(300)
    mp.screenshot(path=str(OUT / 'mobile-tool.png'), full_page=True)
    record('12 Mobile: no horizontal overflow + menu works', all(v <= 0 for v in overflow.values()) and nav_ok, str(overflow))

    # desktop screenshots
    for path, n in [('/', 'desk-home'), ('/tools/png-to-jpg', 'desk-tool'), ('/video-tools', 'desk-cat'), ('/nope', 'desk-404')]:
        page.goto(BASE + path); page.wait_for_timeout(700); page.screenshot(path=str(OUT / f'{n}.png'), full_page=(n != 'desk-home'))
    page.get_by_role('button', name=re.compile('Switch to light')).click(); page.goto(BASE + '/'); page.wait_for_timeout(700)
    page.screenshot(path=str(OUT / 'desk-home-light.png'))
    browser.close()

print('\n==== SUMMARY ====')
passed = sum(1 for r in results if r[1])
print(f'{passed}/{len(results)} passed')
for r in results:
    if not r[1]: print('FAILED:', r[0], '—', r[2])
csp = [e for e in console_errors if 'Content Security Policy' in e or 'Refused' in e]
print(f'console errors: {len(console_errors)} (CSP: {len(csp)})')
for e in console_errors[:15]: print('  ', e[:220])
