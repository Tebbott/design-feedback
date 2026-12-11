#!/usr/bin/env python3
"""design-feedback: drop-in review overlay (hover, drop a pin, write a note) for any local web project.

  python fb.py install <project>  [--port 8092] [--only a.html b.html] [--api-only] [--accent #ec098d]
  python fb.py serve   <project>  [--port 8092] [--api-only]
  python fb.py update  <project>            (re-copy the newest overlay into an already installed project)
  python fb.py list    <project>  [--all] [--json]
  python fb.py reply   <project>  <id> "text" [--done]
  python fb.py done    <project>  <id> [<id> ...]
  python fb.py watch   <project>  [--timeout 14400]   (blocks until the sidebar's "Review with Claude" button is pressed, then prints the
                                            open notes and exits. Run it in the background; see SKILL.md "Hands-free review")
  python fb.py remove  <project>  [--keep-notes]
  python fb.py check   <project>            (exit 1 if overlay leftovers would ship)
  python fb.py design  <project>  <page-url> --desktop a.png [--mobile b.png] [--scale 1] [--label "Figma 0.2"]
                                            (adds a design image for a page: shows as an overlay, see below)

Voice notes (kind "voice"): the sidebar's Voice button records the user talking while they drop numbered pins on the page. The
audio goes to <project>/_feedback/audio/, the words come from the browser's live transcription (editable), and every pin stores
the time it was dropped. `list` prints the transcript with the pins in time order, so you can see what was said at each pin.

Design overlay: put an exported image of each Figma page in <project>/_feedback/designs/ (the `design` command copies it there and
updates designs.json). On the page a "Design" button appears beside "Feedback": it lays the image over the site with an opacity
slider and a "Difference" mode that turns identical pixels black, so every mismatch shows at once.

<project> is the folder served to the browser (a static concept folder, or a WordPress theme/site root).
Notes live in <project>/_feedback/notes.json. Only listens on 127.0.0.1 and only accepts writes
from local origins. Python 3.8+, no dependencies.
"""
import argparse, datetime, json, os, re, shutil, socket, subprocess, sys, threading, time, uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
OVERLAY_DIR = os.path.join(HERE, 'overlay')


def build_overlay():
    """overlay/*.js are fragments of ONE function scope; they are joined (sorted by name) into the single file the browser loads."""
    parts = sorted(f for f in os.listdir(OVERLAY_DIR) if f.endswith('.js'))
    body = '\n'.join(open(os.path.join(OVERLAY_DIR, f), encoding='utf-8').read() for f in parts)
    return '/* design-feedback overlay (dev tool). Built from scripts/overlay/*.js by fb.py install/update. Never ship it. */\n(function () {\n' + body + '\n})();\n'


def now():
    return datetime.datetime.now().isoformat(timespec='seconds')


def add_msg(n, by, text):
    """append a message to a note's thread (the first message is the note's own comment). A message from the user re-opens the note."""
    t = n.setdefault('thread', [])
    if n.get('reply') and not t:                       # notes from before threads existed
        t.append({'by': 'claude', 'text': n['reply'], 'at': n.get('created')})
    t.append({'by': by, 'text': str(text).strip()[:4000], 'at': now()})
    if by == 'claude':
        n['reply'] = str(text).strip()[:4000]          # keeps the old single-reply field current
    else:
        n['status'] = 'open'
FB_DIR = '_feedback'
START, END = '<!-- fb:dev start -->', '<!-- fb:dev end -->'
MARK_RE = re.compile(r'[ \t]*<!-- fb:dev start -->.*?<!-- fb:dev end -->[ \t]*\r?\n?', re.S)
# the tag as it was first added by hand, before this tool existed
LEGACY_RE = re.compile(r'[ \t]*(?:<!--[^>]*review overlay[^>]*-->\s*)?<script[^>]+_feedback/overlay\.js[^>]*></script>[ \t]*\r?\n?', re.I)
REVIEW_FILE, LISTEN_FILE = 'review.json', 'listener.json'


