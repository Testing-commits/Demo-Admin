# Tour Studio guided tours

## Screenshot Tour Studio

### Animation tab

Open a draft, choose **Animation**, then **Create from steps**. The animation starts as a linear list of the current tour steps. Reorder scenes by dragging or using **Move scene up/down**, add a scene from any step, duplicate a scene to repeat it, or remove scenes. Interactive branch links do not automatically choose a movie path. Reordering the tour later preserves the saved movie order; **Rebuild from steps** deliberately replaces scene order, timing and camera overrides while keeping output settings.

Use **Play**, **Pause**, **Restart**, the time slider, and the thumbnail timeline to review the movie. Movement is computed from timeline time, so seeking produces the same camera, cursor, click and highlight positions as playback. The camera follows a gently curved cursor path with a small delay, pans and zooms around the target, and crossfades when the screenshot changes. Targets near edges remain within camera bounds. A step without a target starts as a full-frame shot; set a manual cursor destination to direct its movement.

When a scene changes screenshots, it automatically adds a 0.9-second handoff: the previous picture eases back to its full-image overview for 450 ms, the two overview pictures blend for 300 ms, and the new picture settles for 150 ms before its cursor and focus movement begin. Old cursor/highlight accents and captions fade away during zoom-out; the new guide appears after settling. Scenes on the same screenshot continue directly between their targets. Scene totals and downloads include the added interval, while the saved scene duration, cursor travel time and popup reading time stay intact. Reordering or replacing scenes recomputes the handoffs automatically. Reduced motion uses immediate still-image cuts with the same timeline timing. Differently cropped screenshots and transparent PNGs blend against the video background without leaving the outgoing picture visible in their letterboxing.

In **Settings**, choose landscape, portrait or square output at 24 or 30 fps. New animations use **Match screenshots** to fit the largest source image at its original resolution in the selected aspect ratio. Fixed output sizes include 720p, 1080p and 2160p. The preview also uses the display's pixel density. **Default camera zoom** applies across the animation. Adjust **Camera zoom** in a scene to override it, or choose **Use animation zoom** to restore the default. **Cursor style** offers Arrow, Hand, Dot and Crosshair. Each scene has duration, cursor travel time, zoom, automatic or manual camera focus, automatic or manual cursor destination, and an optional simulated click. Source screenshots, edited image versions, target coordinates, text formatting and highlight effects are reused. **Edit source step** returns to the tour editor. Deleted source steps are flagged and can be replaced without discarding other scene settings.

**Show instructions** adds formatted captions below the screenshot so camera zoom does not scale their text. If the caption is too long for a readable video frame, shorten the source instruction or turn captions off. **Reduced motion** replaces camera/cursor travel and animated accents with still positions and cuts. Preview and video use the selected preset; standalone HTML also honors the viewer's system preference. **Full-Screen Preview** expands the player. **Video only (hide playback controls)** removes the transport controls and starts playback when the exported HTML opens. Click the picture or focus it and press Space to pause or play. Interactive details still wait for Resume. Hiding the browser tab pauses playback.

In **Tour editor**, each step has its own **Step playback zoom**, **Show details after click**, pop-up width and placement. With click details enabled, clicking the highlight reveals that step's instructions. New animation scenes follow their source step's click-detail setting until overridden.

For a scene with a simulated click and a target or manual cursor destination, enable **Show details after click** in **Selected scene**. After the cursor arrives and clicks, a popup appears beside the target and the camera, cursor and accents freeze. In the preview and downloaded HTML, choose **Resume** to continue; Close or Escape dismisses the details and keeps playback paused. Scrubbing into the popup also lets you read it. Restarting replays its click and pause.

The popup uses its source step's title, instruction, formatting, colors and placement. Turn off **Use source step text** to write a separate **Detail title** and **Detail text**, with the existing bold/italic/underline/strikethrough tools. **Video reading time** adds 0.5–30 seconds to that scene: MP4 and WebM show the details for that time, then continue automatically. A video file cannot contain an interactive Resume button; share the animation HTML for viewer-controlled reading. Overlong text is flagged before export so a video frame never silently truncates it. Existing scenes keep click details off until enabled.

