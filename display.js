"use strict";

const PLACEHOLDER = /\$\{([^{}]+)\}/g;
const REMEMBERED_MESSAGE_KEY = "displayRememberedMessage";

function hasValue(value) {
    return value !== undefined;
}

function formatValue(value) {
    if (typeof value === "string") {
        return value;
    }
    if (Buffer.isBuffer(value)) {
        return value.toString();
    }
    if (value instanceof Date) {
        return value.toISOString();
    }
    if (typeof value === "bigint") {
        return value.toString();
    }
    if (typeof value === "number" || typeof value === "boolean" || value === null) {
        return String(value);
    }
    try {
        const json = JSON.stringify(value);
        return json === undefined ? String(value) : json;
    } catch (err) {
        return String(value);
    }
}

function evaluate(RED, node, type, property, msg) {
    return new Promise((resolve) => {
        try {
            RED.util.evaluateNodeProperty(property, type, node, msg, (err, value) => {
                resolve(err ? { found: false } : { found: hasValue(value), value });
            });
        } catch (err) {
            resolve({ found: false });
        }
    });
}

async function resolveExpression(RED, node, expression, msg) {
    const value = expression.trim();
    if (!value) {
        return { found: false };
    }

    const explicit = /^(msg|flow|global|env)(?:\.(.+))?$/.exec(value);
    if (explicit) {
        const type = explicit[1];
        const property = explicit[2];
        if (type === "msg" && property === undefined) {
            return { found: true, value: msg };
        }
        if (!property) {
            return { found: false };
        }
        return evaluate(RED, node, type, property, msg);
    }

    for (const type of ["msg", "flow", "global", "env"]) {
        const result = await evaluate(RED, node, type, value, msg);
        if (result.found) {
            return result;
        }
    }
    return { found: false };
}

async function renderTemplate(RED, node, template, msg) {
    const source = typeof template === "string" ? template : "";
    const matches = Array.from(source.matchAll(PLACEHOLDER));
    if (!matches.length) {
        return source;
    }

    const replacements = await Promise.all(matches.map(async (match) => {
        const result = await resolveExpression(RED, node, match[1], msg || {});
        return result.found ? formatValue(result.value) : match[0];
    }));

    let index = 0;
    return source.replace(PLACEHOLDER, () => replacements[index++]);
}

function parseMaxUpdates(value) {
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 ? number : 5;
}

function parseRateInterval(config) {
    const hasNewRate = Object.prototype.hasOwnProperty.call(config, "rateCount") ||
        Object.prototype.hasOwnProperty.call(config, "rateSeconds") ||
        Object.prototype.hasOwnProperty.call(config, "unlimitedUpdates");
    if (hasNewRate) {
        const unlimited = config.unlimitedUpdates === true || config.unlimitedUpdates === "true";
        if (unlimited) return 0;
        const countValue = Number(config.rateCount);
        const secondsValue = Number(config.rateSeconds);
        const count = Number.isFinite(countValue) && countValue > 0 ? countValue : 1;
        const seconds = Number.isFinite(secondsValue) && secondsValue > 0 ? secondsValue : 5;
        return seconds * 1000 / count;
    }
    if (Object.prototype.hasOwnProperty.call(config, "maxUpdates")) {
        const legacyRate = parseMaxUpdates(config.maxUpdates);
        return legacyRate > 0 ? 1000 / legacyRate : 0;
    }
    return 5000;
}

function isPlainObject(value) {
    if (!value || Object.prototype.toString.call(value) !== "[object Object]") {
        return false;
    }
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}

function mergeMessages(previous, incoming) {
    const target = isPlainObject(previous) ? previous : {};
    if (!isPlainObject(incoming)) {
        return target;
    }
    Object.keys(incoming).forEach((key) => {
        if (key === "__proto__" || key === "prototype" || key === "constructor") {
            return;
        }
        const nextValue = incoming[key];
        if (isPlainObject(nextValue) && isPlainObject(target[key])) {
            target[key] = mergeMessages(target[key], nextValue);
        } else if (isPlainObject(nextValue)) {
            target[key] = mergeMessages({}, nextValue);
        } else {
            target[key] = nextValue;
        }
    });
    return target;
}

module.exports = function registerDisplayNode(RED) {
    function DisplayNode(config) {
        RED.nodes.createNode(this, config);
        const node = this;
        const editorId = node._alias || node.id;
        const topic = `display/${editorId}`;
        const rememberValues = config.rememberValues !== false && config.rememberValues !== "false";
        const interval = parseRateInterval(config);
        let nextInputAllowedAt = 0;
        let renderSequence = 0;
        let lastPublishedSequence = 0;
        let rememberedMessage = {};
        if (rememberValues && typeof node.context === "function") {
            try {
                rememberedMessage = node.context().get(REMEMBERED_MESSAGE_KEY) || {};
            } catch (err) {
                rememberedMessage = {};
            }
        }
        let latestMessage = rememberedMessage;
        let closed = false;

        node.name = config.name || "";
        node.template = typeof config.template === "string" ? config.template : "";
        node.contentType = config.contentType === "html" ? "html" : "markdown";

        function cloneMessage(message) {
            try {
                return RED.util.cloneMessage(message);
            } catch (err) {
                return message;
            }
        }

        function persistRememberedMessage() {
            if (typeof node.context !== "function") {
                return;
            }
            try {
                node.context().set(REMEMBERED_MESSAGE_KEY, rememberValues ? rememberedMessage : undefined);
            } catch (err) {
                // Async-only context stores cannot be used synchronously. The live
                // in-memory accumulator continues to work for this deployment.
            }
        }

        if (!rememberValues) {
            persistRememberedMessage();
        }

        function publish(markdown) {
            if (closed) {
                return;
            }
            RED.comms.publish(topic, {
                id: editorId,
                z: node.z,
                name: node.name,
                template: node.template,
                contentType: node.contentType,
                markdown,
                updatedAt: Date.now()
            }, true);
        }

        async function renderMessage(message) {
            const ownSequence = ++renderSequence;
            try {
                const markdown = await renderTemplate(RED, node, node.template, message);
                if (!closed && ownSequence > lastPublishedSequence) {
                    lastPublishedSequence = ownSequence;
                    publish(markdown);
                }
            } catch (err) {
                node.warn(`Could not update display: ${err.message}`);
            }
        }

        node.on("input", (msg, send, done) => {
            const now = Date.now();
            if (interval > 0 && now < nextInputAllowedAt) {
                if (done) {
                    done();
                }
                return;
            }
            if (interval > 0) {
                nextInputAllowedAt = now + interval;
            }
            const incoming = cloneMessage(msg);
            if (rememberValues) {
                rememberedMessage = mergeMessages(rememberedMessage, incoming);
                latestMessage = cloneMessage(rememberedMessage);
                persistRememberedMessage();
            } else {
                latestMessage = incoming;
            }
            void renderMessage(latestMessage);
            if (done) {
                done();
            }
        });

        node.on("close", () => {
            closed = true;
            RED.comms.publish(topic, { id: editorId, clear: true }, false);
        });

        void renderMessage(latestMessage);
    }

    RED.nodes.registerType("display", DisplayNode);
};

module.exports._test = {
    formatValue,
    mergeMessages,
    parseMaxUpdates,
    parseRateInterval,
    renderTemplate,
    resolveExpression
};