def _read_json(path):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def _write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.tmp'
    for i in range(8):          # Dropbox or antivirus can lock the file for a moment on Windows
        try:
            with open(tmp, 'w', encoding='utf-8') as f:
                json.dump(obj, f)
            os.replace(tmp, path)
            return
        except PermissionError:
            if i == 7:
                raise
            time.sleep(0.15)


def review_state(root):
    """what the sidebar's review button shows: is a `watch` process alive (heartbeat), and is a request waiting to be picked up"""
    r = _read_json(p(root, FB_DIR, REVIEW_FILE))
    beat = _read_json(p(root, FB_DIR, LISTEN_FILE)).get('beat', 0)
    return {'listening': time.time() - beat < 6, 'requested': r.get('requested_at'), 'handled': r.get('handled_at'),
            'pending': bool(r.get('requested_at')) and r.get('requested_at') != r.get('handled_at'),
            'finished': r.get('finished_at'), 'summary': r.get('summary', '')}


AUDIO_RE = re.compile(r'\.(webm|ogg|mp4|m4a|wav)$', re.I)
LOCAL_HOST = re.compile(r'^(localhost|127\.0\.0\.1|\[?::1\]?|.+\.(local|test|localhost))$')


def p(root, *a):
    return os.path.join(root, *a)


# ------------------------------------------------------------------ notes store
class Store:
    def __init__(self, root):
        self.file = p(root, FB_DIR, 'notes.json')
        self.lock = threading.Lock()

    def load(self):
        try:
            with open(self.file, encoding='utf-8') as f:
                return json.load(f)
        except (FileNotFoundError, ValueError):
            return []

    def save(self, notes):
        os.makedirs(os.path.dirname(self.file), exist_ok=True)
        tmp = self.file + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f:
            json.dump(notes, f, indent=2, ensure_ascii=False)
        os.replace(tmp, self.file)


