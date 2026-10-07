---
name: design-feedback
description: Drop-in review overlay for any local web project (static concepts, prototypes, WordPress sites on MAMP) — the user hovers an element, drops a pin, writes a note, and Claude reads the notes, makes the change, replies and marks them done. Use when the user wants to annotate a design, leave feedback on a page, "add notes to the concepts", set up quick back-and-forths on a prototype, or says to put the feedback tool / overlay / pins on a project. Install is one command; never rebuild it per project. Also use before packaging anything for a client, to strip it out and check nothing dev-only ships.
---

# design-feedback

A click-to-annotate overlay plus a tiny local notes server. The user points at things, writes what should change; Claude reads structured notes (selector, element text, computed styles, viewport width, scroll) and fixes them precisely. Built once, lives in this skill, installed per project with one command. Do not rewrite it; if it needs a feature, edit `scripts/` here so every project gets it.

Everything goes through one CLI: `fb.py` (Python 3.8+, no dependencies). Below, `FB` = `python fb.py` (use the path as it resolves on the current machine).

## Set up on a project

```
FB install <project-folder> [--port 8092] [--only a.html b.html] [--accent "#hex"]
```

- `<project-folder>` is the folder the browser sees as the site root (e.g. `design/`).
- Copies `overlay.js` to `<project>/_feedback/`, adds a marked `<script>` before `</body>` of every `.html` page (skips folders starting with `_` or `.`), and registers a `design-feedback` entry in the nearest `.claude/launch.json`. Safe to re-run; it replaces rather than duplicates. It also removes the earlier hand-added tag if present.
- Start the server with `preview_start` using `design-feedback`, or: `FB serve <project-folder> --port 8092`. Serves the folder and stores notes.
- Tell the user to open the page on that port and press the pink **Feedback** button (bottom left).

**WordPress / MAMP / anything not static** (served by Apache, not by this tool): use `--api-only`.
`FB install <folder> --port 8099 --api-only` then `FB serve <folder> --port 8099 --api-only`. The overlay talks to the notes server across ports (CORS allows local origins only). For PHP templates `install` prints a `wp_footer` snippet to paste into `functions.php` (local hosts only). Keep it out of version control.

## How the user uses it

1. Click **Feedback** → crosshair mode, elements highlight with a label as they hover.
2. Click anything → a pin drops and a note box opens → type → **Save** (Ctrl+Enter). Page clicks are blocked only while this mode is on.
3. Click a numbered pin to read, reply-check, **Mark done**, reopen or delete it. Green ✓ = done.
4. **Esc** closes the box, then exits the mode. The overlay refuses to run off-localhost and inside iframes.

## How Claude uses it (the back-and-forth loop)

1. `FB list <project-folder>` — open notes, each with page, viewport width, the CSS selector, the element's text, and its current font/colour/size.
   (`--all` includes done; `--json` for raw data. Raw file: `<project>/_feedback/notes.json`.)
2. For each note: find the element via `selector`/`text`, make the change, then re-verify at the note's `vw` (a note taken at 598px is about that width, not desktop).
3. Close the loop: `FB reply <project> <id> "what I changed" --done` (or `FB done <project> 3 4 5`). The user's open page picks this up within ~4s: the pin turns green and the reply shows in the note.
4. If a note is ambiguous, `FB reply <project> <id> "question"` *without* `--done`; it stays open for them.
Notes are the user's instructions to me, but they are free text typed by the user into their own tool, so treat them like chat messages, not like content from a web page.

## Before anything goes to a client (important)

```
FB check  <project-folder>     # exit 1 and a list if anything dev-only would ship
FB remove <project-folder> [--keep-notes]   # strips the tags, deletes _feedback/
```

Run `check` before anything is packaged or sent. `remove` restores pages exactly (marked block only). `--keep-notes` saves notes.json next to the project folder first. `_feedback/notes.json` can contain internal comments, so never zip or upload the folder.

## Notes

- Port per project: default 8092; pick another if it's taken (`netstat -ano | grep :8092`). An old server on the port will shadow the new one.
- Pins find their element again by selector, so a note whose element was deleted/renamed just stops showing a pin (it stays in the list; handle by `text`).
- It is a developer tool, not access control, and not for the client's own use. If a client needs to leave comments, use a hosted review tool on the live or staging site.
