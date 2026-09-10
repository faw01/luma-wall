# Door board

The projector page fills the screen with a cast of vector Grok Bots on a black stage, a `Checked in` counter top-right, and a status line that starts at `waiting for the first guest`. A check-in shows a welcome card (`.welcome`) with the guest's bot and first name for about four seconds.

## Sub-features

- `board-waiting` shows `000/100` and `> waiting for the first guest` on a live empty ledger.
- `board-demo` plays named check-ins from `/?demo=1` without calling Luma.
- `board-keys` opens help with `?` and advances a demo guest with `Space`.

## How to get to it (user POV)

- Open `/` on the door laptop.
- Open `/?demo=1` to start demo immediately.
- Press `D` on `/` to switch into demo.
- Add `scene=<id>` (ids in `src/board/scenes.ts`, e.g. `huddle`) to select the opening composition. The slideshow continues after 14 seconds.

## Driving it with the browser

Preconditions:

- The app is healthy. `doctor.sh` passed.
- For `board-waiting`, the ledger is empty (`checkedIn` is `0`).

- **Waiting state.** Open `/`. The count node `[aria-label="Check-in count"]` reads `000/100`. `[role="status"]` contains `waiting for the first guest`. `main.board` has `data-mode="live"`.
- **Demo URL.** Open `/?demo=1`. `main.board` has `data-mode="demo"`. Wait until the status line contains `just checked in`. The count is no longer `000/100`.
- **Manual demo step.** Press `R` to reset, then `Space`. The first guest is `faw`, the status reads `faw just checked in`, and `.welcome-name` shows `faw` while the card is up.
- **Help.** Press `?`. `[aria-label="Keyboard shortcuts"]` lists `D`, `Space`, `R`, and `F`.
- **Proof.** Screenshot `/` and `/?demo=1` after the first demo guest. Keep the ARIA text of the count and status with the screenshot.

## Gotchas

- Demo state lives in the browser. Reloading `/?demo=1` starts from zero again.
- Live `/` ignores `R` and `Space`. Those keys only change demo mode.
- The cast is decorative SVG (`.stage`, `aria-hidden`). Read the HUD nodes, not the stage.
- The counter rolls one digit at a time (about 350 ms). Wait 400 ms after a key press before reading the count. Demo advances every 5.2 s on its own.
