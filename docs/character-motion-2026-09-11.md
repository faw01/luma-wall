# Directional eyes and expressions

The wall uses only the eight shapes confirmed in the event sticker sheet and the 0.18 reconstruction: circle/blob, pebble, squircle, pill/tablet, triangle/wedge, hexagon, cloud and teardrop. The generator explicitly selects these eight. The ten additional installed-app shapes were removed at the user's request, including from guest personas.

The installed renderer's `Fo` catalogue and `Xc` eye arrays were extracted from the already-inspected local app bundle. `scripts/reference/grok-bot.json` contains only character geometry, with the bundle version and SHA-256. `node scripts/generate-bot-shapes.mjs` reproduces the generated TypeScript catalogue. No application services or application runtime are imported.

All 25 original eye pairs remain available. Ambient choreography uses six restrained native expressions, holding the same expression through several glances. Equal 48-point contours interpolate smoothly, including transitions interrupted by a new pose. Eyes are opaque black paths so overlapping bodies do not show through them.

The face projection adapts the renderer's `hF` rotation and `lOe` tangent-plane math. The source artwork contains pre-positioned gaze offsets. Those are centered before adding the wall's independent camera turn, avoiding compounded offsets that would push eyes against the silhouette. Horizontal turns reach 28 degrees, vertical turns 22 degrees; perspective changes each eye independently. Eye contours are fitted inside the actual body boundary after projection. Blinks close in the eye's local frame before projection.

Native blink timing remains: 6–14-second idle gaps, 150 ms reopening with a small overshoot, and a 14% double-blink chance. Each actor rests for 8–14 seconds, makes a gentle 1.8–3-second glance, then returns to rest. Gaze amplitude stays below 0.45 in either direction. Timing is independent per bot; ambient bots still attend to an arrival card.

Scenes hold for 14 seconds, with a large solo slide for every sticker shape plus organic groups. The huddle's top pair sits lower, nearer the other three bots. The sticker composition is staggered with varied sizes, without parallel rows. Portrait layouts preserve that arrangement below the text; solo bots fill most of the available stage. Scene links select the opening slide and continue the slideshow. Subsequent loops rotate colors within the existing production palette.

The screenshot's embedded display ICC profile must be converted to sRGB before comparing colours. The large flat regions match the existing production palette, with minor screenshot rounding in blue and red. The production palette remains unchanged.

Motion values and a single per-bot frame callback update native SVG path attributes; there is no per-frame React state. Unchanged frames skip geometry and DOM writes. Hidden tabs suspend drawing and personality timers. Reduced-motion preferences disable wandering, blinking and body animation. Character sizes also fit narrow browser panes while retaining the projector proportions at 16:9.

Verification: 76 tests passed, including the exact eight-body catalogue, every eye pose at five directions and two blink states, silhouette containment, morph continuity, mostly-resting motion, slideshow colors, and portrait positions. TypeScript passed. Browser checks cover the huddle, solo focus, automatic scene advancement and responsive layouts.
