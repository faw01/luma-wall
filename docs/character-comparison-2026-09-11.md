# Grok Bot character comparison, 11 September 2026

This records the earlier neutral-face implementation. The current sticker-only catalogue and calm directional motion are documented in [character-motion-2026-09-11.md](character-motion-2026-09-11.md).

The installed Mac app is Grok Bot 0.47.0. Its rendered characters and bundled geometry are the visual reference for this change. The local 0.18 reconstruction remains the reference for persona hashing. Its simplified onboarding renderer is not an exact account of the installed app's blinking.

| Before | After | Reason |
| --- | --- | --- |
| Thumbnail artwork with different eye positions for each pose | The installed app's eight body paths, neutral eye contours and per-shape face projections | Matches the bots visible in the app |
| The entire pair snaps to 2/7 height for 130 ms | Each eye closes about its own centre through a critically damped spring | Preserves the eye centres and tilt while closing |
| Idle blinks every 2.8–6.8 seconds | Idle blinks every 6–14 seconds, with a 14% double-blink chance | Uses the installed app's timing |
| Black painted eyes | Transparent eye holes | Preserves the artwork when bots overlap |
| Shared idle gaze and larger upward bob | Independent glances and quieter sway and breathing | Keeps idle motion subtle; arrivals still draw everyone's gaze |

## Source and reproduction

The app's `dist/renderer/assets/index-C57MhV1e.js` contains the body catalogue, eye contours, fitting transforms and blink scheduler. `scripts/reference/grok-bot.json` retains only the eight required shapes, their neutral eye rings and fitting matrices, with the app version and renderer SHA-256. It does not include the full application bundle.

Run `node scripts/generate-bot-shapes.mjs` to rebuild `src/board/shapes.generated.ts`. Coordinates are uniformly normalized to a longest body extent of two units. Each eye retains its own local contour and face projection, so blinking happens before projection rather than flattening an already tilted outline.

The native blink targets are 0.05 at 0 ms, 1.08 at 150 ms and 1 at 300 ms. The optional second blink targets 0.05 at 370 ms and 1 at 480 ms. The native spring uses angular frequency 26 and damping ratio 1; the wall uses the equivalent mass 1, stiffness 676 and damping 52. Motion's spring solver may produce small frame-level differences from the app's numerical integrator. The first blink is staggered per actor; subsequent gaps use the app's idle range. Existing scene and welcome entrance springs remain unchanged.

The wall preserves its production colour palette. It adopts the app's neutral pose and blink behaviour without importing the full emotion, orbit or particle engine. Idle body motion is an adaptation of the app's small translation, sway and vertical breathing.

## Other GitHub references

Searched public repositories and code using GitHub CLI.

- [elie222/rakazo](https://github.com/elie222/rakazo), particularly [avatar-motion.ts](https://github.com/elie222/rakazo/blob/main/packages/core/src/avatar-motion.ts), has per-shape working choreography and coordinated eye offsets.
- [milind-soni/OpenMausBot](https://github.com/milind-soni/OpenMausBot), particularly [CursorAvatar.tsx](https://github.com/milind-soni/OpenMausBot/blob/main/src/components/CursorAvatar.tsx), has a state-driven face engine, body motion and a silhouette catalogue. It is a separate interpretation.
- [b-nnett/grok-bot-0.18-reconstructed](https://github.com/b-nnett/grok-bot-0.18-reconstructed) supplies the local reconstruction consulted here.
- [ChHsiching/grok-bot-0.18-original](https://github.com/ChHsiching/grok-bot-0.18-original) explicitly excludes the frontend renderer, so it does not supply the missing blink implementation.

## Verification

- All 43 tests passed, including new blink timing, double-blink, stagger and cleanup cases, plus existing scene-boundary tests.
- Type checking and the production build passed.
- The in-app Browser displayed all eight shapes across the huddle, quartet and duo compositions at 1280×720.
- Sampling 1,000 sets of rendered eyelid attributes over 5.45 seconds observed openness from 0.139 to 1.018, including intermediate closure frames. Both eyes retained matching openness throughout. Native SVG transforms avoid Motion's automatic SVG transform-origin override.
- Demo arrivals displayed the welcome bot, dimmed the stage, advanced the count and retained unique SVG mask IDs.
- Reduced-motion and hidden-page handling reset the eyes and stop the schedule in code. Changing the OS reduced-motion setting was not part of this verification.

The handoff's earlier statement that Grok Bot never blinks on a timer describes the simplified reconstruction, not the installed app. Changes remain uncommitted.