# ------------------------------------------------------------------ server
def make_handler(root, store, api_only):
    class H(SimpleHTTPRequestHandler):
        def __init__(self, *a, **k):
            super().__init__(*a, directory=root, **k)

        def _origin(self):
            o = self.headers.get('Origin')
            if not o:
                return ''
            return o if LOCAL_HOST.match(urlparse(o).hostname or '') else None

        def end_headers(self):
            self.send_header('Cache-Control', 'no-store')
            o = self._origin()
            if o:
                self.send_header('Access-Control-Allow-Origin', o)
                self.send_header('Vary', 'Origin')
                self.send_header('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS')
                self.send_header('Access-Control-Allow-Headers', 'Content-Type')
            super().end_headers()

        def log_message(self, fmt, *args):
            if '/__feedback' in (args[0] if args else ''):
                sys.stderr.write('[feedback] ' + fmt % args + '\n')

        def _json(self, code, obj):
            body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
            self.send_response(code)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _is_api(self):
            return urlparse(self.path).path.rstrip('/').startswith('/__feedback')

        def _body(self):
            n = int(self.headers.get('Content-Length') or 0)
            if n > 2000000:
                raise ValueError('too large')
            return json.loads(self.rfile.read(n) or b'{}')

        def _id(self):
            last = urlparse(self.path).path.rstrip('/').split('/')[-1]
            return int(last) if last.isdigit() else None

        def _write_ok(self):
            if self._origin() is None:
                self._json(403, {'error': 'origin not allowed'})
                return False
            return True

        def do_OPTIONS(self):
            self.send_response(204)
            self.end_headers()

        def do_GET(self):
            if self._is_api():
                if self._origin() is None:
                    return self._json(403, {'error': 'origin not allowed'})
                if urlparse(self.path).path.rstrip('/').endswith('/__feedback/review'):
                    return self._json(200, review_state(root))
                with store.lock:
                    return self._json(200, store.load())
            if api_only:
                # the overlay script is the only file served, so a WordPress/MAMP page can load it from here
                path = self.path.split('?')[0]
                if path == '/' + FB_DIR + '/overlay.js':
                    # Built from the skill, not the project's saved copy, so no project is left on an old tool.
                    body = build_overlay().encode('utf-8')
                    self.send_response(200)
                    self.send_header('Content-Type', 'application/javascript; charset=utf-8')
                    self.send_header('Content-Length', str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return
                if path.startswith('/' + FB_DIR + '/designs/') and '..' not in path and re.search(r'\.(png|jpe?g|webp|json)$', path, re.I):
                    return super().do_GET()
                if path.startswith('/' + FB_DIR + '/audio/') and '..' not in path and AUDIO_RE.search(path):
                    return self._audio(path)
                return self._json(404, {'error': 'api only'})
            if urlparse(self.path).path.startswith('/' + FB_DIR + '/audio/') and AUDIO_RE.search(urlparse(self.path).path) and '..' not in self.path:
                return self._audio(urlparse(self.path).path)
            return super().do_GET()

        def _audio(self, path):
            """serve a voice recording; honours Range so the audio element can jump to a pin's time"""
            f = os.path.join(root, *path.strip('/').split('/'))
            if not os.path.isfile(f):
                return self._json(404, {'error': 'not found'})
            size = os.path.getsize(f)
            m = re.match(r'bytes=(\d*)-(\d*)', self.headers.get('Range') or '')
            a, b = 0, size - 1
            if m and (m.group(1) or m.group(2)):
                if m.group(1):
                    a = int(m.group(1))
                    b = int(m.group(2)) if m.group(2) else size - 1
                else:
                    a = max(0, size - int(m.group(2)))
                b = min(b, size - 1)
            code = 206 if m else 200
            self.send_response(code)
            self.send_header('Content-Type', self.guess_type(f))
            self.send_header('Accept-Ranges', 'bytes')
            if m:
                self.send_header('Content-Range', 'bytes %d-%d/%d' % (a, b, size))
            self.send_header('Content-Length', str(b - a + 1))
            self.end_headers()
            with open(f, 'rb') as fh:
                fh.seek(a)
                self.wfile.write(fh.read(b - a + 1))

        def _save_audio(self):
            n = int(self.headers.get('Content-Length') or 0)
            if n <= 0 or n > 120 * 1024 * 1024:
                return self._json(400, {'error': 'bad size'})
            ct = (self.headers.get('Content-Type') or '').lower()
            ext = 'ogg' if 'ogg' in ct else 'mp4' if 'mp4' in ct or 'aac' in ct else 'wav' if 'wav' in ct else 'webm'
            d = p(root, FB_DIR, 'audio')
            os.makedirs(d, exist_ok=True)
            name = datetime.datetime.now().strftime('%Y%m%d-%H%M%S') + '-' + uuid.uuid4().hex[:6] + '.' + ext
            tmp = os.path.join(d, name + '.part')
            left = n
            with open(tmp, 'wb') as fh:
                while left > 0:
                    chunk = self.rfile.read(min(65536, left))
                    if not chunk:
                        break
                    fh.write(chunk)
                    left -= len(chunk)
            final = os.path.join(d, name)
            # a MediaRecorder file has no duration or seek index; a stream copy through ffmpeg adds them (optional)
            ff = shutil.which('ffmpeg')
            if ext == 'webm' and ff:
                try:
                    subprocess.run([ff, '-y', '-loglevel', 'error', '-i', tmp, '-c', 'copy', '-f', 'webm', final], timeout=120, check=True)
                    os.remove(tmp)
                except Exception:
                    os.replace(tmp, final)
            else:
                os.replace(tmp, final)
            return self._json(201, {'file': FB_DIR + '/audio/' + name})

        def do_HEAD(self):
            if api_only or self._is_api():
                return self._json(404, {})
            return super().do_HEAD()

        def do_POST(self):
            if not self._is_api():
                return self._json(404, {'error': 'not found'})
            if not self._write_ok():
                return
            if urlparse(self.path).path.rstrip('/').endswith('/__feedback/audio'):
                return self._save_audio()
            if urlparse(self.path).path.rstrip('/').endswith('/__feedback/review'):
                f = p(root, FB_DIR, REVIEW_FILE)
                _write_json(f, dict(_read_json(f), requested_at=now()))
                return self._json(201, review_state(root))
            try:
                data = self._body()
            except ValueError:
                return self._json(400, {'error': 'bad request'})
            comment = str(data.get('comment', '')).strip()[:60000]
            if not comment:
                return self._json(400, {'error': 'comment required'})
            with store.lock:
                notes = store.load()
                note = {'id': max([n.get('id', 0) for n in notes] + [0]) + 1, 'status': 'open',
                        'created': now(), 'comment': comment, 'thread': []}
                for k in ('page', 'url', 'selector', 'tag', 'text', 'section', 'vw', 'vh', 'scrollY', 'fx', 'fy', 'styles', 'kind', 'css', 'edits', 'audio', 'duration', 'transcript', 'segments', 'pins'):
                    if k in data:
                        note[k] = data[k]
                notes.append(note)
                store.save(notes)
            return self._json(201, note)

        def do_PATCH(self):
            if not self._write_ok():
                return
            try:
                data = self._body()
            except ValueError:
                return self._json(400, {'error': 'bad request'})
            nid = self._id()
            with store.lock:
                notes = store.load()
                for n in notes:
                    if n.get('id') == nid:
                        add = data.get('add')
                        if isinstance(add, dict) and str(add.get('text', '')).strip():
                            add_msg(n, 'claude' if add.get('by') == 'claude' else 'me', add['text'])
                        if 'reply' in data:
                            n['reply'] = str(data['reply'])[:4000]
                        if data.get('status') in ('open', 'done'):
                            n['status'] = data['status']
                        if str(data.get('comment', '')).strip():
                            n['comment'] = str(data['comment']).strip()[:60000]
                        if 'transcript' in data and n.get('kind') == 'voice':
                            n['transcript'] = str(data['transcript']).strip()[:60000]
                        store.save(notes)
                        return self._json(200, n)
            return self._json(404, {'error': 'not found'})

        def do_DELETE(self):
            if not self._write_ok():
                return
            nid = self._id()
            with store.lock:
                notes = store.load()
                keep = [n for n in notes if n.get('id') != nid]
                if len(keep) == len(notes):
                    return self._json(404, {'error': 'not found'})
                for n in notes:
                    if n.get('id') == nid and n.get('audio'):
                        try:
                            os.remove(os.path.join(root, *n['audio'].split('/')))
                        except OSError:
                            pass
                store.save(keep)
            return self._json(200, {'ok': True})

    return H


# port -> project folder, so two projects are never given the same port (their pages would swap notes)
PORTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), os.pardir, 'ports.json')


