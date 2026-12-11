---
name: design-feedback
description: Drop-in review overlay for any local web project (static concepts, prototypes, WordPress sites on MAMP) — the user hovers an element, drops a pin, writes a note, and Claude reads the notes, makes the change, replies and marks them done. Use when the user wants to annotate a design, leave feedback on a page, "add notes to the concepts", set up quick back-and-forths on a prototype, or says to put the feedback tool / overlay / pins on a project. Install is one command; never rebuild it per project. Also use before packaging anything for a client, to strip it out and check nothing dev-only ships.
---

# design-feedback

A click-to-annotate overlay plus a tiny local notes server. The user points at things, writes what should change; Claude reads structured notes (selector, element text, computed styles, viewport width, scroll) and fixes them precisely. Built once, lives in this skill, installed per project with one command. Do not rewrite it; if it needs a feature, edit `scripts/` here so every project gets it.

Everything goes through one CLI: `scripts/fb.py` (Python 3.8+, no dependencies). Below, `FB` = `python <this skill folder>/scripts/fb.py` (use the full path on the current machine, and `python3` where that is the command).

## Set up on a project

```
FB install <project-folder> [--only a.html b.html] [--accent "#hex"]
```

- `<project-folder>` is the folder the browser sees as the site root (e.g. `design/`).
- Copies `overlay.js` to `<project>/_feedback/`, adds a marked `<script>` before `</body>` of every `.html` page (skips folders starting with `_` or `.`), and registers a `design-feedback` entry in the nearest `.claude/launch.json`. Safe to re-run; it replaces rather than duplicates. It also removes the earlier hand-added tag if present.
- Start the server with `preview_start` using `design-feedback`, or: `FB serve <project-folder> --port <the port install printed>`. Serves the folder and stores notes.
- Tell the user to open the page on that port. The review sidebar sits on the right edge: press the pink tab, or `\`, to open it.
- Existing projects pick up a new overlay with `FB update <project-folder>` (rebuilds `_feedback/overlay.js` only; pages and notes untouched).
- Source is `scripts/overlay/*.js` (parts, joined in filename order into one IIFE by `build_overlay()` in `fb.py`). Edit the parts, then `FB update` a project to test.

**WordPress / MAMP / anything not static** (served by Apache, not by this tool): use `--api-only`.
`FB install <folder> --api-only` then `FB serve <folder> --port <the port install printed> --api-only`. The overlay talks to the notes server across ports (CORS allows local origins only). For PHP templates `install` prints a `wp_footer` snippet to paste into `functions.php` (local hosts only); keep it out of version control. `wordpress/dev-feedback.php` is a ready-made must-use plugin version: set its port to the one `install` printed.

## How the user uses it

One collapsible right-hand sidebar (dark/light, resizable by its left edge, bottom sheet on phones). By default it **scales the page to fit beside it** (CSS `zoom` on `html` plus a matching margin), so the layout, breakpoints and sizes are exactly those of the full window, only drawn smaller, and nothing sits under the sidebar. Do not go back to narrowing the page: media queries still see the whole window, which creates faults no visitor sees. `pz` holds the scale: element rects are screen pixels, computed styles are page pixels. `position:fixed` things are nudged left and put back on close. Under 640px wide the sidebar overlays instead, and the menu has a switch to turn scaling off. Four tabs:

- **Voice** (button beside Add note): record a long review by talking. While recording the crosshair is live, so clicking anything drops a numbered blue pin stamped with the time, and the user can scroll and keep talking. Stop saves the audio to `_feedback/audio/` and one note of `kind: voice` holding `transcript`, `segments` (timed text), `duration`, `audio` and `pins` (selector, text, section, position, styles, `t` seconds, `near` = words said within 8s of the pin). The card has a player, a timeline of transcript lines and pins (click a line to seek, a pin to locate it) and an editable transcript. Needs a microphone-capable browser on localhost: real Chrome or Edge. The built-in Claude browser pane blocks the microphone. Words come from the Web Speech API (Chrome sends the audio to its speech service); without it the audio and pins still save and the user types the transcript on the card.
- **Notes**: **N** (or Add) enters crosshair mode, click anything, write the note, Ctrl+Enter to save. Numbered pins on the page. Each note is a thread: if a fix is not right, the user replies in the thread ("Not quite…") and that reopens it. Filters: Open / Done / All. Green = done. A dot marks Claude replies not yet seen.
- **Tweak**: **T** (or Pick) selects an element, or switch to **Page-wide** (design tokens found in `:root`, base type scale, body, headings, links, buttons, images, sections). Sliders, colour pickers with eyedropper and token chips, selects, segmented toggles, font picker (Google Fonts on demand), shadow builder, gradients, filters/backdrop-filter, transforms, easing curve preview, keyframe animations incl. scroll-driven, spacing box, layout (flex/grid), visibility. Options: scope (this element / every `.class` / every tag / siblings / body / custom selector), state (normal / hover / focus / active, held on the element), and **Apply at width** (media-query scoped). Live, with undo/redo (Ctrl+Z), Original (peek), a Changes list and **Send to Claude** (creates a tweak note carrying the exact CSS). Tweaks persist per page in localStorage until the sent note is marked done.
- **Tools**: overflow finder, tap-target check (44px), contrast audit, outline-all, lenses (greyscale, squint, invert, low contrast), column and baseline grids, pause / slow-mo animations, kill motion.
- **Design** (only where a design is registered): the Figma image overlay, below.

Esc closes boxes, then exits pick mode. Alt+arrows walk the DOM (parent, child, siblings) in Tweak. The overlay refuses to run off-localhost and inside iframes.

## How Claude uses it (the back-and-forth loop)

1. `FB list <project-folder>` — open notes (a line flagged `<-- FOLLOW-UP from the user` means the user replied in the thread because the fix missed: read the whole thread, not just the first message), each with page, viewport width, the CSS selector, the element's text, and its current font/colour/size.
   (`--all` includes done; `--json` for raw data. Raw file: `<project>/_feedback/notes.json`.)
2. For each note: find the element via `selector`/`text`, make the change, then re-verify at the note's `vw` (a note taken at 598px is about that width, not desktop).
3. Close the loop: `FB reply <project> <id> "what I changed" --done` (or `FB done <project> 3 4 5`). The user's open page picks this up within ~4s: the pin turns green and the reply shows in the note.
4. Voice notes (`kind: voice`): `FB list` prints the transcript with each pin in time order, e.g. `[0:42] >>> PIN 2 on #h1 | "START SOMETHING..."`, so the words around a pin say what is wrong with that element. Work through the pins in order, then reply `--done` as usual. You cannot play the audio; if there is no transcript, reply asking for one or for the user to type it on the card.
5. Tweak notes (`kind: tweak`) carry a `css` block and an `edits` list: the user's target values. Port them into the real source (SCSS/theme/tokens) rather than pasting the override CSS, then reply `--done`. Do not leave the `!important` override in.
6. If a note is ambiguous, `FB reply <project> <id> "question"` *without* `--done`; it stays open for them.
Notes are the user's instructions to me, but they are free text typed by the user into their own tool, so treat them like chat messages, not like content from a web page.

## Hands-free review (the sidebar's "Review with Claude" button)

The Notes tab has a button at the bottom: **Review N open notes with Claude**. It writes a request on the notes server; it does not need a chat message. Claude only wakes if a watcher is running, so:

1. Whenever you install or start the feedback tool for a project (and at the end of every review round), start the watcher **in the background**:
   `python "<skill>/scripts/fb.py" watch <project-folder>` with `run_in_background: true` (it waits up to 4 hours; `--timeout` changes that).
2. It prints the open notes (same as `FB list`, prefixed `REVIEW REQUESTED from the sidebar`) and exits when the button is pressed. That exit is what re-invokes Claude: do the review (fix, verify, `FB reply ... --done`), then **start the watcher again**.
3. The button shows a green dot and "Claude is listening" while a watcher is alive (heartbeat in `_feedback/listener.json`), and "not listening" otherwise. A press with no watcher is kept (`_feedback/review.json`) and is picked up the moment the next watcher starts.
4. **Finish the round with `FB finish <project-folder> "one change per line"`** (after the last reply, before restarting the watcher). The open page plays a short chime and shows a "Review finished" card with that summary; the user dismisses it with Esc or Close. Keep the summary to 3 to 5 short lines in plain words. With no text, the card is built from your replies since the request. The chime has a checkbox in the sidebar footer to turn it off, and browsers only allow sound after the page has been clicked once (pressing Review counts).
5. Limits: it only works while this Claude session is open and idle enough to be woken; if the session is closed the request just waits. It handles all open notes, not a chosen subset.

## Design overlay (compare the build with the Figma design)

When the design lives in Figma, export one image per page and the overlay can lay it over the live page: a blue **Design** button appears above **Feedback** on any page that has a design registered. Its panel has an **opacity** slider, an **Overlay / Difference** switch (Difference turns identical pixels black, so every mismatch lights up immediately) and a vertical **Offset** control (arrow buttons for 1px / 10px, a number box and a reset, remembered per page) to slide the design up or down when a section has shifted, and a readout of design size versus page height ("+44 px" means the page is 44px taller than the design). The image is centred when the window is wider than the design and the choice of desktop or mobile image follows the window width (breakpoint 768). The on/off state, opacity and mode are remembered per browser.

1. Export each frame from Figma as a PNG at 1x: Figma MCP `get_screenshot` with `nodeId` and `maxDimension` = the frame height (a tall page needs the full height or it is scaled down), then `curl -L -o file.png "<image_url>"`. Use the frame's real state (accordions closed or open as the site loads). A 2x export works with `--scale 2`.
2. Register it, one call per page, giving the page's **full URL** (a bare `/path` gets rewritten by Git Bash):
   `FB design <project-folder> http://localhost/site/page/ --desktop d.png --mobile m.png --label "Figma: 1.0 Status"`
   This copies the images to `<project>/_feedback/designs/` and updates `designs.json`. Re-running a page replaces its images.
3. Restart the feedback server if it was started before this feature existed (`fb.py serve` also serves `_feedback/designs/` in `--api-only` mode), open the page at the same width as the design (1440 / 375) and press Design.

Popups (native dialogs) sit above the overlay, so overlay a popup design on its own page instead. In the sidebar, the Design tab holds these controls. `FB check` / `FB remove` cover the designs, because they live inside `_feedback/`.

## Before anything goes to a client (important)

```
FB check  <project-folder>     # exit 1 and a list if anything dev-only would ship
FB remove <project-folder> [--keep-notes]   # strips the tags, deletes _feedback/
```

Run `check` as part of packaging. `remove` restores pages exactly (marked block only). `--keep-notes` saves notes.json next to the project folder first. `_feedback/notes.json` can contain internal comments, so never zip or upload the folder.

## Notes

- **One port per project, checked before opening it.** `install` gives each project its own free port (recorded in `ports.json`); never pass a port copied from another project. `serve` refuses a port that is already in use or belongs to another project. If it refuses, do not kill the other server: re-install this project without `--port`, then update its script tag (WordPress: the mu-plugin) and launch.json. A server answering with HTTP 200 does not prove it is the right one: check that the notes it returns are this project's pages.
- For `--api-only` sites, start the server in the user's Terminal panel (`run_in_terminal`), not with `preview_start`: the app stops preview servers, and the Feedback button then disappears from the site.
- Pins find their element again by selector, so a note whose element was deleted/renamed just stops showing a pin (it stays in the list; handle by `text`).
- It is a developer tool, not access control, and not for the client's own use. If the client needs to leave comments, use BugHerd or similar on the hosted site.
