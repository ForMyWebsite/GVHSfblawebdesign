# Concord Together

Preserve files that the user uploads or adds locally. Before editing, check the working tree and leave unrelated changes alone.

Keep media at its existing path. Do not delete, overwrite, rename, re-encode, or stage user-uploaded files unless the user asks for that specific change. In particular, support the existing `assets/home-banner.mp4` and the page folders under `assets/media/`. Stage only the files needed for the requested update.

Run the site locally with `python3 server.py --port 8080`. Use a private preview for shared event room testing. The [photo list](PHOTO-LIST.md) records the file names used by the site.