def port_busy(port):
    # Windows lets a second server bind a port that is already taken, so ask by connecting.
    for host in ('127.0.0.1', '::1'):
        try:
            socket.create_connection((host, port), timeout=0.5).close()
            return True
        except OSError:
            pass
    return False


def port_owner(port, root):
    owner = _read_json(PORTS).get(str(port))
    return owner if owner and os.path.normcase(os.path.abspath(owner)) != os.path.normcase(root) else None


def claim_port(root, wanted=None):
    ports = _read_json(PORTS)
    if wanted is None:
        mine = [int(k) for k, v in ports.items() if os.path.normcase(v) == os.path.normcase(root)]
        wanted = mine[0] if mine else next(n for n in range(8111, 8200) if str(n) not in ports and not port_busy(n))
    elif port_owner(wanted, root):
        sys.exit('Port %d belongs to %s. Leave --port out to get a free one.' % (wanted, port_owner(wanted, root)))
    ports[str(wanted)] = root
    _write_json(PORTS, ports)
    return wanted


def cmd_serve(a):
    root = os.path.abspath(a.project)
    if port_busy(a.port):
        sys.exit('Port %d is already in use, so nothing was started. Check what is on it (netstat -ano), '
                 'or move this project to a free port with: install <project> (no --port).' % a.port)
    mine = [k for k, v in _read_json(PORTS).items() if os.path.normcase(os.path.abspath(v)) == os.path.normcase(root)]
    if mine and str(a.port) not in mine:
        sys.exit('This project uses port %s, so nothing was started. Run: serve <project> --port %s' % (mine[0], mine[0]))
    owner = port_owner(a.port, root)
    if owner and os.path.isabs(owner):  # reserved and shared ports may still be served, one project at a time
        sys.exit('Port %d belongs to %s, so nothing was started. Run: install <project> (no --port).' % (a.port, owner))
    store = Store(root)
    srv = ThreadingHTTPServer(('127.0.0.1', a.port), make_handler(root, store, a.api_only))
    print('%s %s on http://localhost:%d   notes: %s' % ('Feedback API for' if a.api_only else 'Serving', root, a.port, store.file), flush=True)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


