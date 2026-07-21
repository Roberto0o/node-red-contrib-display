"use strict";

const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const test = require("node:test");
const register = require("../display.js");

function property(object, path) {
    if (!path) return object;
    return path.split(".").reduce((value, key) => value == null ? undefined : value[key], object);
}

function createRED(values = {}) {
    let Constructor;
    const publications = [];
    const contexts = new Map();
    const RED = {
        nodes: {
            registerType(type, ctor) {
                assert.equal(type, "display");
                Constructor = ctor;
            },
            createNode(node, config) {
                const emitter = new EventEmitter();
                node.id = config.id || "display-1";
                node.z = config.z || "flow-1";
                node.on = emitter.on.bind(emitter);
                node.emit = emitter.emit.bind(emitter);
                node.warn = () => {};
                if (!contexts.has(node.id)) contexts.set(node.id, {});
                node.context = () => ({
                    get(key) { return contexts.get(node.id)[key]; },
                    set(key, value) {
                        if (value === undefined) delete contexts.get(node.id)[key];
                        else contexts.get(node.id)[key] = value;
                    }
                });
            }
        },
        util: {
            cloneMessage(message) {
                return structuredClone(message);
            },
            evaluateNodeProperty(path, type, node, msg, callback) {
                let value;
                if (type === "msg") value = property(msg, path);
                if (type === "flow") value = property(values.flow, path);
                if (type === "global") value = property(values.global, path);
                if (type === "env") value = property(values.env, path);
                callback(null, value);
            }
        },
        comms: {
            publish(topic, message, retain) {
                publications.push({ topic, message, retain });
            }
        }
    };
    register(RED);
    return { RED, publications, create(config) { return new Constructor(config); } };
}

