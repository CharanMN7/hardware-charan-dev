# Projects

One Markdown file per project: `content/projects/<slug>.md`. The file name is the
address (`/projects/<slug>`), so keep it short and lowercase, with hyphens:
`breadboard-flip-camera.md`.

Every idea on the Checklist (`src/data/checklist.ts`) already has a page: until
its file exists, Projects shows it under "On the way" as a skeleton of the page
to come. Name the file after the idea's `slug` and the skeleton becomes the
real page; the Checklist's arrow keeps pointing at it.

The Projects app shows each one with a big photo on top (switchable to its 3D
model when it has one), then two tabs: **How to** (the video first, then the
body of the file) and **Gallery** (the photos, with their descriptions).

```md
---
title: Breadboard Flip Camera
summary: One line on what it is. It's on the card and in search results.
date: 2027-01-12          # when it was finished (or started, while still building)
status: done              # done, or building
hero:                     # the big photo on top
  photo: 3f9c1a7e2b       # a photo library id, from npm run photos -- list
  alt: The camera standing on the desk, screen facing out
model: breadboard-flip-camera   # optional: a 3D model in src/site/models/files
video: https://www.youtube.com/watch?v=XXXXXXXXXXX   # optional: shown first in How to
parts: [esp32-s3-cam, breadboards]   # optional: Parts Cabinet ids, shown as links
gallery:                  # optional: the Gallery tab
  - photo: 9b2e44d01c
    alt: First selfie taken with it
  - src: https://example.com/picture.jpg   # any image URL works too
    alt: The two breadboards taped together
---

## What you need

…

## Step 1: wire the camera

…
```

The build stops with the file's name if something is missing or wrong: no title,
summary or date, a photo without `alt`, a part id that isn't in the cabinet, a
model that isn't in `src/site/models/files`, a video link that isn't YouTube.

## Photos

Photos go in the photo library (R2, photos.charan.dev), the same one the Gallery
uses. Add them for this site only, in an album named after the project:

```bash
npm run photos -- add ~/Pictures/flip-camera --site hardware --album "Breadboard Flip Camera"
```

```bash
npm run photos -- list
```

`list` prints each photo's id: use it as `photo:` above. They also show in the
Gallery app, in that album. Circuit diagrams and screenshots can go in the
library the same way, then into the How-to as normal Markdown images:
`![The wiring](https://photos.charan.dev/<id>/1200.webp)`.

## 3D models

A take-apart model from Blender (a GLB with its `.studio.json` beside it) goes in
with:

```bash
npm run model -- add ~/Downloads/flip_camera/Flip_Camera.glb --id breadboard-flip-camera
```

That compresses it (meshopt geometry, WebP textures, about a quarter of the size)
into `src/site/models/files/`. Then name it in `model:`.