# ------------------------------------------------------------------ install / remove / check
def html_files(root, only=None):
    out = []
    for d, dirs, files in os.walk(root):
        dirs[:] = [x for x in dirs if not x.startswith('_') and not x.startswith('.') and x != 'node_modules']
        for f in files:
            if f.lower().endswith(('.html', '.htm')):
                rel = os.path.relpath(p(d, f), root).replace('\\', '/')
                if not only or rel in only or f in only:
                    out.append(p(d, f))
    return out


def strip(text):
    return LEGACY_RE.sub('', MARK_RE.sub('', text))


def tag_for(file, root, api, accent):
    rel = os.path.relpath(p(root, FB_DIR, 'overlay.js'), os.path.dirname(file)).replace('\\', '/')
    attrs = ''
    if api:
        attrs += ' data-api="%s"' % api
    if accent:
        attrs += ' data-accent="%s"' % accent
    return '%s\n<script src="%s" defer%s></script>\n%s\n' % (START, rel, attrs, END)


def find_launch(root):
    d = root
    for _ in range(5):
        f = p(d, '.claude', 'launch.json')
        if os.path.isfile(f):
            return f
        up = os.path.dirname(d)
        if up == d:
            break
        d = up
    return None


def cmd_install(a):
    root = os.path.abspath(a.project)
    if not os.path.isdir(root):
        sys.exit('No such folder: ' + root)
    a.port = claim_port(root, a.port)
    os.makedirs(p(root, FB_DIR), exist_ok=True)
    open(p(root, FB_DIR, 'overlay.js'), 'w', encoding='utf-8').write(build_overlay())
    api = 'http://localhost:%d/__feedback' % a.port if a.api_only else ''
    done = []
    for f in html_files(root, a.only):
        s = open(f, encoding='utf-8').read()
        s = strip(s)
        i = s.lower().rfind('</body>')
        if i < 0:
            continue
        s = s[:i] + tag_for(f, root, api, a.accent) + s[i:]
        open(f, 'w', encoding='utf-8').write(s)
        done.append(os.path.relpath(f, root))
    # register a launch config so the preview panel can start the server
    lf = find_launch(root)
    if lf:
        try:
            cfg = json.load(open(lf, encoding='utf-8'))
            rel = os.path.relpath(root, os.path.dirname(os.path.dirname(lf))).replace('\\', '/')
            args = [os.path.abspath(__file__).replace('\\', '/'), 'serve', rel, '--port', str(a.port)] + (['--api-only'] if a.api_only else [])
            cfg['configurations'] = [c for c in cfg.get('configurations', []) if c.get('name') != 'design-feedback'] + [
                {'name': 'design-feedback', 'runtimeExecutable': 'python', 'runtimeArgs': args, 'port': a.port}]
            json.dump(cfg, open(lf, 'w', encoding='utf-8'), indent=2)
            print('Launch config "design-feedback" written to', lf)
        except ValueError:
            print('Could not update', lf, '(not valid JSON)')
    print('Installed overlay in %d page(s): %s' % (len(done), ', '.join(done) or 'none found'))
    if not done:
        print('No .html files with a </body> found. For PHP/WordPress, add this before </body> (local sites only):')
        print_snippet(a.port)
    print('\nStart:  python "%s" serve "%s" --port %d%s' % (os.path.abspath(__file__), root, a.port, ' --api-only' if a.api_only else ''))
    print('Open the page on localhost, press the Feedback button.')
    print('Before sending to a client:  python "%s" remove "%s"' % (os.path.abspath(__file__), root))


