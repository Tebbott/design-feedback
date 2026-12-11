# design-feedback

A click-to-annotate review sidebar for local web projects. You point at things on the page, say what should change, and the
notes (with the CSS selector, element text, computed styles, viewport width and scroll position) are saved to a JSON file you or
an AI coding assistant can work through.

- **Notes**: numbered pins with threaded replies.
- **Voice**: talk through a review while dropping pins; the audio, a transcript and the pins are saved together.
- **Tweak**: adjust an element or page-wide tokens live, then send the exact CSS as a note.
- **Tools**: overflow, tap-target and contrast checks, outlines, lenses and grids.
- **Design**: lay an exported design image over the live page, with a difference mode.

One Python script (Python 3.8+, **no dependencies**) serves the notes and manages the project. It works on static HTML folders
and on WordPress or any other server-rendered site running on your machine.

It is a **developer tool for local review**, not a way for clients to leave comments. The overlay refuses to run on anything but
`localhost`, `127.0.0.1`, `*.local`, `*.test` and `*.localhost`, and never inside an iframe. The notes server only listens on
`127.0.0.1` and only accepts writes from local origins.

## Install

As a [Claude Code](https://claude.com/claude-code) skill (then ask Claude to "start the feedback tool"):

```bash
git clone https://github.com/Tebbott/design-feedback.git ~/.claude/skills/design-feedback
```

The tool does not need Claude; clone it anywhere and run `scripts/fb.py` yourself.

## Quick start (static site)

```bash
python scripts/fb.py install my-site/               # prints the port it gave this project
python scripts/fb.py serve   my-site/ --port 8111   # use that port
```

Open the page on that port and press the pink tab on the right edge (or `\`). Press **N**, click anything, type a note, then
Ctrl+Enter.

```bash
python scripts/fb.py list  my-site/                 # open notes, with page, width, selector, text and styles
python scripts/fb.py reply my-site/ 3 "Made the heading larger" --done
python scripts/fb.py done  my-site/ 4 5
```

The open page picks up replies within a few seconds.

## WordPress, MAMP and other server-rendered sites

Your web server serves the pages, so run only the notes API:

```bash
python scripts/fb.py install my-wp-folder/ --api-only
python scripts/fb.py serve   my-wp-folder/ --api-only --port 8111
```

Then load the overlay from your theme or a must-use plugin. `wordpress/dev-feedback.php` is a ready-made one: put it in
`wp-content/mu-plugins/` and set its port. **Delete it before the site leaves your machine.**

## Voice notes

They need a microphone, so use Chrome or Edge. Live transcription uses the browser's speech service, which in Chrome sends the
audio to Google. Do not dictate anything you would not send there.

## Before anything goes to a client

```bash
python scripts/fb.py check  my-site/                    # exit 1 and a list if anything dev-only would ship
python scripts/fb.py remove my-site/ [--keep-notes]     # strips the tags and deletes _feedback/
```

`_feedback/` holds your notes and any recordings. Never zip or upload it.

## More

[SKILL.md](SKILL.md) covers everything else, including the "Review with Claude" button and design overlays.

## Upgrading from the first version

`fb.py` moved to `scripts/`, and the overlay is now built from `scripts/overlay/`. Run `python scripts/fb.py update my-site/` on
projects that already use it.
