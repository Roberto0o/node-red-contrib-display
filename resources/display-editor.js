(function(window) {
    "use strict";

    const TYPE = "display";
    const HOOK_LABEL = "node-red-contrib-display";
    const MIN_WIDTH = 60;
    const MIN_HEIGHT = 40;
    const DEFAULT_WIDTH = 320;
    const DEFAULT_HEIGHT = 180;
    const HEADER_HEIGHT = 30;
    const HEADER_RADIUS = 5;
    const MIN_ZOOM = 0.6;
    const MAX_ZOOM = 2.5;
    const RESIZE_DOUBLE_CLICK_MS = 400;
    const INTERACTION_RELEASE_FALLBACK_MS = 250;
    const RESIZE_EDGE_SIZE = 6;
    const RESIZE_CORNER_SIZE = 9;
    const VIEWPORT_KEY = "node-red-contrib-display.viewport.";
    const CONTENT_WHEEL_MESSAGE = "node-red-contrib-display:content-wheel";
    const CONTENT_SETTINGS_MESSAGE = "node-red-contrib-display:content-settings";
    const CONTENT_ZOOM_ACTIVE_CLASS = "display-node-content-zoom-active";
    const SANITIZE_OPTIONS = {
        ADD_TAGS: ["iframe"],
        ADD_ATTR: [
            "allow",
            "allowfullscreen",
            "frameborder",
            "loading",
            "referrerpolicy",
            "sandbox"
        ]
    };
    const DIRECT_IFRAME_ATTRIBUTES = [
        "allow",
        "allowfullscreen",
        "aria-label",
        "frameborder",
        "height",
        "loading",
        "name",
        "referrerpolicy",
        "src",
        "title",
        "width"
    ];
    const cache = new Map();
    let started = false;
    let activeResize = null;
    let lastResizeClick = null;
    let activeNodeInteraction = null;
    let interactionReleaseTimer = null;

    function number(value, fallback, minimum) {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? Math.max(minimum, parsed) : fallback;
    }

    function desiredWidth(node) {
        return number(node.displayWidth, DEFAULT_WIDTH, MIN_WIDTH);
    }

    function desiredHeight(node) {
        return number(node.displayHeight, DEFAULT_HEIGHT, MIN_HEIGHT);
    }

    function desiredZoom(node) {
        return Math.min(MAX_ZOOM, number(node.displayZoom, 1, MIN_ZOOM));
    }

    function nodeContent(node) {
        const current = cache.get(node.id);
        const contentType = node.contentType === "html" ? "html" : "markdown";
        if (current && current.template === (node.template || "") && current.contentType === contentType) {
            return { value: current.markdown, contentType };
        }
        return { value: node.template || "", contentType };
    }

    function renderSource(source, contentType) {
        const value = source || "";
        let html = value;
        if (contentType !== "html") {
            try {
                html = window._marked.parse(value);
            } catch (err) {
                html = RED.utils.renderMarkdown(value);
            }
        }
        return window.DOMPurify.sanitize(html, SANITIZE_OPTIONS);
    }

    function normalizeIframePermissions(source) {
        return String(source || "").replace(/<iframe\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi, (tag) => {
            const allow = tag.match(/\sallow\s*=\s*(["'])([\s\S]*?)\1/i);
            if (!allow || !/\sallowfullscreen(?:\s|=|>)/i.test(tag)) return tag;
            let policy = allow[2];
            if (!/(^|[;\s])fullscreen(?:[;\s]|$)/i.test(policy)) {
                policy = `${policy.replace(/\s*;?\s*$/, "")}; fullscreen`;
            }
            return tag
                .replace(allow[0], ` allow=${allow[1]}${policy}${allow[1]}`)
                .replace(/\sallowfullscreen(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/i, "");
        });
    }

    function htmlDocument(source) {
        const contentBridge = `<script>(function(){window.addEventListener("wheel",function(event){if(event.ctrlKey||event.metaKey){event.preventDefault();event.stopPropagation();window.parent.postMessage({type:${JSON.stringify(CONTENT_WHEEL_MESSAGE)},deltaY:event.deltaY},"*");}},{capture:true,passive:false});window.addEventListener("message",function(event){if(event.source!==window.parent||!event.data||event.data.type!==${JSON.stringify(CONTENT_SETTINGS_MESSAGE)})return;document.documentElement.classList.toggle("display-hide-scrollbars",event.data.hideScrollbars===true);});})();<\/script>`;
        const head = `<meta charset="utf-8"><meta name="referrer" content="strict-origin-when-cross-origin"><base target="_blank"><style>html,body{box-sizing:border-box;min-height:100%;margin:0;overscroll-behavior:contain;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}body{background:transparent;color:#242833;font-family:Arial,sans-serif}input,textarea,[contenteditable="true"]{-webkit-user-select:text;user-select:text}html.display-hide-scrollbars,html.display-hide-scrollbars *{scrollbar-width:none!important}html.display-hide-scrollbars::-webkit-scrollbar,html.display-hide-scrollbars *::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}</style>${contentBridge}`;
        const value = normalizeIframePermissions(source);
        if (/<head(?:\s[^>]*)?>/i.test(value)) {
            return value.replace(/<head(?:\s[^>]*)?>/i, (match) => match + head);
        }
        if (/<html(?:\s[^>]*)?>/i.test(value)) {
            return value.replace(/<html(?:\s[^>]*)?>/i, (match) => match + `<head>${head}</head>`);
        }
        return `<!doctype html><html><head>${head}</head><body>${value}</body></html>`;
    }

    function createDirectIframe(source) {
        if (!/<iframe(?:\s|>)/i.test(source || "")) return null;
        let parsed;
        try {
            parsed = new window.DOMParser().parseFromString(source, "text/html");
        } catch (err) {
            return null;
        }
        const frames = parsed.querySelectorAll("iframe[src]");
        if (frames.length !== 1 || parsed.querySelector("script")) return null;
        const sourceFrame = frames[0];
        const allowedCompanion = (element) => element === sourceFrame ||
            element.contains(sourceFrame) ||
            ["STYLE", "META", "TITLE"].includes(element.tagName);
        if (Array.from(parsed.querySelectorAll("head *, body *")).some((element) => !allowedCompanion(element))) {
            return null;
        }

        let url;
        try {
            url = new URL(sourceFrame.getAttribute("src"), window.location.href);
        } catch (err) {
            return null;
        }
        if (url.protocol !== "http:" && url.protocol !== "https:") return null;

        // A remote iframe already has browser same-origin isolation. Rendering
        // it directly avoids passing YouTube and similar players through the
        // opaque-origin HTML sandbox while still copying only safe attributes.
        const frame = createHtmlElement("iframe", "display-node-direct-frame");
        DIRECT_IFRAME_ATTRIBUTES.forEach((attribute) => {
            if (sourceFrame.hasAttribute(attribute)) {
                frame.setAttribute(attribute, sourceFrame.getAttribute(attribute));
            }
        });
        frame.setAttribute("src", url.href);
        if (!frame.hasAttribute("title")) frame.setAttribute("title", "Embedded content");
        if (!frame.hasAttribute("loading")) frame.setAttribute("loading", "eager");
        if (!frame.hasAttribute("referrerpolicy")) frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        if (!frame.hasAttribute("allow")) {
            frame.setAttribute("allow", "autoplay; encrypted-media; fullscreen; picture-in-picture");
        } else if (frame.hasAttribute("allowfullscreen") && !/(^|[;\s])fullscreen(?:[;\s]|$)/i.test(frame.getAttribute("allow") || "")) {
            frame.setAttribute("allow", `${frame.getAttribute("allow")}; fullscreen`);
        }
        // The modern Permissions Policy attribute supersedes the legacy
        // boolean attribute. Keeping both causes a browser console warning.
        frame.removeAttribute("allowfullscreen");
        return frame;
    }

    function renderContent(element, source, contentType, previewAllowSameOrigin) {
        const value = source || "";
        element.classList.toggle("display-node-html-mode", contentType === "html");
        element.replaceChildren();
        if (!value) {
            element.innerHTML = '<p class="display-node-empty">No display content configured.</p>';
            return;
        }
        if (contentType === "html") {
            const directFrame = createDirectIframe(value);
            if (directFrame) {
                element.appendChild(directFrame);
                return;
            }
            const frame = createHtmlElement("iframe", "display-node-html-frame");
            const display = element.parentNode && element.parentNode.__display;
            const allowSameOrigin = previewAllowSameOrigin === true || Boolean(display && display.node.allowSameOrigin === true);
            const sandbox = ["allow-scripts", "allow-forms", "allow-modals", "allow-popups", "allow-popups-to-escape-sandbox", "allow-presentation", "allow-downloads", "allow-pointer-lock"];
            if (allowSameOrigin) sandbox.push("allow-same-origin");
            frame.setAttribute("sandbox", sandbox.join(" "));
            frame.setAttribute("allow", "autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write; web-share");
            // Embedded media such as YouTube requires a normal origin
            // referrer. The sandbox still isolates user HTML from the editor.
            frame.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
            frame.setAttribute("loading", "eager");
            frame.addEventListener("load", () => {
                const markdown = element.parentNode;
                if (markdown && markdown.__display) sendHtmlFrameSettings(markdown.__display);
            });
            frame.srcdoc = htmlDocument(value);
            element.appendChild(frame);
            return;
        }
        element.innerHTML = renderSource(value, contentType);
        element.querySelectorAll("a[href]").forEach((link) => {
            const href = link.getAttribute("href") || "";
            if (/^(https?:)?\/\//i.test(href)) {
                link.setAttribute("target", "_blank");
                link.setAttribute("rel", "noopener noreferrer");
            }
        });
    }

    function renderPreview(element, source, contentType, allowSameOrigin) {
        renderContent(element, source, contentType === "html" ? "html" : "markdown", allowSameOrigin === true);
    }

    function sendHtmlFrameSettings(display) {
        const frame = display && display.markdownContent
            ? display.markdownContent.querySelector(".display-node-html-frame")
            : null;
        if (frame && frame.contentWindow) {
            frame.contentWindow.postMessage({
                type: CONTENT_SETTINGS_MESSAGE,
                hideScrollbars: display.node.hideScrollbars === true
            }, "*");
        }
    }

    function safeColor(value, fallback) {
        return /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(String(value || "")) ? String(value) : fallback;
    }

    function applyAppearance(node, element) {
        const values = {
            flatDesign: node.flatDesign === true,
            transparentBackground: node.transparentBackground === true,
            hideScrollbars: node.hideScrollbars === true,
            nodeColor: safeColor(RED.utils.getNodeColor(node.type, node._def), "#c0deed")
        };
        values.nodeBorderColor = safeColor(RED.utils.getDarkerColor(values.nodeColor), "#8ba8b6");
        const signature = JSON.stringify(values);
        if (element.__display.lastAppearance === signature) return;
        element.style.setProperty("--display-card-background", values.transparentBackground ? "transparent" : "#fff");
        element.style.setProperty("--display-node-color", values.nodeColor);
        element.style.setProperty("--display-node-border-color", values.nodeBorderColor);
        element.classList.toggle("display-node-flat", values.flatDesign);
        element.classList.toggle("display-node-transparent", values.transparentBackground);
        element.classList.toggle("display-node-hide-scrollbars", values.hideScrollbars);
        if (element.__mainRect__) {
            element.__mainRect__.setAttribute("rx", String(HEADER_RADIUS));
            element.__mainRect__.setAttribute("ry", String(HEADER_RADIUS));
        }
        element.__display.lastAppearance = signature;
    }

    function loadViewport(nodeId) {
        try {
            return JSON.parse(localStorage.getItem(VIEWPORT_KEY + nodeId) || "{}");
        } catch (err) {
            return {};
        }
    }

    function saveViewport(display) {
        display.viewport = {
            left: display.markdown.scrollLeft,
            top: display.markdown.scrollTop
        };
        window.clearTimeout(display.viewportTimer);
        display.viewportTimer = window.setTimeout(() => {
            try {
                localStorage.setItem(VIEWPORT_KEY + display.node.id, JSON.stringify({
                    left: display.viewport.left,
                    top: display.viewport.top
                }));
            } catch (err) {
                // Storage can be unavailable in private or locked-down browsers.
            }
        }, 100);
    }

    function restoreViewport(display) {
        if (!display.viewport) {
            display.viewport = loadViewport(display.node.id);
        }
        window.requestAnimationFrame(() => {
            display.markdown.scrollLeft = Number(display.viewport.left) || 0;
            display.markdown.scrollTop = Number(display.viewport.top) || 0;
        });
    }

    function createHtmlElement(name, className) {
        const element = document.createElementNS("http://www.w3.org/1999/xhtml", name);
        element.setAttribute("class", className);
        return element;
    }

    function createSvgElement(name, className) {
        const element = document.createElementNS("http://www.w3.org/2000/svg", name);
        if (className) element.setAttribute("class", className);
        return element;
    }

    function createHeader() {
        const group = createSvgElement("g", "display-node-header");
        group.setAttribute("pointer-events", "none");

        const background = createSvgElement("path", "display-node-header-background");
        const bottomBorder = createSvgElement("path", "display-node-header-bottom-border");
        bottomBorder.setAttribute("pointer-events", "none");
        group.appendChild(background);
        return { group, background, bottomBorder };
    }

    function createBorder(node) {
        const visual = createSvgElement("rect", "display-node-overlay-border");
        visual.setAttribute("pointer-events", "none");
        const hitTarget = createSvgElement("rect", "display-node-border-hit-target");
        hitTarget.__data__ = node;
        return { visual, hitTarget };
    }

    function mirrorCoreInteractions(element, target) {
        if (!window.d3 || !element.__mainRect__) return;
        const source = window.d3.select(element.__mainRect__);
        const destination = window.d3.select(target);
        ["mouseup", "mousedown", "touchstart", "touchend", "mouseover", "mouseout"].forEach((eventName) => {
            const handler = source.on(eventName);
            if (handler) destination.on(eventName, handler);
        });
    }

    function clearContentSelection() {
        const selection = window.getSelection && window.getSelection();
        if (selection && selection.rangeCount) selection.removeAllRanges();
    }

    function beginNodeInteraction(event) {
        if (event.button !== undefined && event.button !== 0) return;
        const element = event.currentTarget && event.currentTarget.closest
            ? event.currentTarget.closest(".display-node-enhanced")
            : null;
        if (!element) return;
        endNodeInteraction();
        activeNodeInteraction = element;
        element.classList.add("display-node-interacting");
        clearContentSelection();
        // Keep embedded content shielded until the compatibility mouseup has
        // chosen its target. Re-enabling an iframe at pointerup lets it swallow
        // Node-RED's mouseup, leaving the editor stuck in MOVING_ACTIVE.
        window.addEventListener("pointerup", deferNodeInteractionEnd, true);
        window.addEventListener("mouseup", endNodeInteraction, true);
        window.addEventListener("pointercancel", endNodeInteraction, true);
        window.addEventListener("blur", endNodeInteraction);
    }

    function deferNodeInteractionEnd() {
        window.clearTimeout(interactionReleaseTimer);
        // Mouse pointers dispatch a compatibility mouseup after pointerup.
        // Keep iframe descendants inert until that event has selected its
        // target; otherwise the iframe can swallow Node-RED's drag release.
        interactionReleaseTimer = window.setTimeout(endNodeInteraction, INTERACTION_RELEASE_FALLBACK_MS);
    }

    function endNodeInteraction() {
        window.clearTimeout(interactionReleaseTimer);
        interactionReleaseTimer = null;
        if (activeNodeInteraction) {
            activeNodeInteraction.classList.remove("display-node-interacting");
            activeNodeInteraction = null;
        }
        window.removeEventListener("pointerup", deferNodeInteractionEnd, true);
        window.removeEventListener("mouseup", endNodeInteraction, true);
        window.removeEventListener("pointercancel", endNodeInteraction, true);
        window.removeEventListener("blur", endNodeInteraction);
        clearContentSelection();
    }

    function createHandle(node, direction) {
        const handle = document.createElementNS("http://www.w3.org/2000/svg", "rect");
        handle.setAttribute("class", "display-resize-handle");
        handle.setAttribute("data-direction", direction);
        handle.__data__ = node;
        // Resize owns the outside hit area. Suppress the compatibility mouse
        // events as well, otherwise Node-RED can start its native node drag
        // immediately after this pointer event begins a resize.
        handle.addEventListener("pointerdown", startResize, true);
        ["mousedown", "touchstart", "click", "dblclick"].forEach((eventName) => {
            handle.addEventListener(eventName, (event) => {
                event.preventDefault();
                event.stopImmediatePropagation();
            }, true);
        });
        return handle;
    }

    function seedCoreDimensions(node, element) {
        node.w = desiredWidth(node);
        node.h = desiredHeight(node);
        node.resize = false;
        element.__label__ = "";
        element.__labelLineCount__ = 1;
        element.__hideLabel__ = false;
    }

    function commitZoom(display) {
        window.clearTimeout(display.zoomTimer);
        display.zoomTimer = null;
        const change = display.zoomChange;
        display.zoomChange = null;
        if (!change || change.value === display.node.displayZoom) {
            return;
        }
        RED.history.push({
            t: "edit",
            node: display.node,
            changes: { displayZoom: change.value },
            dirty: change.dirty,
            changed: change.changed
        });
        RED.events.emit("nodes:change", display.node);
    }

    function zoomCard(display, delta) {
        const node = display.node;
        if (!display.zoomChange) {
            display.zoomChange = {
                value: node.displayZoom,
                dirty: RED.nodes.dirty(),
                changed: node.changed
            };
        }
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, desiredZoom(node) + delta));
        node.displayZoom = Math.round(next * 10) / 10;
        node.changed = true;
        node.dirty = true;
        RED.nodes.dirty(true);
        display.lastZoom = null;
        syncLayout({ node, el: document.getElementById(node.id) });
        window.clearTimeout(display.zoomTimer);
        display.zoomTimer = window.setTimeout(() => commitZoom(display), 400);
    }

    function onCardWheel(event) {
        const display = event.currentTarget.__display;
        if (!display) return;
        event.stopPropagation();
        if (event.ctrlKey || event.metaKey) {
            event.preventDefault();
            if (event.deltaY !== 0) zoomCard(display, event.deltaY < 0 ? 0.1 : -0.1);
        }
    }

    function onContentFrameWheel(event) {
        if (!event.data || event.data.type !== CONTENT_WHEEL_MESSAGE) return;
        const frame = Array.from(document.querySelectorAll(".display-node-html-frame"))
            .find((candidate) => candidate.contentWindow === event.source);
        if (!frame) return;
        const markdown = frame.closest(".display-node-markdown");
        const display = markdown && markdown.__display;
        const deltaY = Number(event.data.deltaY);
        if (display && Number.isFinite(deltaY) && deltaY !== 0) {
            zoomCard(display, deltaY < 0 ? 0.1 : -0.1);
        }
    }

    function setContentZoomShield(active) {
        document.documentElement.classList.toggle(CONTENT_ZOOM_ACTIVE_CLASS, active);
    }

    function onContentZoomModifier(event) {
        setContentZoomShield(event.ctrlKey || event.metaKey);
    }

    function clearContentZoomModifier() {
        setContentZoomShield(false);
    }

    function onCardScroll(event) {
        const display = event.currentTarget.__display;
        if (display) saveViewport(display);
    }

    function decorate(event) {
        const node = event.node;
        const element = event.el;
        if (!node || node.type !== TYPE || !element || element.__displayNode__) {
            return;
        }

        seedCoreDimensions(node, element);
        element.__displayNode__ = true;
        element.classList.add("display-node-enhanced");
        if (element.__mainRect__) {
            element.__mainRect__.classList.add("display-node-core-body");
        }
        if (element.__statusGroup__) {
            element.__statusGroup__.style.display = "none";
        }

        const header = createHeader();
        const nativeHeaderAnchor = element.__iconGroup__ || element.__textGroup__;
        if (nativeHeaderAnchor && nativeHeaderAnchor.parentNode) {
            nativeHeaderAnchor.parentNode.insertBefore(header.group, nativeHeaderAnchor);
        } else {
            element.appendChild(header.group);
        }

        const foreignObject = createSvgElement("foreignObject", "display-node-foreign-object");
        foreignObject.setAttribute("class", "display-node-foreign-object");

        const card = createHtmlElement("div", "display-node-card");
        const markdown = createHtmlElement("div", "display-node-markdown");
        const markdownContent = createHtmlElement("div", "display-node-markdown-content");
        markdown.appendChild(markdownContent);
        card.appendChild(markdown);
        foreignObject.appendChild(card);
        element.appendChild(foreignObject);
        element.appendChild(header.bottomBorder);

        // The visual content reaches every edge. This thin top layer mirrors
        // Node-RED's own handlers so the border still selects and moves the
        // node without blocking links, buttons, or scrolling inside it.
        const border = createBorder(node);
        element.appendChild(border.visual);
        element.appendChild(border.hitTarget);
        mirrorCoreInteractions(element, border.hitTarget);
        element.__mainRect__.addEventListener("pointerdown", beginNodeInteraction, true);
        border.hitTarget.addEventListener("pointerdown", beginNodeInteraction, true);

        const handles = {};
        ["n", "s", "e", "w", "ne", "nw", "se", "sw"].forEach((direction) => {
            const handle = createHandle(node, direction);
            handles[direction] = handle;
            element.appendChild(handle);
        });

        element.__display = {
            node,
            header,
            border,
            foreignObject,
            markdown,
            markdownContent,
            handles,
            lastMarkdown: null,
            lastContentType: null,
            lastAllowSameOrigin: null,
            lastAppearance: null,
            lastHideScrollbars: null,
            lastZoom: null,
            layoutWidth: node.w,
            layoutHeight: node.h
        };
        markdown.__display = element.__display;
        markdown.addEventListener("wheel", onCardWheel, { passive: false });
        markdown.addEventListener("scroll", onCardScroll, { passive: true });
        markdown.addEventListener("pointerdown", (pointerEvent) => pointerEvent.stopPropagation());
        syncLayout({ node, el: element });
        restoreViewport(element.__display);
    }

    function setRect(rect, x, y, width, height) {
        rect.setAttribute("x", String(x));
        rect.setAttribute("y", String(y));
        rect.setAttribute("width", String(Math.max(0, width)));
        rect.setAttribute("height", String(Math.max(0, height)));
    }

    function layoutHandles(handles, width, height) {
        const edge = RESIZE_EDGE_SIZE;
        const corner = RESIZE_CORNER_SIZE;
        // Keep resize hit areas outside the card. The first pixels inside the
        // visible border remain exclusively owned by native select/move.
        setRect(handles.n, corner, -edge, width - corner * 2, edge);
        setRect(handles.s, corner, height, width - corner * 2, edge);
        setRect(handles.w, -edge, corner, edge, height - corner * 2);
        setRect(handles.e, width, corner, edge, height - corner * 2);
        setRect(handles.nw, -corner, -corner, corner, corner);
        setRect(handles.ne, width, -corner, corner, corner);
        setRect(handles.sw, -corner, height, corner, corner);
        setRect(handles.se, width, height, corner, corner);
    }

    function layoutHeader(header, width) {
        const radius = HEADER_RADIUS;
        const height = HEADER_HEIGHT;
        header.background.setAttribute("d", `M ${radius} 0 H ${width - radius} Q ${width} 0 ${width} ${radius} V ${height} H 0 V ${radius} Q 0 0 ${radius} 0 Z`);
        header.bottomBorder.setAttribute("d", `M 0 ${height - 0.5} H ${width}`);
    }

    function layoutNativeHeader(node, element, flat) {
        const labelVisible = node.l !== false;
        const textGroup = element.__textGroup__;
        const iconGroup = element.__iconGroup__;

        if (textGroup) {
            textGroup.style.display = flat ? "none" : "";
            textGroup.setAttribute("class", `red-ui-flow-node-label display-node-native-label${labelVisible ? "" : " hide"}`);
            textGroup.setAttribute("transform", `translate(38,${HEADER_HEIGHT / 2 + 1})`);
        }

        if (iconGroup) {
            iconGroup.style.display = flat ? "none" : "";
            iconGroup.setAttribute("class", "red-ui-flow-node-icon-group display-node-native-icon");
            iconGroup.setAttribute("transform", "");

            if (element.__iconShade__) {
                element.__iconShade__.setAttribute("d", labelVisible
                    ? "M5 0 h25 v30 h-25 a5 5 0 0 1 -5 -5 v-20 a5 5 0 0 1 5 -5"
                    : "M5 0 h20 a5 5 0 0 1 5 5 v20 a5 5 0 0 1 -5 5 h-20 a5 5 0 0 1 -5 -5 v-20 a5 5 0 0 1 5 -5");
            }
            if (element.__iconShadeBorder__) {
                element.__iconShadeBorder__.style.display = labelVisible ? "" : "none";
                element.__iconShadeBorder__.setAttribute("d", "M 29.5 0.5 l 0 29");
            }

            const image = iconGroup.querySelector(".red-ui-flow-node-icon");
            if (image) {
                image.setAttribute("y", String((HEADER_HEIGHT - Number(image.getAttribute("height") || 0)) / 2));
            }
            const fontIcon = iconGroup.querySelector(".fa-lg");
            if (fontIcon) fontIcon.setAttribute("y", String((HEADER_HEIGHT + 13) / 2));
        }
    }

    function layoutBorder(border, width, height) {
        [border.visual, border.hitTarget].forEach((rect) => {
            setRect(rect, 0, 0, width, height);
            rect.setAttribute("rx", String(HEADER_RADIUS));
            rect.setAttribute("ry", String(HEADER_RADIUS));
        });
    }

    function syncLayout(event) {
        const node = event.node;
        const element = event.el;
        if (!node || node.type !== TYPE || !element || !element.__display) {
            return;
        }

        const width = desiredWidth(node);
        const height = desiredHeight(node);
        const display = element.__display;
        if (node.w !== width || node.h !== height) {
            // Core Node-RED briefly recalculates custom nodes to its standard
            // width after edits. It also moves x by half that width delta.
            // Reverse that temporary shift before restoring our saved size.
            if (node.w !== width && Number.isFinite(display.layoutWidth)) {
                node.x += (display.layoutWidth - node.w) / 2;
            }
            node.w = width;
            node.h = height;
            node.resize = false;
            node.dirty = true;
            window.setTimeout(() => RED.view.redraw(), 0);
        }

        const flat = node.flatDesign === true;
        const contentX = 0;
        const contentY = flat ? 0 : HEADER_HEIGHT;
        const contentWidth = width;
        const contentHeight = Math.max(0, height - contentY);
        display.foreignObject.setAttribute("x", String(contentX));
        display.foreignObject.setAttribute("y", String(contentY));
        display.foreignObject.setAttribute("width", String(contentWidth));
        display.foreignObject.setAttribute("height", String(contentHeight));
        display.header.group.style.display = flat ? "none" : "";
        display.header.bottomBorder.style.display = flat ? "none" : "";
        layoutHeader(display.header, width);
        layoutNativeHeader(node, element, flat);
        layoutBorder(display.border, width, height);
        layoutHandles(display.handles, width, height);
        display.layoutWidth = width;
        display.layoutHeight = height;
        applyAppearance(node, element);
        const hideScrollbars = node.hideScrollbars === true;
        if (display.lastHideScrollbars !== hideScrollbars) {
            sendHtmlFrameSettings(display);
            display.lastHideScrollbars = hideScrollbars;
        }

        const content = nodeContent(node);
        const allowSameOrigin = node.allowSameOrigin === true;
        if (element.__display.lastMarkdown !== content.value ||
            element.__display.lastContentType !== content.contentType ||
            element.__display.lastAllowSameOrigin !== allowSameOrigin) {
            const contentTypeChanged = element.__display.lastContentType !== content.contentType;
            renderContent(element.__display.markdownContent, content.value, content.contentType);
            element.__display.lastMarkdown = content.value;
            element.__display.lastContentType = content.contentType;
            element.__display.lastAllowSameOrigin = allowSameOrigin;
            if (contentTypeChanged) display.lastZoom = null;
            restoreViewport(display);
        }
        const zoom = desiredZoom(node);
        if (display.lastZoom !== zoom) {
            if (content.contentType === "html") {
                // CSS zoom changes an iframe's box but does not consistently
                // scale its nested page. Transform the rendered frame instead,
                // while inverse sizing keeps responsive layouts edge-to-edge.
                display.markdownContent.style.zoom = "";
                display.markdownContent.style.transformOrigin = "0 0";
                display.markdownContent.style.transform = `scale(${zoom})`;
                display.markdownContent.style.width = `${100 / zoom}%`;
                display.markdownContent.style.height = `${100 / zoom}%`;
            } else {
                display.markdownContent.style.transform = "";
                display.markdownContent.style.transformOrigin = "";
                display.markdownContent.style.zoom = String(zoom);
                display.markdownContent.style.width = "";
                display.markdownContent.style.height = "";
            }
            display.lastZoom = zoom;
            restoreViewport(display);
        }
    }

    function handleDisplayMessage(topic, message) {
        const id = message && message.id ? message.id : String(topic || "").replace(/^display\//, "");
        if (!id) {
            return;
        }
        if (!message || message.clear) {
            cache.delete(id);
        } else {
            cache.set(id, {
                template: message.template || "",
                markdown: message.markdown || "",
                contentType: message.contentType === "html" ? "html" : "markdown",
                updatedAt: message.updatedAt
            });
        }

        const node = RED.nodes.node(id);
        const element = document.getElementById(id);
        if (node && element && element.__display) {
            element.__display.lastMarkdown = null;
            syncLayout({ node, el: element });
        }
    }

    function screenScale(element) {
        const matrix = element && element.getScreenCTM ? element.getScreenCTM() : null;
        if (!matrix) {
            return { x: 1, y: 1 };
        }
        return {
            x: Math.sqrt(matrix.a * matrix.a + matrix.b * matrix.b) || 1,
            y: Math.sqrt(matrix.c * matrix.c + matrix.d * matrix.d) || 1
        };
    }

    function startResize(event) {
        if (event.button !== undefined && event.button !== 0) {
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        beginNodeInteraction(event);
        const node = event.currentTarget.__data__;
        const element = document.getElementById(node.id);
        if (!node || !element) {
            return;
        }
        const direction = event.currentTarget.getAttribute("data-direction");
        const now = Date.now();
        if (lastResizeClick && lastResizeClick.nodeId === node.id && lastResizeClick.direction === direction && now - lastResizeClick.time <= RESIZE_DOUBLE_CLICK_MS) {
            lastResizeClick = null;
            if (!RED.workspaces.isLocked()) RED.editor.edit(node);
            return;
        }
        const width = desiredWidth(node);
        const height = desiredHeight(node);
        activeResize = {
            node,
            element,
            handle: event.currentTarget,
            direction,
            pointerId: event.pointerId,
            clientX: event.clientX,
            clientY: event.clientY,
            scale: screenScale(element),
            left: node.x - width / 2,
            right: node.x + width / 2,
            top: node.y - height / 2,
            bottom: node.y + height / 2,
            original: {
                x: node.x,
                y: node.y,
                displayWidth: node.displayWidth,
                displayHeight: node.displayHeight
            },
            wasDirty: RED.nodes.dirty(),
            wasChanged: node.changed,
            changed: false
        };
        if (event.currentTarget.setPointerCapture) {
            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch (err) {
                // Window listeners remain the fallback for older browsers.
            }
        }
        document.body.classList.add("display-node-resizing");
        window.addEventListener("pointermove", moveResize, true);
        window.addEventListener("pointerup", stopResize, true);
        window.addEventListener("pointercancel", stopResize, true);
    }

    function moveResize(event) {
        const state = activeResize;
        if (!state || event.pointerId !== state.pointerId) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const dx = (event.clientX - state.clientX) / state.scale.x;
        const dy = (event.clientY - state.clientY) / state.scale.y;
        let left = state.left;
        let right = state.right;
        let top = state.top;
        let bottom = state.bottom;

        if (state.direction.includes("w")) left = Math.min(state.left + dx, state.right - MIN_WIDTH);
        if (state.direction.includes("e")) right = Math.max(state.right + dx, state.left + MIN_WIDTH);
        if (state.direction.includes("n")) top = Math.min(state.top + dy, state.bottom - MIN_HEIGHT);
        if (state.direction.includes("s")) bottom = Math.max(state.bottom + dy, state.top + MIN_HEIGHT);

        const node = state.node;
        node.displayWidth = Math.round(right - left);
        node.displayHeight = Math.round(bottom - top);
        node.x = Math.round((left + right) / 2);
        node.y = Math.round((top + bottom) / 2);
        node.w = node.displayWidth;
        node.h = node.displayHeight;
        node.resize = false;
        node.dirty = true;
        node.moved = true;
        state.changed = true;
        if (node.g && RED.nodes.group) {
            const group = RED.nodes.group(node.g);
            if (group) group.dirty = true;
        }
        RED.view.redraw();
    }

    function stopResize(event) {
        const state = activeResize;
        if (!state || (event && event.pointerId !== undefined && event.pointerId !== state.pointerId)) {
            return;
        }
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        activeResize = null;
        document.body.classList.remove("display-node-resizing");
        window.removeEventListener("pointermove", moveResize, true);
        window.removeEventListener("pointerup", stopResize, true);
        window.removeEventListener("pointercancel", stopResize, true);
        if (state.handle && state.handle.releasePointerCapture && state.handle.hasPointerCapture && state.handle.hasPointerCapture(state.pointerId)) {
            state.handle.releasePointerCapture(state.pointerId);
        }
        if (!state.changed) {
            if (!event || event.type === "pointerup") {
                lastResizeClick = {
                    nodeId: state.node.id,
                    direction: state.direction,
                    time: Date.now()
                };
            }
            return;
        }
        lastResizeClick = null;

        const node = state.node;
        const changes = {};
        ["x", "y", "displayWidth", "displayHeight"].forEach((property) => {
            if (node[property] !== state.original[property]) {
                changes[property] = state.original[property];
            }
        });
        node.changed = true;
        node.dirty = true;
        RED.history.push({
            t: "edit",
            node,
            changes,
            dirty: state.wasDirty,
            changed: state.wasChanged
        });
        RED.nodes.dirty(true);
        RED.events.emit("nodes:change", node);
        RED.view.redraw();
    }

    function decorateExisting() {
        if (!started || !RED.view.getActiveNodes) {
            return;
        }
        RED.view.getActiveNodes().forEach((node) => {
            if (node.type !== TYPE) return;
            const element = document.getElementById(node.id);
            if (element) decorate({ node, el: element });
        });
    }

    function onWorkspaceChange() {
        window.setTimeout(decorateExisting, 0);
    }

    function onNodeChange(node) {
        if (!node || node.type !== TYPE) return;
        const element = document.getElementById(node.id);
        if (!element) return;
        if (!element.__display) decorate({ node, el: element });
        seedCoreDimensions(node, element);
        node.dirty = true;
        syncLayout({ node, el: element });
    }

    function cleanup() {
        document.querySelectorAll(".display-node-enhanced").forEach((element) => {
            if (element.__display) {
                window.clearTimeout(element.__display.viewportTimer);
                window.clearTimeout(element.__display.zoomTimer);
                element.__display.header.group.remove();
                element.__display.header.bottomBorder.remove();
                element.__display.border.visual.remove();
                element.__display.border.hitTarget.remove();
                element.__display.foreignObject.remove();
                Object.values(element.__display.handles).forEach((handle) => handle.remove());
            }
            if (element.__mainRect__) {
                element.__mainRect__.classList.remove("display-node-core-body");
                element.__mainRect__.removeEventListener("pointerdown", beginNodeInteraction, true);
            }
            if (element.__textGroup__) {
                element.__textGroup__.style.display = "";
                element.__textGroup__.classList.remove("display-node-native-label");
            }
            if (element.__iconGroup__) {
                element.__iconGroup__.style.display = "";
                element.__iconGroup__.classList.remove("display-node-native-icon");
            }
            element.classList.remove("display-node-enhanced", "display-node-flat", "display-node-transparent", "display-node-hide-scrollbars", "display-node-interacting");
            delete element.__display;
            delete element.__displayNode__;
        });
    }

    function start() {
        if (started) {
            return;
        }
        started = true;
        RED.hooks.add(`viewAddNode.${HOOK_LABEL}`, decorate);
        RED.hooks.add(`viewRedrawNode.${HOOK_LABEL}`, syncLayout);
        RED.comms.subscribe("display/#", handleDisplayMessage);
        RED.events.on("workspace:change", onWorkspaceChange);
        RED.events.on("nodes:change", onNodeChange);
        window.addEventListener("message", onContentFrameWheel);
        window.addEventListener("keydown", onContentZoomModifier, true);
        window.addEventListener("keyup", onContentZoomModifier, true);
        window.addEventListener("blur", clearContentZoomModifier);
        window.setTimeout(decorateExisting, 0);
    }

    function stop() {
        if (!started) {
            return;
        }
        started = false;
        stopResize();
        endNodeInteraction();
        lastResizeClick = null;
        RED.hooks.remove(`*.${HOOK_LABEL}`);
        RED.comms.unsubscribe("display/#", handleDisplayMessage);
        RED.events.off("workspace:change", onWorkspaceChange);
        RED.events.off("nodes:change", onNodeChange);
        window.removeEventListener("message", onContentFrameWheel);
        window.removeEventListener("keydown", onContentZoomModifier, true);
        window.removeEventListener("keyup", onContentZoomModifier, true);
        window.removeEventListener("blur", clearContentZoomModifier);
        clearContentZoomModifier();
        cache.clear();
        cleanup();
    }

    function refreshNode(node) {
        if (!node) {
            return;
        }
        const element = document.getElementById(node.id);
        if (element && element.__display) {
            element.__display.lastMarkdown = null;
            element.__display.lastContentType = null;
            element.__display.lastAppearance = null;
        }
        node.dirty = true;
        RED.view.redraw();
    }

    window.DisplayNodeEditor = { start, stop, refreshNode, renderSource, renderPreview };
})(window);