def print_snippet(port):
    print('''
// functions.php  (loads the overlay on local sites only, and only if the files exist)
add_action('wp_footer', function () {
    $local = in_array(wp_parse_url(home_url(), PHP_URL_HOST), ['localhost', '127.0.0.1'], true) || preg_match('/\\.(local|test)$/', wp_parse_url(home_url(), PHP_URL_HOST));
    if ($local) {
        echo '<script src="http://localhost:%d/_feedback/overlay.js" data-api="http://localhost:%d/__feedback" defer></script>';
    }
});
Run:  python fb.py serve <any-folder-containing-_feedback/overlay.js> --port %d --api-only''' % (port, port, port))


def cmd_update(a):
    root = os.path.abspath(a.project)
    if not os.path.isdir(p(root, FB_DIR)):
        sys.exit('Not installed here (no %s/). Run install first.' % FB_DIR)
    open(p(root, FB_DIR, 'overlay.js'), 'w', encoding='utf-8').write(build_overlay())
    print('Overlay refreshed in', p(root, FB_DIR, 'overlay.js'))


def cmd_remove(a):
    root = os.path.abspath(a.project)
    n = 0
    for f in html_files(root):
        s = open(f, encoding='utf-8').read()
        t = strip(s)
        if t != s:
            open(f, 'w', encoding='utf-8').write(t)
            n += 1
    d = p(root, FB_DIR)
    if os.path.isdir(d):
        notes = p(d, 'notes.json')
        # keep a permanent record of the notes before they are deleted, if the optional fb-ledger.py is there
        ledger = p(os.path.dirname(os.path.abspath(__file__)), 'fb-ledger.py')
        try:
            import subprocess
            proj = os.path.basename(os.path.dirname(root)) if os.path.basename(root).lower() in ('concepts', 'design', 'site') else os.path.basename(root)
            if os.path.isfile(notes) and os.path.isfile(ledger):
                subprocess.run([sys.executable, ledger, 'harvest-file', notes, proj], check=False)
        except Exception as e:
            print('(ledger harvest skipped: %s)' % e)
        if a.keep_notes and os.path.isfile(notes):
            keep = p(os.path.dirname(root), os.path.basename(root) + '-feedback-notes.json')
            shutil.copyfile(notes, keep)
            print('Notes kept at', keep)
        shutil.rmtree(d)
    print('Removed overlay tag from %d page(s) and deleted %s/' % (n, FB_DIR))


def cmd_check(a):
    root = os.path.abspath(a.project)
    bad = []
    for f in html_files(root):
        s = open(f, encoding='utf-8').read()
        if strip(s) != s or '_feedback/' in s:
            bad.append(os.path.relpath(f, root) + '  (overlay script tag)')
    if os.path.isdir(p(root, FB_DIR)):
        bad.append(FB_DIR + '/  (folder, includes notes.json)')
    if bad:
        print('NOT CLEAN, do not send this to a client:')
        for b in bad:
            print('  -', b)
        sys.exit(1)
    print('Clean: no overlay tags or _feedback folder in', root)


# ------------------------------------------------------------------ reading notes (for the assistant)
def cmd_list(a):
    notes = Store(os.path.abspath(a.project)).load()
    if not a.all:
        notes = [n for n in notes if n.get('status') != 'done']
    if a.json:
        print(json.dumps(notes, indent=2, ensure_ascii=False))
        return
    if not notes:
        print('No open notes.' if not a.all else 'No notes.')
    for n in notes:
        st = n.get('styles') or {}
        th = n.get('thread') or ([{'by': 'claude', 'text': n['reply']}] if n.get('reply') else [])
        flag = ''
        if n.get('status') != 'done' and th and th[-1]['by'] == 'me':
            flag = '  <-- FOLLOW-UP from the user: the last change did not satisfy them'
        print('#%s [%s]%s %s  (%spx wide, scrolled %s)%s' % (n['id'], n.get('status'), ' TWEAKS' if n.get('kind') == 'tweak' else '', n.get('page', ''), n.get('vw', '?'), n.get('scrollY', '?'), flag))
        print('   "%s"' % n['comment'].replace('\n', '\n    '))
        if n.get('selector'):
            print('   on: %s  |  %s' % (n.get('selector', ''), (n.get('text') or '')[:70]))
        if st:
            print('   now: %s %s, %s on %s, %sx%s' % (st.get('fontSize'), st.get('fontFamily'), st.get('color'), st.get('background'), st.get('width'), st.get('height')))
        for m in th:
            print('   %s: %s' % ('claude' if m['by'] == 'claude' else 'USER', m['text'].replace('\n', '\n      ')))
        if n.get('kind') == 'voice':
            print_voice(n)
        if n.get('css'):
            print('   live tweaks the user previewed in the browser (apply to the real source, matching its conventions; selectors are page-specific):')
            print('      ' + n['css'].replace('\n', '\n      '))
        for e in n.get('edits') or []:
            print('   text edit on %s: "%s" -> "%s"' % (e.get('sel'), e.get('from'), e.get('to')))


