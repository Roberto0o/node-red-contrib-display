# Changelog

## 0.7.11 - 2026-07-21

- Change the maximum update rate to a leading-edge gate: the first incoming message renders immediately and starts the cooldown.
- Discard messages received during the cooldown instead of retaining and rendering the newest one later.
- Keep ignored messages out of remembered message state, and let Unlimited accept every message without a cooldown.

## 0.7.10 - 2026-07-21

- Keep every HTML descendant and iframe pointer-inert for the complete move and resize lifecycle so releasing above embedded content always drops the node.
- Delay the pointer-up fallback until after the compatibility mouse-up, and capture resize pointers until their final release.
- Reduce the minimum Display size from 180 by 90 pixels to 60 by 40 pixels.

## 0.7.9 - 2026-07-21

- Add an explicit trusted-HTML option that gives full HTML documents a same-origin sandbox so local JavaScript modules and stylesheets can load without `origin 'null'` CORS failures.
- Keep same-origin access disabled by default and show an orange security warning only while the option is enabled.
- Normalize iframe fullscreen permissions onto the modern `allow` attribute to remove the duplicate `allowfullscreen` console warning.

## 0.7.8 - 2026-07-21

- Render a single external iframe directly after URL and attribute validation so scripted media players such as YouTube can run with normal browser origin and referrer behavior.
- Keep arbitrary HTML, CSS, and JavaScript isolated in the existing sandbox while explicitly allowing scripts, downloads, pointer lock, media, clipboard writes, and web sharing.
- Preserve fullscreen, autoplay permission, zoom, resize, move/drop shielding, and rounded clipping for direct embeds.

## 0.7.7 - 2026-07-21

- Keep interactive content shielded through Node-RED's native mouseup so dropping a moved Display always ends the drag.
- Defer iframe reactivation until after compatibility mouse events, with pointer-cancel and blur cleanup retained.

## 0.7.6 - 2026-07-21

- Separate native move/select edges from resize hit areas so the two interactions no longer start together.
- Suppress compatibility mouse events owned by resize handles while preserving edge double-click editing.
- Send a standard cross-origin referrer from sandboxed HTML so supported YouTube embeds can load normally.

## 0.7.5 - 2026-07-21

- Add a Hide scrollbars property that preserves scrolling while hiding bars in Markdown, HTML, and nested scroll containers.
- Keep the default disabled behavior automatic, so scrollbars appear only when content overflows.
- Remove all bundled example flows, example documentation, package references, and example tests.

## 0.7.4 - 2026-07-21

- Make HTML zoom scale the page rendered inside the sandboxed iframe, not only the iframe viewport.
- Keep responsive and percentage-based HTML stretched to the card while fixed-size text, divs, and other elements visibly scale.

## 0.7.3 - 2026-07-21

- Paint the header divider above the content so the white body cannot cover the line.
- Prevent transient blue text-selection flashes when selecting, double-clicking, resizing, or moving a Display node.
- Remove paint containment that could force HTML and iframe repaint flashes during SVG movement while retaining event and scroll isolation.

## 0.7.2 - 2026-07-21

- Keep Ctrl/Cmd-wheel zoom inside the hovered Display content instead of zooming the Node-RED editor or browser page.
- Bridge wheel gestures from sandboxed HTML back to their owning Display node.
- Contain scrolling and painting, and temporarily shield embedded iframes while the content-zoom modifier is held.

## 0.7.1 - 2026-07-21

- Give normal and Flat content the same larger ten-pixel corner radius.
- Clip Markdown and sandboxed HTML, including iframe backgrounds, to the rounded content surface.

## 0.7.0 - 2026-07-21

- Use Node-RED's native SVG icon and label groups in the Display header.
- Remove the custom Appearance background picker.
- Add a Properties option for a transparent content background while keeping the header colored.
- Round the content to the standard Node-RED node radius in normal and Flat designs.
- Show Unlimited's performance warning only as a conditional tooltip icon.

## 0.6.0 - 2026-07-21

- Make sandboxed HTML frames fill the complete node instead of using the browser's default iframe height.
- Allow double-clicking an active resize edge or corner to open the node editor.
- Use a black native-style header label.
- Replace fixed updates-per-second choices with editable updates-per-seconds fields.
- Default new nodes to one editor update every five seconds.
- Add an orange Unlimited warning control that hides the limited-rate fields.
- Preserve the old `maxUpdates` behavior when older flows are imported.

## 0.5.0 - 2026-07-21

- Add a native Appearance background picker with editable hex values and preset swatches.
- Restore the `Display` fallback label while suppressing the hidden-label tooltip.
- Extend content edge-to-edge and overlay the selectable border above it.
- Mirror Node-RED's native pointer handlers onto the border while leaving content interactive.
- Run HTML styles, scripts, links, and controls inside an editor-isolated sandbox.
- Use the same sandboxed HTML renderer in the Content preview.

## 0.4.0 - 2026-07-21

- Rebuild the editor card around Node-RED's native selectable background.
- Remove the custom edge overlays that prevented selection and dragging.
- Render the full-width header as non-interactive SVG with fixed icon and label regions.
- Keep a native interaction rim around content in normal and Flat modes.
- Reduce invisible resize hit areas without adding visible handles or borders.

## 0.3.4 - 2026-07-21

- Rename Description to Content and reliably order tabs as Properties, Content, Appearance.
- Replace transparent-stroke edge detection with four explicit six-pixel interaction rims.
- Give new nodes the first available `Display N` name in their flow.
- Fully color the native-style header and isolate custom icons from palette CSS.
- Prevent changed icons from overlapping the header name.

## 0.3.3 - 2026-07-21

- Order editor tabs as Properties, Description, then Appearance.
- Restyle the header, icon, and name to match native Node-RED nodes.
- Leave the header name empty when the node Name is empty.
- Reserve a six-pixel interaction rim around all card content, including Flat design.
- Reduce resize hit areas and keep their fill and borders invisible.
- Use the lowercase `${env.name}` placeholder in editor guidance and help.
- Restructure the README to match the other contribution packages.

## 0.3.2 - 2026-07-21

- Remove the custom color, palette, and transparency controls.
- Keep Flat design as the only display-specific appearance option.
- Show the icon selected in Node-RED's native Appearance tab in the card header.
- Use Node-RED's native label toggle to show or hide the header label.

## 0.3.1 - 2026-07-21

- Move the Markdown/HTML format selector, content editor, and preview into the Description tab.
- Replace the long node help with a compact reference.

## 0.3.0 - 2026-07-21

- Add flat design mode for a borderless, title-free, content-only canvas card.
- Keep flat cards selectable, double-clickable, and resizable through a transparent edge frame.
- Add six built-in color palettes and a background-transparency slider.
- Add seven importable screenshot-ready showcase flows.

## 0.2.1 - 2026-07-21

- Allow sanitized iframe embeds from any normal URL in Markdown and HTML modes.

## 0.2.0 - 2026-07-21

- Add Markdown and sanitized HTML content modes with a live preview.
- Add a Display style tab for card, header, text, border, and link colors.

## 0.1.0 - 2026-07-21

- Add the live resizable Markdown display node.
- Add message, flow, global, environment, and unscoped placeholder resolution.
- Add optional input-port control and configurable editor update limits.
- Retain the latest rendered value across editor reconnects.
- Add optional deep-merged remembered message values for partial updates.
- Persist remembered message state through Node-RED context.
- Add Markdown and Preview editor tabs with safe links and images.
- Add persistent card scrolling and Ctrl/Cmd-wheel content zoom.
- Prevent Node-RED's standard-size recalculation from shifting the card after edits and deployments.