**Popup position** overrides placement for this animation scene without changing the source tour. Choose **Use source step**, **Auto near target**, a side of the target, the frame center, or a position along the top or bottom edge. Set **Popup width** to Compact, Standard or Wide, or inherit the step width. Near-button choices fall back to another side if space is limited; fixed frame positions stay in the selected corner or center across camera movement. **Preview popup in video** pauses on the exact exported video frame, including its size, placement and backdrop. Position changes update that frame immediately. Resume returns to interactive playback. The interactive popup remains readable on small screens and stays within the player.

**Show backdrop behind popup** dims the background while leaving the clicked button clear. This spotlight is painted into the same canvas in preview, MP4, WebM and standalone HTML; it disappears when the reading hold ends. Turn it off independently for any scene. Older enabled click popups use the backdrop by default, and existing popup positions continue to follow their source steps until overridden.

**Export video** offers MP4 (AVC/H.264) and WebM (VP9/VP8) when the browser can encode the selected size and frame rate. Export renders frames at exact timeline timestamps using WebCodecs and the pinned Mediabunny dependency; it does not record the screen in real time or request screen/microphone access. Progress and **Cancel export** remain available. Editing or moving through the preview does not alter an export already using its own snapshot. Leaving the Animation tab cancels an active export.

**Download animation HTML** produces a single file with the renderer and referenced screenshots embedded once. It supports offline Play/Pause/Restart, scrubbing and reduced motion. JavaScript is required for this animation player; the separate interactive tour export retains native-link playback with scripts disabled. When video encoding is unavailable, animation HTML remains available. Export errors preserve the draft and allow retry.

Animation settings are an optional section of the same IndexedDB project and use the existing autosave/revision checks. Existing tour drafts do not need migration. Images stay local until included in a downloaded file. The encoder is loaded only when working in the Animation tab; it is not included in animation HTML files. Mediabunny 1.66.4 is distributed under MPL-2.0; its package includes the license and source links.

The generated [sample animation video](HelloLeads-Animation.mp4) and [standalone animation player](HelloLeads-Animation.html) are created by the production UI from all six sample steps. Video export was verified in Microsoft Edge, including 720p MP4/WebM and portrait 1080p at 24 fps. Other browser engines remain unverified.

The [click-details HTML example](HelloLeads-Animation-Details.html) pauses at the first two clicks for Resume. Its [matching video](HelloLeads-Animation-Details.mp4) uses three-second reading holds instead. Both include all six scenes and were generated through the production editor.