def cmd_watch(a):
    """wait for the sidebar's review button, then print the open notes and exit (so a background run wakes the assistant)"""
    root = os.path.abspath(a.project)
    rf, lf = p(root, FB_DIR, REVIEW_FILE), p(root, FB_DIR, LISTEN_FILE)
    end = time.time() + a.timeout
    try:
        while time.time() < end:
            _write_json(lf, {'beat': time.time()})
            r = _read_json(rf)
            if r.get('requested_at') and r.get('requested_at') != r.get('handled_at'):
                r['handled_at'] = r['requested_at']
                _write_json(rf, r)
                print('REVIEW REQUESTED from the sidebar at %s. Open notes:\n' % r['requested_at'])
                cmd_list(argparse.Namespace(project=a.project, all=False, json=False))
                return
            time.sleep(1.5)
        print('watch timed out after %ds with no review request.' % a.timeout)
    finally:
        _write_json(lf, {'beat': 0})


def cmd_finish(a):
    """tell the open page the review is finished: it plays a chime and shows a short summary (Esc or Close dismisses it).
    No text given: the summary is built from Claude's replies since the review was requested."""
    root = os.path.abspath(a.project)
    f = p(root, FB_DIR, REVIEW_FILE)
    r = _read_json(f)
    text = (a.summary or '').strip()
    if not text:
        since = r.get('requested_at') or ''
        lines = []
        for n in Store(root).load():
            t = n.get('thread') or []
            if t and t[-1].get('by') == 'claude' and (t[-1].get('at') or '') >= since:
                lines.append('#%s: %s' % (n.get('id'), re.sub(r'\s+', ' ', t[-1]['text'])[:140]))
        text = chr(10).join(lines)
    r.update(finished_at=now(), summary=text[:1500])
    _write_json(f, r)
    print('Review marked finished.')


