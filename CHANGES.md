# Changes

## v1.5.0

**This is the last version you need to install by hand.** From now on the app updates itself.

- When there's a new version, the app says so a few seconds after it opens, and an **Update** chip appears in the status bar. Settings → About has **Check for updates** and **Update to X**. It checks again twice a day while it's open.
- **Update** shows the version, its size and what's new, and asks first. The download runs in the status bar with a bar, %, MB done of MB total, speed, time elapsed and time left, and **Stop**.
- The download is checked (exact size, GitHub's SHA-256 fingerprint, every file unzips, and it says the right version), then **Restart now** or **When I quit**. If an export is running, you can stop it or restart when it's done.
- The app closes properly (jobs stopped, everything saved), the new version goes in place of the `App` folder, and the app opens again. Your sets, settings, look and cache aren't touched. If anything goes wrong, the old version is put back and the app says why the next time it opens. After an update: "Updated to X".
- **Tether** can now update Batch Image Merger from your phone, and finds it by itself in **Found on this PC**.
- `"Batch Image Merger.exe" --quit` asks the open app to close properly (it opens nothing if the app isn't open).
- The release download is now `Batch-Image-Merger-vX.Y.Z-windows.zip`, holding `Batch Image Merger\App\`.

## v1.4.0

**Finding new pictures and folders by themselves**
- While the app is open, every set's folder is watched: new, changed and removed pictures show up on their own a moment after they settle. When the window comes back into focus, the tab you're on is checked again too.
- A folder you added with folders inside it ("From a parent…" or dragged in) is remembered: a new folder of pictures that appears inside it becomes a set in the same tab. Folders you took off the list by hand aren't added back.
- Adding a folder that's already a set checks it for new pictures straight away.

**Sets that can't make anything are taken off the list**
- A set whose folder is deleted or moved, or that has fewer than two pictures left, is taken off by itself (with a message and a line in the log). A folder on a drive that isn't connected is kept.
- Folders with only one picture aren't added.

**To do and Exported**
- The set list has two tabs: To do and Exported. Exported sets move to Exported; a set that changes after it's exported moves back to To do. The set you're on stays put until you move on.

**Exported pictures are never read back in**
- Everything the app saves is marked inside the file, and any file named like a set's export (also with " (2)" and so on) is skipped, so an export is never added to its own set, in any tab.

**Overlay**
- Choose which close-ups are in the merge: each layer has a tick box (and Leave out / Put back on right-click). Left-out close-ups stay lined up, ready to put back.
- The erase and restore brushes work like Photoshop's: Size, Hardness (how much of the brush is solid before the edge fades), Opacity (the most one stroke does) and Flow (how much each part of the stroke adds). The inner ring of the brush cursor shows the hardness.
- The Area tool erases or restores what you draw round, with a soft edge and opacity.
- The preview is exact: it uses the same mask code as the export, and a stroke paints into the real preview as you drag.
- Much faster editing: only the new stroke is worked out, not the whole layer again, and undo keeps only the overlay instead of the whole set.

**Freeform**
- Leave a picture out of a set: right-click it in the source pictures strip (click a left-out one to put it back).

## v1.3.0

The redesign, following the shared app standards.

**Look**
- New default look: Violet haze background with a Violet → Blue accent, Inter 13 px, compact 28 px controls. Midnight and Blue from before are still presets, and your saved themes came across.
- Our own title bar with the app name and the current screen, and pills that show running jobs on every screen. Merge / Freeform / Overlay stay as tabs, now with a count of sets not exported yet.
- A one-line heading on each tab, normal-case headings in the settings panel, and one outline icon set (no more emoji padlocks or ⇋ ▲ ▼ ⧉).
- The full Look screen (the palette button): every colour, accent gradients, bundled and added fonts, text size, corners, density, flat or glow buttons, outline and highlight, saved themes and theme files that move between your apps. The background glow and heading font are kept under Extras.
- The keyboard shortcuts popup (K) in the shared style, flowing into columns.
- The full-size viewer and Exact preview show the picture with nothing over it; details, zoom and previous / next are in a side panel.
- Sets that share a parent folder are grouped under it and can be folded away.
- Smaller empty states, a focus ring on whatever has the keyboard, and messages at the bottom right.

**How it works**
- One status bar for every job (exporting, finding subjects, lining up, checking folders, Exact preview, moving folders): a bar, %, time elapsed and time left, a stall warning after 20 s, and a finished message that stays with a next step.
- Exporting is a queue: pressing Export while one runs adds the sets to it. Pause finishes the current set and waits; Stop stops it straight away and empties the queue. Details shows each set as Done, Exporting, Queued or Failed. An unfinished export can be carried on after a restart.
- Nothing is ever overwritten: "Replace it" is gone, and exporting a set again keeps the earlier file and saves the new one as "(2)".
- Settings (S): app options, Storage (each place, its size, Open, Move…, Clear) and Reset one part at a time.
- The program now lives in an App folder, and the cache moves from C: to the Cache folder beside it (done once, with progress).
- A log you can open with L, also saved in the logs folder with the last few runs and any crash logs.
- Opening the app again brings the running window forward.
- Every dialog answers Enter and Esc, and its buttons say what they do.
- Safe mode after two unclean exits in a row (drawing with the graphics card off, with a button to turn it back on).
- Keys: 1 / 2 / 3 still switch tabs; Z is actual size (100%); L opens the log, so Freeform's split tool and Overlay's erase area moved to X; S opens Settings, so Overlay's Show mask moved to G; / and Ctrl+F jump to the set filter; Home / End go to the first / last set; + and − zoom.
- Built and released on GitHub; each version is a numbered release.
