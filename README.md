`node-red-contrib-display`

Display adds live, resizable Markdown and HTML cards to the Node-RED editor.
Values from messages, flow context, global context, and environment variables
can be shown directly on the flow canvas.

<img width="576" height="322" alt="image" src="https://github.com/user-attachments/assets/1ffa7583-829f-4f36-b84f-90baac06a1cc" />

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


# Example 01
*Zooming*
<img width="532" height="306" alt="Bezig met opnemen 2026-07-21 194311" src="https://github.com/user-attachments/assets/0fb0c86c-11d6-412d-bf75-30d71e28c65f" />

# Example 01
*Live data*
<img width="1286" height="400" alt="2026-07-21 183235" src="https://github.com/user-attachments/assets/47bba96d-e0b1-46b6-8445-426d1031355d" />

# Example 02
*Live data*
<img width="1026" height="424" alt="Bezig met opnemen 2026-07-21 183347" src="https://github.com/user-attachments/assets/69dddb95-3302-4143-a867-2d86bf09d296" />

# Example 03
*Live status*
<img width="948" height="254" alt="Bezig met opnemen 2026-07-21 183615" src="https://github.com/user-attachments/assets/4a2555b1-a537-426b-838f-016235d7d716" />

# Example 04
*Memory*
<img width="1060" height="448" alt="Bezig met opnemen 2026-07-21 183652" src="https://github.com/user-attachments/assets/881e7b9a-3058-41e6-9dfd-589e3b385f44" />

# Example 05
*GIFs and images*
<img width="572" height="534" alt="Bezig met opnemen 2026-07-21 184039" src="https://github.com/user-attachments/assets/2cf77424-8e8f-429e-a5ab-f0fc5f72f381" />

# Example 06
*Websites*
<img width="966" height="610" alt="Bezig met opnemen 2026-07-21 184245" src="https://github.com/user-attachments/assets/369c9607-5f65-4f37-b3db-008b990f1c52" />

# Example 07
*Node-RED Dashboard*
<img width="532" height="476" alt="Bezig met opnemen 2026-07-21 192427" src="https://github.com/user-attachments/assets/d822896a-b3b0-4433-bf11-fd00372edaa5" />

# Example 08
*Youtube?*
<img width="710" height="476" alt="Bezig met opnemen 2026-07-21 192536" src="https://github.com/user-attachments/assets/f6b8fe05-628a-45cb-84b5-2c7505e8495a" />

# Example 09
*Resizing*
<img width="1110" height="702" alt="Bezig met opnemen 2026-07-21 192630" src="https://github.com/user-attachments/assets/e9c38eaa-9881-419b-9b99-413ec4829156" />

# Example 10
*Scrollbars*
<img width="1138" height="470" alt="Bezig met opnemen 2026-07-21 192713" src="https://github.com/user-attachments/assets/e3c20c1a-cb14-4cc5-94d9-2b0c007f9f0d" />

# Example 11
*High Responsiveness*
<img width="938" height="598" alt="Bezig met opnemen 2026-07-21 192754" src="https://github.com/user-attachments/assets/5ef27c31-80ec-4b81-83f2-63b76e858ab9" />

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