def mmss(t):
    t = int(round(t or 0))
    return '%d:%02d' % (t // 60, t % 60)


def print_voice(n):
    """a voice note: what was said, in time order, with each pin the user dropped at the moment they dropped it"""
    segs, pins = n.get('segments') or [], n.get('pins') or []
    print('   VOICE NOTE, %s long, %d pin(s)%s' % (mmss(n.get('duration')), len(pins), '  audio: ' + n['audio'] if n.get('audio') else ''))
    if not segs and n.get('transcript'):
        print('   transcript: %s' % n['transcript'])
    elif not segs:
        print('   (no transcript: the browser could not transcribe it. Ask the user to type it on the note, or to re-record.)')
    items = [(s.get('t0', 0), 0, s) for s in segs] + [(p.get('t', 0), 1, p) for p in pins]
    for t, kind, x in sorted(items, key=lambda i: (i[0], i[1])):
        if kind == 0:
            print('   [%s] %s' % (mmss(t), x.get('text', '')))
        else:
            st = x.get('styles') or {}
            print('   [%s] >>> PIN %s on %s  |  "%s"  (%s, %s, %spx wide, scrolled %s)' % (mmss(t), x.get('n'), x.get('selector', ''), (x.get('text') or '')[:60], x.get('section') or x.get('tag', ''), st.get('fontSize', ''), x.get('vw', n.get('vw', '?')), x.get('scrollY', '?')))
    if segs and n.get('transcript') and n['transcript'] != ' '.join(s.get('text', '') for s in segs):
        print('   (the user edited the transcript afterwards; this is the corrected text:)')
        print('   ' + n['transcript'].replace('\n', '\n   '))


def patch(root, ids, **fields):
    store = Store(root)
    with store.lock:
        notes = store.load()
        hit = 0
        for n in notes:
            if n.get('id') in ids:
                n.update(fields)
                hit += 1
        store.save(notes)
    print('Updated %d note(s)' % hit)


def cmd_reply(a):
    store = Store(os.path.abspath(a.project))
    with store.lock:
        notes = store.load()
        for n in notes:
            if n.get('id') == a.id:
                add_msg(n, 'claude', a.text)
                if a.done:
                    n['status'] = 'done'
        store.save(notes)
    print('Replied to note %d%s' % (a.id, ' and marked done' if a.done else ''))


def cmd_done(a):
    patch(os.path.abspath(a.project), a.ids, status='done')


def cmd_design(a):
    root = os.path.abspath(a.project)
    d = p(root, FB_DIR, 'designs')
    os.makedirs(d, exist_ok=True)
    cfg_file = p(d, 'designs.json')
    cfg = {'pages': {}}
    if os.path.exists(cfg_file):
        with open(cfg_file, encoding='utf-8') as f:
            cfg = json.load(f)
    page = a.page
    if re.match(r'^https?://', page, re.I):
        page = urlparse(page).path          # a full address is easiest: http://localhost/site/page/
    key = '/' + page.strip('/').lower() if page.strip('/') else '/'
    entry = cfg['pages'].get(key, {})
    for kind in ('desktop', 'mobile'):
        src = getattr(a, kind)
        if not src:
            continue
        ext = os.path.splitext(src)[1].lower() or '.png'
        name = re.sub(r'[^a-z0-9]+', '-', key.strip('/').lower()).strip('-') or 'home'
        dest = '%s-%s%s' % (name, kind[0], ext)
        shutil.copyfile(src, p(d, dest))
        entry[kind] = dest
    if a.scale:
        entry['scale'] = a.scale
    if a.label:
        entry['label'] = a.label
    cfg['pages'][key] = entry
    cfg.setdefault('breakpoint', 768)
    with open(cfg_file, 'w', encoding='utf-8') as f:
        json.dump(cfg, f, indent=2)
    print('Design for %s: %s' % (key, ', '.join('%s=%s' % (k, v) for k, v in entry.items())))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)

    def add(name, fn, **kw):
        s = sub.add_parser(name, **kw)
        s.add_argument('project')
        s.set_defaults(fn=fn)
        return s

    s = add('install', cmd_install)
    s.add_argument('--port', type=int, help="default: this project's own port, or the next free one from 8111")
    s.add_argument('--only', nargs='*')
    s.add_argument('--api-only', action='store_true', help='project is served by something else (MAMP/WordPress); the feedback server only stores notes')
    s.add_argument('--accent')
    s = add('serve', cmd_serve)
    s.add_argument('--port', type=int, default=8092)
    s.add_argument('--api-only', action='store_true')
    add('remove', cmd_remove).add_argument('--keep-notes', action='store_true')
    add('check', cmd_check)
    add('update', cmd_update)
    s = add('design', cmd_design)
    s.add_argument('page', help='the page address, ideally the full URL: http://localhost/proxy-imd/resources/ (a bare /path also works, but Git Bash rewrites those)')
    s.add_argument('--desktop')
    s.add_argument('--mobile')
    s.add_argument('--scale', type=float, help='pixel ratio of the images (2 for @2x exports); default 1')
    s.add_argument('--label')
    s = add('list', cmd_list)
    s.add_argument('--all', action='store_true')
    s.add_argument('--json', action='store_true')
    s = add('reply', cmd_reply)
    s.add_argument('id', type=int)
    s.add_argument('text')
    s.add_argument('--done', action='store_true')
    add('done', cmd_done).add_argument('ids', type=int, nargs='+')
    s = add('finish', cmd_finish)
    s.add_argument('summary', nargs='?', default='', help='short summary, one change per line (optional)')
    add('watch', cmd_watch).add_argument('--timeout', type=int, default=14400)
    a = ap.parse_args()
    a.fn(a)


if __name__ == '__main__':
    main()
