# Display

`node-red-contrib-display`

Display adds live, resizable Markdown and HTML cards to the Node-RED editor.
Values from messages, flow context, global context, and environment variables
can be shown directly on the flow canvas.

## Features

- Render sanitized Markdown or sandboxed interactive HTML inside the editor.
- Insert live values with placeholders such as `${msg.payload}` and
  `${msg.sensor.temperature}`.
- Edit content and check its rendered result in the **Content** tab.
- Remember values from separate messages until each property is overwritten.
- Set a maximum number of editor updates per chosen number of seconds.
- Enable or disable the physical input port.
- Resize from every edge or corner and keep the size after deployment.
- Scroll by hovering over the content. Use Ctrl/Cmd-wheel to change only that
  card's content zoom; the Node-RED page is not zoomed.
- Enable **Hide scrollbars** to keep wheel/touch scrolling without visible
  bars. When disabled, scrollbars appear automatically only when needed.
- Use **Flat design** for a rounded, content-only card without a header or
  visible border.
- Enable **Transparent content background** from **Properties**.
- Use Node-RED's native **Appearance** tab to choose the header icon or hide
  the name.
- Embed links, images, tables, and iframes, including YouTube videos when the
  target website permits embedding.

## Behaviour

1. Add a Display node to a flow.
2. Configure its input, remembered-value behaviour, update rate, and Flat
   design setting under **Properties**.
3. Choose Markdown or HTML and write the template under **Content**.
4. Select the icon or hide the name under **Appearance**.
5. Connect one or more nodes to its input and deploy the flow.

When **Remember old message values** is enabled, incoming objects are merged by
property. Values absent from a newer message keep their previous value. When it
is disabled, every message is treated as a complete new snapshot.

The default update limit is one update per five seconds. Both values are
editable. **Unlimited** removes the delay; its warning icon explains the
editor-performance risk on busy flows.

HTML zoom scales the rendered page itself. Responsive and percentage-sized
layouts continue filling the card, while fixed pixel sizes and text visibly
grow or shrink.

Content fills the card edge-to-edge and uses the same generous rounded corners
in normal and Flat designs. **Transparent content background** removes its
white fill without changing the header. The header
and overlaid border remain available for selecting, moving, double-clicking,
and opening the context menu without blocking links or controls. Once
selected, invisible resize areas are indicated by the mouse cursor.

## Placeholders

Use explicit scopes when possible:

```text
Temperature: ${msg.payload.temperature} °C
Topic: ${msg.topic}
Room: ${flow.room}
Site: ${global.site.name}
Environment: ${env.name}
```

Unscoped placeholders are searched in message, flow, global, then environment
order. Nested object paths are supported. Objects and arrays are inserted as
JSON. If a value does not exist, the placeholder remains visible.

## Markdown and HTML

Markdown is sanitized and supports safe embedded HTML. HTML mode runs in a
sandboxed document, so CSS, `<style>`, JavaScript, `<script>`, event handlers,
links, and buttons work without access to the Node-RED editor page.

Iframe URLs may still be blocked by the target website, browser policy, or the
Node-RED editor's content-security policy.

## Security

Displayed context and environment values are visible to anyone with access to
the Node-RED editor. HTML can also make network requests, so only use code you
trust and do not display secrets.

## Requirements

- Node-RED 5.0 or newer
- Node.js 22.9 or newer

## Contact

Found a bug, have a suggestion, or want to discuss a node?

- Start a topic on the [Node-RED Forum](https://discourse.nodered.org/) and tag me.
- Join the [Discord community](https://discord.gg/y4PKs5kcst).

## License

Licensed under the [MIT License](LICENSE).
