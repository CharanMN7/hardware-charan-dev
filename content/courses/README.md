# Courses

Each course is one self-contained HTML file in this folder. The file name is its address: `oled-course.html` is `/courses/oled-course`. Courses are sorted by title.

To add a course, save its `.html` here and push. Nothing else to edit.

## What the Courses app reads

- **Title**: `<title>Name — subtitle</title>`. The part before the dash names the course; the rest is its subtitle.
- **Word mark and tagline**: `<h1 class="brand">` and `<p class="tagline">` in the masthead.
- **Accent**: `--accent: #…` in `:root`, used for the course's cover.
- **Lessons**: every element with a `data-title` inside `<main>`, in order. The sidebar lists them by that title.

## So the app can move between lessons and restyle the course

Follow the shape of the existing files:

- Lessons are `<section class="sec" data-title="…">` (or `class="lesson"`); the one showing has the class `on`.
- The course builds a `.nav-list` of `.nav-btn` buttons, one per lesson, and clicking one shows that lesson. The app clicks these buttons, and watches the `on` class to follow along.
- Colours come from `--paper`, `--panel`, `--ink`, `--soft`, `--rule`, `--accent`, `--warn` and `--go`. The desktop style maps these onto the theme's colours.
- Known blocks get the desktop look: `.eyebrow`, `.lede`, `.note` (`.warn`, `.go`), `.rx` (one-resource card), `.unlock`, `.hook`, `.ledger`, `.opt` and `.tag`, `.bench` with `.tabs` and `.code`, `.weights`, tables, `.btn` and `.pager`. Anything else keeps its own styles, recoloured through the variables.

A course that doesn't follow this still opens and works as written; the sidebar just can't jump between its lessons.

The desktop style is `src/os/apps/courses/skin.css`; the script that applies it is `src/os/apps/courses/bridge.ts`.
