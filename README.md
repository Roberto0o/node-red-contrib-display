# node-red-contrib-display

Display adds live, resizable Markdown and HTML cards to the Node-RED editor.
Values from incoming messages, flow context, global context, and environment variables can be displayed directly on the flow canvas.

<img width="288" alt="Display node showing live content in the Node-RED editor" src="https://github.com/user-attachments/assets/1ffa7583-829f-4f36-b84f-90baac06a1cc">

## Features

* Render sanitized Markdown directly inside the editor.
* Render interactive HTML inside a sandboxed document.
* Insert live values using placeholders such as `${msg.payload}` and `${msg.sensor.temperature}`.
* Read values from message, flow, global, and environment scopes.
* Embed links, images, tables, websites, dashboards, and supported videos.
* Resize and zoom displayed content directly on the flow canvas.
* Remember previously received placeholder values.
* Flatten the node to display only its rendered content.
* Use transparent backgrounds for custom HTML designs.
* Hide scrollbars when content overflows.
* Limit the maximum display update rate.

## Behaviour

A display can be designed almost entirely through Markdown, HTML, CSS, and JavaScript. However, it should primarily be used for visualization rather than as a complex script execution environment.
The visual output is intended for use inside the Node-RED editor. It is not a replacement for a standalone Node-RED Dashboard or external web interface.
Complex displays can consume browser and runtime resources. Consider disabling displays that are no longer needed, especially before deploying a finished flow to a production machine.

## Placeholders

Placeholders can be used in both Markdown and HTML:

```text
${msg.payload}
```

Use explicit scopes whenever possible:

```text
Message: ${msg.topic}
Message Nested: ${msg.payload.temperature} °C
Flow: ${flow.room}
Global: ${global.site.name}
Environment: ${env.name}
```

Nested object paths are supported. Objects and arrays are rendered as JSON.

## Markdown and HTML

### Markdown mode

Markdown is sanitized before it is displayed. Safe embedded HTML can also be included.

The sandbox prevents the display from directly accessing the Node-RED editor page.

Iframe content may still be blocked by:

* The target website
* Browser security policies
* The Node-RED editor's content security policy
* `X-Frame-Options` or `Content-Security-Policy` headers

## Example usage of displays

### Example 01: Zooming
Resize and zoom displayed content directly on the flow canvas.

<img width="266" alt="Zooming a Display node on the Node-RED flow canvas" src="https://github.com/user-attachments/assets/0fb0c86c-11d6-412d-bf75-30d71e28c65f">

### Example 02: Live data
Display values from incoming Node-RED messages.

<img width="643" alt="Displaying live message data in a Node-RED flow" src="https://github.com/user-attachments/assets/47bba96d-e0b1-46b6-8445-426d1031355d">

### Example 03: Multiple live values
Use multiple placeholders to update different parts of a display.

<img width="513" alt="Updating multiple live values inside a Display node" src="https://github.com/user-attachments/assets/69dddb95-3302-4143-a867-2d86bf09d296">

### Example 04: Live status
Create live status indicators using message values and custom styling.

<img width="474" alt="Live status indicators rendered inside a Display node" src="https://github.com/user-attachments/assets/4a2555b1-a537-426b-838f-016235d7d716">

### Example 05: Memory
Preserve older placeholder values when messages contain only partial updates.

<img width="530" alt="Display memory preserving values between partial message updates" src="https://github.com/user-attachments/assets/881e7b9a-3058-41e6-9dfd-589e3b385f44">

### Example 06: GIFs and images
Embed animated GIFs and regular images inside a display.

<img width="286" alt="Animated GIF and image content embedded in a Display node" src="https://github.com/user-attachments/assets/2cf77424-8e8f-429e-a5ab-f0fc5f72f381">

### Example 07: Websites
Embed supported websites using an iframe.

<img width="483" alt="Website embedded inside a Display node using an iframe" src="https://github.com/user-attachments/assets/369c9607-5f65-4f37-b3db-008b990f1c52">

### Example 08: Node-RED Dashboard
Display an existing Node-RED Dashboard directly on the flow canvas.

<img width="266" alt="Node-RED Dashboard embedded inside a Display node" src="https://github.com/user-attachments/assets/d822896a-b3b0-4433-bf11-fd00372edaa5">

### Example 09: YouTube video
Embed supported YouTube videos using the YouTube embed URL.

<img width="355" alt="YouTube video embedded inside a Display node" src="https://github.com/user-attachments/assets/f6b8fe05-628a-45cb-84b5-2c7505e8495a">

### Example 10: Resizing
Resize the display to fit different types of content.

<img width="555" alt="Resizing a Display node on the Node-RED flow canvas" src="https://github.com/user-attachments/assets/e9c38eaa-9881-419b-9b99-413ec4829156">

### Example 11: Scrollbars
Allow or hide scrollbars when content exceeds the available display area.

<img width="569" alt="Scrollable content inside a Node-RED Display node" src="https://github.com/user-attachments/assets/e3c20c1a-cb14-4cc5-94d9-2b0c007f9f0d">

### Example 12: Responsive updates
Render rapidly changing values while controlling the maximum update rate.

<img width="469" alt="Responsive live updates rendered inside a Display node" src="https://github.com/user-attachments/assets/5ef27c31-80ec-4b81-83f2-63b76e858ab9">

## Security

Displayed context and environment values are visible to anyone with access to the Node-RED editor.
HTML displays can also execute JavaScript and make network requests. Only use HTML and JavaScript that you trust.
Do not display passwords, API keys, access tokens, or other secrets.

## Requirements

* Node-RED 5.0 or newer
* Node.js 22.9 or newer

## Contact

Found a bug, have a suggestion, or want to discuss the node?

* Start a topic on the [Node-RED Forum](https://discourse.nodered.org/) and tag me.
* Join the [Discord community](https://discord.gg/y4PKs5kcst).

## License

Licensed under the [MIT License](LICENSE).
