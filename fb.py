#!/usr/bin/env python3
"""design-feedback: drop-in review overlay (hover, drop a pin, write a note) for any local web project.

  python fb.py install <project>  [--port 8092] [--only a.html b.html] [--api-only] [--accent #ec098d]
  python fb.py serve   <project>  [--port 8092] [--api-only]
  python fb.py list    <project>  [--all] [--json]
  python fb.py reply   <project>  <id> "text" [--done]
  python fb.py done    <project>  <id> [<id> ...]
  python fb.py remove  <project>  [--keep-notes]
  python fb.py check   <project>            (exit 1 if overlay leftovers would ship)

<project> is the folder served to the browser (a static concept folder, or a WordPress theme/site root).
Notes live in <project>/_feedback/notes.json. Only listens on 127.0.0.1 and only accepts writes
from local origins. Python 3.8+, no dependencies.
"""
import argparse, datetime, json, os, re, shutil, sys, threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
OVERLAY_SRC = os.path.join(HERE, 'overlay.js')
FB_DIR = '_feedback'
START, END = '<!-- fb:dev start -->', '<!-- fb:dev end -->'
MARK_RE = re.compile(r'[ \t]*<!-- fb:dev start -->.*?<!-- fb:dev end -->[ \t]*\r?\n?', re.S)
# the tag as it was first added by hand, before this tool existed
LEGACY_RE = re.compile(r'[ \t]*(?:<!--[^>]*review overlay[^>]*-->\s*)?<script[^>]+_feedback/overlay\.js[^>]*></script>[ \t]*\r?\n?', re.I)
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
            if n > 200000:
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
                with store.lock:
                    return self._json(200, store.load())
            if api_only:
                # the overlay script is the only file served, so a WordPress/MAMP page can load it from here
                if self.path.split('?')[0] == '/' + FB_DIR + '/overlay.js':
                    return super().do_GET()
                return self._json(404, {'error': 'api only'})
            return super().do_GET()

        def do_HEAD(self):
            if api_only or self._is_api():
                return self._json(404, {})
            return super().do_HEAD()

        def do_POST(self):
            if not self._is_api():
                return self._json(404, {'error': 'not found'})
            if not self._write_ok():
                return
            try:
                data = self._body()
            except ValueError:
                return self._json(400, {'error': 'bad request'})
            comment = str(data.get('comment', '')).strip()[:4000]
            if not comment:
                return self._json(400, {'error': 'comment required'})
            with store.lock:
                notes = store.load()
                note = {'id': max([n.get('id', 0) for n in notes] + [0]) + 1, 'status': 'open',
                        'created': datetime.datetime.now().isoformat(timespec='seconds'), 'comment': comment}
                for k in ('page', 'url', 'selector', 'tag', 'text', 'section', 'vw', 'vh', 'scrollY', 'fx', 'fy', 'styles'):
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
                        if data.get('status') in ('open', 'done'):
                            n['status'] = data['status']
                        if 'reply' in data:
                            n['reply'] = str(data['reply'])[:4000]
                        if str(data.get('comment', '')).strip():
                            n['comment'] = str(data['comment']).strip()[:4000]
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
                store.save(keep)
            return self._json(200, {'ok': True})

    return H


def cmd_serve(a):
    root = os.path.abspath(a.project)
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
    os.makedirs(p(root, FB_DIR), exist_ok=True)
    shutil.copyfile(OVERLAY_SRC, p(root, FB_DIR, 'overlay.js'))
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
        print('#%s [%s] %s  (%spx wide, scrolled %s)' % (n['id'], n.get('status'), n.get('page', ''), n.get('vw', '?'), n.get('scrollY', '?')))
        print('   "%s"' % n['comment'].replace('\n', '\n    '))
        print('   on: %s  |  %s' % (n.get('selector', ''), (n.get('text') or '')[:70]))
        if st:
            print('   now: %s %s, %s on %s, %sx%s' % (st.get('fontSize'), st.get('fontFamily'), st.get('color'), st.get('background'), st.get('width'), st.get('height')))
        if n.get('reply'):
            print('   reply: ' + n['reply'])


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
    f = {'reply': a.text}
    if a.done:
        f['status'] = 'done'
    patch(os.path.abspath(a.project), [a.id], **f)


def cmd_done(a):
    patch(os.path.abspath(a.project), a.ids, status='done')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)

    def add(name, fn, **kw):
        s = sub.add_parser(name, **kw)
        s.add_argument('project')
        s.set_defaults(fn=fn)
        return s

    s = add('install', cmd_install)
    s.add_argument('--port', type=int, default=8092)
    s.add_argument('--only', nargs='*')
    s.add_argument('--api-only', action='store_true', help='project is served by something else (MAMP/WordPress); the feedback server only stores notes')
    s.add_argument('--accent')
    s = add('serve', cmd_serve)
    s.add_argument('--port', type=int, default=8092)
    s.add_argument('--api-only', action='store_true')
    add('remove', cmd_remove).add_argument('--keep-notes', action='store_true')
    add('check', cmd_check)
    s = add('list', cmd_list)
    s.add_argument('--all', action='store_true')
    s.add_argument('--json', action='store_true')
    s = add('reply', cmd_reply)
    s.add_argument('id', type=int)
    s.add_argument('text')
    s.add_argument('--done', action='store_true')
    add('done', cmd_done).add_argument('ids', type=int, nargs='+')
    a = ap.parse_args()
    a.fn(a)


if __name__ == '__main__':
    main()
