# Display

`node-red-contrib-display`

Display adds live, resizable Markdown and HTML cards to the Node-RED editor.
Values from messages, flow context, global context, and environment variables
can be shown directly on the flow canvas.

## Features

- Render sanitized Markdown or sandboxed interactive HTML inside the editor.
- Insert live values with placeholders such as `${msg.payload}` and
  `${msg.sensor.temperature}`.
- Embed links, images, tables, and iframes are available.
- 
  
# Properties
- Enable or disable input to the display.
- Enable memory to remember old placeholder values when new messages come in.
- Flatten the node to only show the markdown/html content
- Make the background transparent for clean html designs.
- Hide scrollbars if your content overflows.
- Set max rates for the amount of updates allowed.

## Behaviour

The display node can be designed however the user pleases. The limitations are few, but caution should be applied when using the display as a complex script executioner.
The display node behaves as an editor only node. This means that this node is meant for editor views only. I recommend to disable the node, if your display uses complex rendering to avoid computing unnecerasry things and if you are about to deploy your final result to your machine.



## Placeholders

Place holders are written in both html and markdown using `${msg.payload}`.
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