Run `npm run dev` from the repository root and open [the editor](http://127.0.0.1:5174/admin.html). The editor also supports Wi-Fi HTTP addresses using the [local-network sharing options](../README.md#share-with-people-on-the-same-wi-fi). Video encoding requires localhost or trusted HTTPS; tour editing and HTML downloads work over LAN HTTP. The downloaded tour works directly from disk.

1. Choose **New tour** or **Edit sample tour**. The sample contains six steps using four original 1440 × 900 screenshots.
2. Add a step and upload PNG, JPEG or WebP screenshots. Dragging files onto the canvas also uploads them. Successful files are kept when another file fails. Equal filenames receive separate IDs.
3. Use **Draw rectangle**, **Place point**, or **Select / move**. **Snap to buttons and existing highlights** aligns a roughly drawn rectangle with nearby screenshot button edges or another highlight on the same image. Turn it off, or hold Alt while drawing, to place a rectangle freely. Drag a corner to resize a rectangle. Escape cancels a drag. Focus the canvas and use arrows to move by one source pixel, or Shift+Arrow for ten. Percent fields provide the same controls without dragging.
4. In **Properties**, edit visitor-facing instructions, image descriptions, popup type, placement, four colors, and radius. Select text in the pop-up title or instruction, then choose **Bold**, **Italic**, **Underline**, **Strikethrough**, or **Clear formatting**. Ctrl+B, Ctrl+I and Ctrl+U also work (Command on macOS). Formatting appears in the canvas and the formatted preview beneath the field, survives saving and duplication, and carries through to preview and HTML downloads. A tooltip has an arrow, a card has none, and a dialog is centered. Long text scrolls within the popup. **Reset style** restores the sample palette.
5. Map the Next button and highlight independently to sequence, a named step, or Finish. The highlight can follow the Next button. Select a destination by name or expand **Choose a step visually** for screenshot thumbnails. Reorder by dragging or **Move up/down**; explicit links remain attached to stable step IDs. **Set as start** survives reordering.
6. **Duplicate** shares the source image but creates a new step ID. Deleting a linked step offers redirection before applying the removal. Cancel preserves every link. Removing an image used by steps requires a replacement. Replacing images preserves coordinates and prompts a target review.
7. Use **Preview** for the whole tour or **Preview from here** for the selected step, with desktop, tablet and phone frame sizes. Preview uses the same document renderer as export. **End preview** returns focus to the editor.
8. Choose **Download HTML** and share the resulting file. It contains each referenced image once, unchanged, plus the viewer. No server, app installation, login, or network is required. Screenshots are visible to everyone receiving the export; use shareable data.

On narrow screens, **Steps**, **Canvas**, and **Properties** switch between accessible panels. The title, save status, Preview and Download remain available.

### Edit a screenshot

Select a step, then choose **Edit screenshot** above the canvas. Drag a crop in either direction, resize its corner handles, use **Move crop**, or set its X/Y/width/height percentages. **Rotate left/right**, **Flip horizontal/vertical**, and the **Brightness** and **Contrast** sliders update the result preview. Crop coordinates refer to the original image; rotation and flips apply afterward. **Reset edits** restores the full image and neutral settings. Cancel keeps the current screenshot unchanged.

**Save edited copy** creates a PNG and selects it for this step. The original image stays in the library and other steps using it retain their original image. The target follows cropping, rotation and flips, with a review prompt afterward. A rectangle partly outside the crop is clipped; a target entirely outside is removed and must be redrawn before exporting a tooltip or card. Original screenshots retain their original bytes; the edited copy contains the changes visible in the result preview. Edited images and references autosave together.

Snapping looks for four continuous nearby edges, so flat rectangular controls work best. Busy or heavily rounded areas can still be drawn manually. Image-edge analysis is skipped above 16 megapixels to limit memory use; matching existing highlights remains available.

### Subtle highlight effects

In **Properties → Highlight effect**, choose **Subtle sparkles**, **Subtle stars**, **Subtle rings**, or **None**. Three small accents sit around the target in its highlight color, drifting gently over 3.8 seconds. They do not intercept clicks or change the target location. Effects are saved per step and included in preview and the standalone HTML, even with JavaScript disabled. With reduced motion enabled, the accents remain still. Hide instructions also hides the target and its accents.

### Local drafts and recovery

Drafts live in this browser profile and this origin in the IndexedDB database **`helloleads-tour-studio`**. The `projects` store holds metadata and revisions. The `assets` store holds original image Blobs keyed by project and asset ID. Another browser, another localhost port, private mode, or cleared site data has a different draft library. Export a copy before clearing browser data.

The existing database name is retained for compatibility, so changing the product name to Tour Studio does not reset saved drafts. The source folder, sample filenames, and legacy live-tour JavaScript APIs also keep their existing paths and identifiers.

Edits autosave after a short debounce; drag changes commit on pointer-up. The status becomes **Saved** only after the transaction completes. Project references and image additions/removals are saved in one transaction. Writes are serialized, and revision checks detect other-tab changes.

If storage fails, the current in-memory draft remains usable for preview and download. **Retry save** retries the current edit. **Save as a new draft** preserves a conflicting tab's version under a fresh ID; **Reload saved draft** discards that tab's in-memory edits and opens the saved version. Unknown schema versions show an error and remain in IndexedDB. Pending uploads must finish before switching drafts or exporting. Closing a tab with unsaved edits may lose them; an unload-time asynchronous save is not guaranteed.

### Playback and validation

Back retraces actual visited steps, including branches and repeat visits. Browser Back/Forward and direct step fragments stay synchronized. Restart clears visit history and opens the configured start. Hide/Show instructions and arrow shortcuts support keyboard use. At the default zoom, the full screenshot fits the viewport.

Exports use native fragment hyperlinks. With scripts disabled, Next, highlights, Finish and Restart still work; the tour Back link leads to the preceding step in the ordered sequence. The browser's own Back action retains the actual navigation path. History API writes are optional and do not gate advancing. Motion runs for 180 ms, cancels on new navigation, and becomes immediate under reduced-motion preferences or missing animation support.

Full preview and export block incomplete content, missing or unreadable referenced images, invalid geometry/styles/destinations, duplicate IDs, invalid start steps, and reachable groups with no path to Finish. A loop with an exit is valid. Unreachable steps, low text contrast and replacement-image reviews warn without blocking. Click an issue to select the relevant step. Incomplete drafts still autosave.

The renderer escapes authored text and maps arbitrary IDs to safe fragments. Text formatting is stored as optional validated ranges alongside the original text, preserving older drafts and literal HTML-like text. Only the supported formatting tags are generated; authored HTML is never executed. Existing sample fragments, including `#search-leads`, remain supported. Export uses only referenced screenshots and includes no editor tools or draft history.

On step changes, popup placement uses the highlight's destination geometry. Its animated intermediate position cannot leave the next popup anchored to the previous step, and repositioning needs no cursor movement.

### Build and checks

Both [the public entry](index.html) and [the admin entry](admin.html) are production build inputs, with relative asset paths. Serve `dist/` after building; opening the editor HTML directly from disk is unsupported.

```powershell
npm test
npm run build
node helloleads-demo/build-standalone.mjs
node helloleads-demo/check-browser.mjs http://127.0.0.1:5174/
node helloleads-demo/check-admin.mjs http://127.0.0.1:5174/
node helloleads-demo/check-text-and-position.mjs http://127.0.0.1:5174/
node helloleads-demo/check-image-tools.mjs http://127.0.0.1:5174/
node helloleads-demo/check-animation.mjs http://127.0.0.1:5174/
node helloleads-demo/check-animation-popups.mjs http://127.0.0.1:5174/
node helloleads-demo/check-animation-appearance.mjs http://127.0.0.1:5174/
node helloleads-demo/check-animation-transitions.mjs http://127.0.0.1:5174/
npm run preview
# With the production preview server running:
node helloleads-demo/check-browser.mjs http://127.0.0.1:5175/
node helloleads-demo/check-admin.mjs http://127.0.0.1:5175/
node helloleads-demo/check-text-and-position.mjs http://127.0.0.1:5175/
node helloleads-demo/check-image-tools.mjs http://127.0.0.1:5175/
node helloleads-demo/check-animation.mjs http://127.0.0.1:5175/
node helloleads-demo/check-animation-popups.mjs http://127.0.0.1:5175/
node helloleads-demo/check-animation-appearance.mjs http://127.0.0.1:5175/
node helloleads-demo/check-animation-transitions.mjs http://127.0.0.1:5175/
```

[Model tests](tests/tour.test.js) cover original pixel coordinates, stable navigation, entry repair, graph traps and exits, clamped geometry, escaped content, and image deduplication. [The admin browser check](check-admin.mjs) creates a draft, edits the sample, draws/resizes/nudges targets, decodes PNG/JPEG/WebP and corrupt uploads, tests portrait geometry and long instructions, repairs step/asset deletion, reloads saved edits, exercises two-tab conflicts and interrupted transactions, and exports unsaved edits.

[Text-format tests](tests/text.test.js) cover overlapping styles, clearing and toggling selected ranges, preserving marks while editing, and escaping literal markup. [The positioning and formatting browser check](check-text-and-position.mjs) switches a two-step tour without any pointer movement, verifies rectangle and point anchors, applies styles through the toolbar and keyboard, reloads a formatted draft, and checks preview and offline export with scripts both enabled and disabled.

[Image-tool unit tests](tests/image-tools.test.js) verify screenshot-edge snapping at different zoom levels, matching existing targets, crop rounding, target transformations, and effect validation. [The image-tool browser check](check-image-tools.mjs) verifies free-draw overrides, crop dragging, cancel/reset, rotation/flips/adjustments, saved image pixels, byte-for-byte preservation of the original, target remapping, local persistence, responsive controls, all effects and reduced motion, preview, and actual downloaded HTML offline with scripts enabled and disabled.

[Animation tests](tests/animation.test.js) cover stable scene identity, repeated steps, independent scene order, deterministic seeking, output sizes, camera bounds, validation, asset deduplication and literal text escaping. [The animation browser check](check-animation.mjs) exercises authoring, timeline scrubbing, captions, responsive controls, persistence, source-step repair, cancellation, actual video download/decoding and final-frame access, and standalone offline playback from the production build. It also simulates missing video encoding and verifies HTML remains usable.

[The click-popup browser check](check-animation-popups.mjs) verifies source/custom formatted details, saved settings, automatic pause at the exact click boundary, indefinite reading, Resume and Close/Escape, focus handling, replay, scrubbing, reduced motion, and desktop/tablet/phone dialog bounds. It decodes actual MP4/WebM frames to check the timed frozen popup and tests the exact downloaded HTML offline with no network requests.

[The appearance browser check](check-animation-appearance.mjs) verifies per-scene position and backdrop controls, exact video-frame preview, saved overrides, unchanged source-tour placement and responsive controls. It samples actual preview and decoded MP4/WebM pixels to prove that the backdrop is present, the spotlight keeps the button clear, different scenes use different positions, and switching off the backdrop is respected. It checks the same appearance in the actual downloaded HTML offline.

[The transition browser check](check-animation-transitions.mjs) verifies an unchanged frame at the scene boundary, ordered zoom-out/blend/settle/focus phases, backward seeking, responsive playback and reduced-motion cuts. It compares decoded MP4/WebM transition frames with the editor preview, checks offline HTML frame parity within two color-channel levels, and checks mixed-aspect transparent screenshots for correct crossfades and clean letterboxing. The model tests also cover same-picture scenes and popup holds after completed transitions.

It downloads through the UI, copies that exact HTML into an otherwise empty folder, then verifies both paths offline at 1440, 768 and 390 pixels with zero HTTP(S) requests. It checks native links with JavaScript disabled and History API writes blocked. It also checks responsive panels, literal `</script>` text, one payload per used asset, Finish/Restart, keyboard access, and unknown-version recovery. The existing public-viewer check remains separate.

[The generated six-step sample](HelloLeads-Full-Tour.html) comes from the thin Node CLI and shared renderer. [The admin UI export](HelloLeads-Admin-Export.html) contains the additional search-results branch used for acceptance. Both files open independently. Regenerate source changes through the renderer; do not manually edit generated HTML.

Verification uses Microsoft Edge. Real physical disk exhaustion and other browser engines have not been exercised; aborted transactions and conflicting revisions are simulated in a fresh browser context.

The editor uses the Framed sheet design direction (seed 307329), with a green-grey frame, the Tour Studio screen-and-play mark, and screenshot thumbnails in the step rail. The screen answers where the current instruction appears and where its controls lead. The logo is a local SVG shared by the editor header and both browser tab icons. No external fonts or image services are required.

## Live tour and step editor

The **Tour** button opens the tools for the current application screen. **Tour this screen** plays the steps assigned to its URL. **Play full tour** walks through the saved sequence and opens each screen in order. **Add a step here** works on a newly added screen as soon as you can navigate to it.

### Use it in your HelloLeads account

1. Extract [the extension ZIP](helloleads-tour-extension.zip). In Edge open `edge://extensions`, or in Chrome open `chrome://extensions`. Enable **Developer mode**, choose **Load unpacked**, and select the extracted folder containing `manifest.json`. The [public folder](public/) in this repository is also loadable directly.
2. Reload HelloLeads, sign in normally, and open the screen you want to teach. Choose **Tour → Add a step here → Pick**. Click a button, checkbox, field, heading, or section. Picking a control leaves its application action untouched.
3. Write the title and instruction and choose **Save step**. Navigate to the next screen normally and repeat. **Edit tour** lets you select and revise an existing step. Use **Tour this screen** to check one screen or **Play full tour** to check the sequence.
4. **Download steps** exports the JSON for distribution. The extension saves drafts in this browser. **Import steps** replaces the local sequence with an exported one.

For a local example open `/tour-playground.html` on the demo server or open [the playground file](public/tour-playground.html). Preferences and Calendar are separate screen URLs. **Move controls** on Preferences changes their positions during playback.

### Provide the tour to application users

Export the tour, host the JSON with your application, and load the player and launcher in the shared application layout. This gives users a **Tour** button on each screen with the two playback options. The example assumes the files are served under `/tours/`. Load this layout on each full page, including pages reached by a direct link.

```html
<script src="/tours/live-tour.js"></script>
<script src="/tours/tour-tools.js"></script>
<script type="module">
  const response = await fetch('/tours/tour-steps.json', { cache: 'no-cache' });
  if (response.ok) {
    const steps = await response.json();
    window.HelloLeadsTourTools.mount({ steps });
  }
</script>
```

An exported entry associates the screen, target, and instruction.

```json
{
  "route": "/#/dashboard",
  "target": "[data-tour=\"follow-up-reminder\"]",
  "title": "Turn on reminders",
  "text": "Check this box to get a reminder before a follow-up."
}
```

To enable editing for your application's authors, also load `tour-editor.js` in their layout and pass `onSave` to `HelloLeadsTourTools.mount({ steps, onSave })`. Have the callback save the updated array to your configuration store. A rejected save leaves the editor open with its error. The extension and playground use `mountLocal` for browser-local drafts.

### What follows the application automatically

- The editor captures the current path, query string, and hash. The player recognizes same-document route changes and resumes the active step after a same-origin page navigation or reload. New routes need no registration. Recorded addresses are exact, including any record ID or filter in the URL. Original hash-only configurations such as `#/events` also work. Older steps with no route apply to the current page.
- The picker uses a stable marker, ID, name, accessible label, or unique control text when available. For otherwise indistinguishable elements, it generates a structural selector. Keeping a unique `data-tour` marker on frequently redesigned controls makes those steps reliable across reordering and markup changes. If a feature or its identifying label changes, use **Edit tour → Pick** to point the step at its replacement.
- The player watches the live page for the selected element and tracks its position. The instruction appears above it when space allows. Visitors can operate the original control. For a panel or menu opened without a URL change, add a preceding step explaining how to open it. The next step waits for its target to appear. Picking supports elements in the page's main HTML document.

Calling `window.HelloLeadsTour.start()` with no arguments on `app.helloleads.io` starts the original four-step built-in tour. Calling `window.HelloLeadsTour.close()` ends the active tour.

## Screenshot tour

The public demo opens on a screenshot of the HelloLeads web app. Six steps use four captures of the signed-in Dashboard, Manage Lists, View Leads & Customers, and Follow-up Calendar. Interactive highlights, callouts, and navigation sit above the images. Visitors can hide the guide and view the image on its own.

Choose **Steps** in a screenshot tour to jump to a topic by title. Lists with nine or more steps include a title filter. **Back** takes you to the step you came from, including after a jump. At the end, **Review steps** reopens the list. In full-screen animation preview and downloaded animation HTML, **Scenes** pauses playback and lets you choose a scene. Press Play to continue from its beginning.

Use Back, Next, or the arrow keys to move between steps. Clicking a highlighted area also advances the tour. Direct links include `#lists`, `#leads`, and `#follow-ups`. The capture fits the viewport at its original aspect ratio.

## Run and build

From the repository root, run `npm run dev` and open the printed URL. Serve the `helloleads-demo/dist/` directory over HTTP or HTTPS after running the production build.

```powershell
npm run dev
npm run build
node helloleads-demo/check-browser.mjs http://127.0.0.1:5174/
node helloleads-demo/check-live-tour.mjs http://127.0.0.1:5174/
node helloleads-demo/check-extension.mjs
```

The Playwright browser check uses Microsoft Edge. It walks through the demo at desktop, tablet, and phone widths, checks that callouts sit above their targets, and checks that all assets load locally.

## Maintain the captures

The 1440-by-900 PNG files in `public/screens/` came from `app.helloleads.io`. Visible names and private list and lead fields were anonymized for the shareable captures. The browser rendered the app's native colors, layout, and controls.

`src/screens.js` defines the capture for each step, the instruction, and the target rectangle in pixels relative to the full image. When refreshing a capture, use the same dimensions and update the rectangle to match the control. The viewer scales the highlight with the image.

## Reference observations

- Bigin's guest guide uses product images with step text and chapter navigation. Right Arrow advanced the Overview step and updated the `tab-nav` URL. REA page inspection evidence `ev_4c284498bd5b6387d362cd2ed0ac87d8ae9f857fc4d3dab79690ea3bf9ee6e54` records the public page structure and accessibility tree. [Bigin quick-start guide](https://www.bigin.com/quick-start-guide.html?tab-nav=tab-ovew_0)
- In the authenticated HelloLeads web app, the Dashboard showed lead-stage counts and a follow-up schedule. Manage Lists exposed Create List. View Leads & Customers exposed table and Kanban views, search, and filters. The Follow-up Calendar opened as a separate monthly view. The authenticated Dashboard corresponds to REA evidence `ev_37d999c8c205872265eb69b29383fa7588ce7e4d03f211e214a3039d1277b2fd`. [HelloLeads navigation guide](https://helloleads.io/learnmore-web/new-menu-navigation/), [Follow-up Calendar guide](https://helloleads.io/learnmore-web/follow-up-calendar/)