function wait(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

test("renders explicit and fallback scopes while preserving missing placeholders", async () => {
    const { RED } = createRED({
        flow: { room: "lab" },
        global: { site: { name: "North" } },
        env: { name: "A" }
    });
    const node = {};
    const template = "${msg.topic}|${payload.value}|${flow.room}|${global.site.name}|${env.name}|${missing}";
    const rendered = await register._test.renderTemplate(RED, node, template, {
        topic: "sensor",
        payload: { value: 42 }
    });
    assert.equal(rendered, "sensor|42|lab|North|A|${missing}");
});

test("formats non-string values safely", () => {
    assert.equal(register._test.formatValue({ ok: true }), '{"ok":true}');
    assert.equal(register._test.formatValue(Buffer.from("hello")), "hello");
    assert.equal(register._test.formatValue(12n), "12");
    assert.equal(register._test.parseMaxUpdates("bad"), 5);
    assert.equal(register._test.parseMaxUpdates(0), 0);
    assert.equal(register._test.parseRateInterval({}), 5000);
    assert.equal(register._test.parseRateInterval({ rateCount: 1, rateSeconds: 5, unlimitedUpdates: false }), 5000);
    assert.equal(register._test.parseRateInterval({ rateCount: 2, rateSeconds: 10, unlimitedUpdates: false }), 5000);
    assert.equal(register._test.parseRateInterval({ rateCount: 1, rateSeconds: 5, unlimitedUpdates: true }), 0);
    assert.equal(register._test.parseRateInterval({ maxUpdates: 20 }), 50);
});

test("deep-merges partial messages without losing unrelated nested values", () => {
    const merged = register._test.mergeMessages({
        temperature: 20,
        somethingJSON: { temperature: 18, humidity: 40 },
        untouched: true
    }, {
        status: "updated",
        somethingJSON: { temperature: 19 }
    });
    assert.deepEqual(merged, {
        temperature: 20,
        status: "updated",
        somethingJSON: { temperature: 19, humidity: 40 },
        untouched: true
    });
});

test("publishes the first input immediately and discards messages inside the cooldown", async () => {
    const harness = createRED();
    const node = harness.create({
        id: "card-1",
        template: "Value: ${msg.payload}",
        rateCount: 20,
        rateSeconds: 1,
        unlimitedUpdates: false
    });

    await wait(10);
    assert.equal(harness.publications.length, 1);
    assert.equal(harness.publications[0].topic, "display/card-1");
    assert.equal(harness.publications[0].retain, true);
    assert.equal(harness.publications[0].message.contentType, "markdown");
    assert.equal(harness.publications[0].message.markdown, "Value: ${msg.payload}");

    node.emit("input", { payload: 1 }, null, () => {});
    await wait(5);
    let updates = harness.publications.filter((item) => item.retain);
    assert.equal(updates.length, 2);
    assert.equal(updates[1].message.markdown, "Value: 1");

    node.emit("input", { payload: 2 }, null, () => {});
    node.emit("input", { payload: 3 }, null, () => {});
    await wait(70);

    updates = harness.publications.filter((item) => item.retain);
    assert.equal(updates.length, 2);

    node.emit("input", { payload: 4 }, null, () => {});
    await wait(5);
    updates = harness.publications.filter((item) => item.retain);
    assert.equal(updates.length, 3);
    assert.equal(updates[2].message.markdown, "Value: 4");

    node.emit("close");
    assert.equal(harness.publications.at(-1).retain, false);
    assert.equal(harness.publications.at(-1).message.clear, true);
});

test("discarded messages do not change remembered values", async () => {
    const harness = createRED();
    const node = harness.create({
        id: "remember-rate-card",
        template: "${msg.temperature}|${msg.status}",
        rememberValues: true,
        rateCount: 20,
        rateSeconds: 1,
        unlimitedUpdates: false
    });

    await wait(5);
    node.emit("input", { temperature: 21 }, null, () => {});
    await wait(5);
    node.emit("input", { status: "ignored" }, null, () => {});
    await wait(60);
    node.emit("input", { temperature: 22 }, null, () => {});
    await wait(5);

    assert.equal(harness.publications.at(-1).message.markdown, "22|${msg.status}");
});

test("unlimited mode accepts back-to-back messages", async () => {
    const harness = createRED();
    const node = harness.create({
        id: "unlimited-card",
        template: "${msg.payload}",
        rateCount: 1,
        rateSeconds: 5,
        unlimitedUpdates: true
    });

    await wait(5);
    node.emit("input", { payload: 1 }, null, () => {});
    node.emit("input", { payload: 2 }, null, () => {});
    await wait(5);

    const updates = harness.publications.filter((item) => item.retain);
    assert.deepEqual(updates.map((item) => item.message.markdown), ["${msg.payload}", "1", "2"]);
});

test("publishes HTML mode so the editor uses sanitized direct rendering", async () => {
    const harness = createRED();
    harness.create({
        id: "html-card",
        template: "<strong>${msg.value}</strong>",
        contentType: "html",
        maxUpdates: 0
    });
    await wait(5);
    assert.equal(harness.publications.at(-1).message.contentType, "html");
    assert.equal(harness.publications.at(-1).message.markdown, "<strong>${msg.value}</strong>");
});

test("remember mode keeps partial values and restores them for a redeployed node", async () => {
    const harness = createRED();
    const config = {
        id: "remember-card",
        template: "${msg.temperature}|${msg.status}|${msg.somethingJSON.temperature}|${msg.somethingJSON.humidity}",
        rememberValues: true,
        maxUpdates: 0
    };
    const node = harness.create(config);
    await wait(5);
    node.emit("input", {
        temperature: 21,
        somethingJSON: { temperature: 18, humidity: 44 }
    }, null, () => {});
    await wait(5);
    node.emit("input", {
        status: "new",
        somethingJSON: { temperature: 19 }
    }, null, () => {});
    await wait(5);
    assert.equal(harness.publications.at(-1).message.markdown, "21|new|19|44");

    node.emit("close");
    harness.create(config);
    await wait(5);
    assert.equal(harness.publications.at(-1).message.markdown, "21|new|19|44");
});

test("snapshot mode resets placeholders missing from a new message", async () => {
    const harness = createRED();
    const node = harness.create({
        id: "snapshot-card",
        template: "${msg.temperature}|${msg.status}",
        rememberValues: false,
        maxUpdates: 0
    });
    await wait(5);
    node.emit("input", { temperature: 21 }, null, () => {});
    await wait(5);
    node.emit("input", { status: "new" }, null, () => {});
    await wait(5);
    assert.equal(harness.publications.at(-1).message.markdown, "${msg.temperature}|new");
});

test("turning remember mode off clears previously stored message context", async () => {
    const harness = createRED();
    const base = { id: "toggle-card", template: "${msg.temperature}", maxUpdates: 0 };
    const remembered = harness.create({ ...base, rememberValues: true });
    await wait(5);
    remembered.emit("input", { temperature: 25 }, null, () => {});
    await wait(5);
    remembered.emit("close");

    const snapshot = harness.create({ ...base, rememberValues: false });
    await wait(5);
    assert.equal(harness.publications.at(-1).message.markdown, "${msg.temperature}");
    snapshot.emit("close");

    harness.create({ ...base, rememberValues: true });
    await wait(5);
    assert.equal(harness.publications.at(-1).message.markdown, "${msg.temperature}");
});
