# design-feedback

A click-to-annotate review overlay for local web projects. You point at things on the page, write what should change, and the notes (with the CSS selector, element text, computed styles, viewport width and scroll position) are saved to a JSON file you or an AI coding assistant can work through.

- One small Python script (`fb.py`, Python 3.8+, **no dependencies**) serves the notes and manages the project.
- One JavaScript file (`overlay.js`) adds a **Feedback** button, hover highlighting, numbered pins and a note box. It runs inside a shadow root, so it does not touch your page's styles.
- Works on static HTML folders and on WordPress (or any server-rendered site) running on localhost.

It is a **developer tool for local review**, not a way for clients to leave comments. The overlay refuses to run on anything but `localhost`, `127.0.0.1`, `*.local`, `*.test` and `*.localhost`, and never inside an iframe. The notes server only listens on `127.0.0.1` and only accepts writes from local origins.

## Quick start (static site)

```bash
python fb.py install my-site/          # copies the overlay and adds a script tag to each .html page
python fb.py serve   my-site/ --port 8092
```

Open `http://localhost:8092/`, press **Feedback** (bottom left), click anything, type a note, **Save** (Ctrl+Enter). Press **Esc** to leave the mode. Click a pin to read, reply, mark done, reopen or delete.

Read and answer notes from the terminal:

```bash
python fb.py list  my-site/            # open notes, with page, viewport width, selector, text and styles
python fb.py reply my-site/ 3 "Made the heading larger" --done
python fb.py done  my-site/ 4 5
```

The open page picks up replies within a few seconds (the pin turns green).

## WordPress, MAMP and other server-rendered sites

Apache/PHP serves the pages, so run only the notes API:

```bash
python fb.py install my-wp-folder/ --port 8099 --api-only
python fb.py serve   my-wp-folder/ --port 8099 --api-only
```

Then load the overlay from your theme or a must-use plugin. `wordpress/dev-feedback.php` is a ready-made one: put it in `wp-content/mu-plugins/` (it only prints the script tag when the site address is `localhost` or `127.0.0.1`). **Delete it before the site leaves your machine.**

## Before anything goes to a client

```bash
python fb.py check  my-site/                    # exit 1 and a list if anything dev-only would ship
python fb.py remove my-site/ [--keep-notes]     # strips the tags and deletes _feedback/
```

`_feedback/notes.json` can contain internal comments. Never zip or upload that folder.

## Using it with Claude Code (optional)

`claude-skill/design-feedback/` is a ready-made Claude Code skill: copy the folder to `~/.claude/skills/` and ask Claude to "start the feedback tool", then to work through the notes (`fb.py list`) and reply (`fb.py reply ... --done`) as it fixes each one. The tool itself does not need Claude.

## Options

- `--port` port for the notes server (default 8092).
- `--only a.html b.html` add the overlay to just those pages.
- `--accent "#hex"` pin and button colour (or `data-accent` on the script tag).
- `data-api` on the script tag points the overlay at the notes server when it runs on another port.
