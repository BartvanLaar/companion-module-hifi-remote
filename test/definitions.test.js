const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const { createInstance, runAction, runFeedback } = require("./helpers");

describe("feedbacks", () => {
  let context;
  afterEach(async () => {
    await context?.cleanup();
    context = null;
  });

  it("are all boolean feedbacks with a description and default style", async () => {
    context = await createInstance();
    for (const [id, feedback] of Object.entries(
      context.instance.feedbackDefinitions,
    )) {
      assert.equal(feedback.type, "boolean", id);
      assert.ok(feedback.description, id);
      assert.ok(Object.keys(feedback.defaultStyle).length > 0, id);
    }
  });

  it("return false before the first status is known", async () => {
    context = await createInstance({ host: "" });
    for (const id of Object.keys(context.instance.feedbackDefinitions)) {
      assert.equal(await runFeedback(context.instance, id), false, id);
    }
  });

  it("reflect the player state", async () => {
    context = await createInstance();
    const { instance, player } = context;
    Object.assign(player, {
      state: "play",
      shuffle: 1,
      repeat: 1,
      service: "Bluetooth",
      mute: 1,
    });
    await instance.updateDeviceStatusAsync();

    const expected = {
      playbackState: true,
      isShuffleEnabled: true,
      isRepeatEnabled: true,
      isRepeatCurrentTrack: true,
      isRepeatCurrentQueue: false,
      isStreamEnabled: false,
      isSpotifyEnabled: false,
      isBluetoothEnabled: true,
      isMuted: true,
    };
    for (const [id, value] of Object.entries(expected)) {
      assert.equal(await runFeedback(instance, id), value, id);
    }
  });

  describe("activeStream", () => {
    it("is true only for the stream that was started", async () => {
      context = await createInstance();
      context.instance.currentStream = "https://radio.example/a";
      assert.equal(
        await runFeedback(context.instance, "activeStream", {
          stream: "https://radio.example/a",
        }),
        true,
      );
      assert.equal(
        await runFeedback(context.instance, "activeStream", {
          stream: "https://radio.example/b",
        }),
        false,
      );
    });

    it("parses variables in the stream URL", async () => {
      context = await createInstance();
      context.instance.currentStream = "https://radio.example/a";
      const result = await runFeedback(
        context.instance,
        "activeStream",
        { stream: "$(internal:station)" },
        { "internal:station": "https://radio.example/a" },
      );
      assert.equal(result, true);
    });

    it("is false while the player is unreachable", async () => {
      context = await createInstance();
      const { instance, player } = context;
      await runAction(instance, "setStream", {
        selectedStreamUrl: "https://radio.example/a",
      });
      player.online = false;
      await instance.updateDeviceStatusAsync();
      assert.equal(
        await runFeedback(instance, "activeStream", {
          stream: "https://radio.example/a",
        }),
        false,
      );
      assert.ok(
        instance.feedbackChecks.at(-1).feedbackIds.includes("activeStream"),
      );

      // The stream we started is remembered for when the player is back
      player.online = true;
      await instance.updateDeviceStatusAsync();
      assert.equal(
        await runFeedback(instance, "activeStream", {
          stream: "https://radio.example/a",
        }),
        true,
      );
    });
  });

  describe("playState", () => {
    const playStates = async (instance) => ({
      playing: await runFeedback(instance, "playState", { state: "playing" }),
      paused: await runFeedback(instance, "playState", { state: "paused" }),
      stopped: await runFeedback(instance, "playState", { state: "stopped" }),
    });

    for (const [state, expected] of [
      ["play", { playing: true, paused: false, stopped: false }],
      ["stream", { playing: true, paused: false, stopped: false }],
      ["pause", { playing: false, paused: true, stopped: false }],
      ["stop", { playing: false, paused: false, stopped: true }],
      ["connecting", { playing: false, paused: false, stopped: false }],
    ]) {
      it(`matches the player state "${state}"`, async () => {
        context = await createInstance();
        const { instance, player } = context;
        player.state = state;
        await instance.updateDeviceStatusAsync();
        assert.deepEqual(await playStates(instance), expected);
      });
    }

    it("shows paused and stopped as soon as the command is sent", async () => {
      context = await createInstance();
      const { instance } = context;
      instance.isPlaying = true;
      await runAction(instance, "pause");
      assert.equal((await playStates(instance)).paused, true);
      await runAction(instance, "stopPlayback");
      assert.equal((await playStates(instance)).stopped, true);
      assert.ok(
        instance.feedbackChecks.some((check) =>
          check.feedbackIds.includes("playState"),
        ),
      );
    });

    it("is false for every state once the player is unreachable", async () => {
      context = await createInstance();
      const { instance, player } = context;
      player.state = "stop";
      await instance.updateDeviceStatusAsync();
      player.online = false;
      await instance.updateDeviceStatusAsync();
      assert.deepEqual(await playStates(instance), {
        playing: false,
        paused: false,
        stopped: false,
      });
    });
  });

  it("stream URL options accept variables", async () => {
    context = await createInstance();
    const urlOptions = [
      context.instance.actionDefinitions.setStream.options[0],
      context.instance.feedbackDefinitions.activeStream.options[0],
    ];
    for (const option of urlOptions) {
      assert.equal(option.useVariables, true, option.id);
      // A regex is checked against the unparsed text, e.g. $(internal:x)
      assert.equal(option.regex, undefined, option.id);
    }
  });
});

describe("presets", () => {
  let context;
  afterEach(async () => {
    await context?.cleanup();
    context = null;
  });

  it("only reference existing actions and feedbacks", async () => {
    context = await createInstance();
    const { actionDefinitions, feedbackDefinitions, presetDefinitions } =
      context.instance;

    assert.ok(Object.keys(presetDefinitions).length > 0);
    for (const [id, preset] of Object.entries(presetDefinitions)) {
      for (const step of preset.steps) {
        for (const action of [...step.down, ...step.up]) {
          assert.ok(actionDefinitions[action.actionId], `${id}: action`);
        }
      }
      for (const feedback of preset.feedbacks) {
        assert.ok(feedbackDefinitions[feedback.feedbackId], `${id}: feedback`);
      }
    }
  });
});

describe("stream presets", () => {
  let context;
  afterEach(async () => {
    await context?.cleanup();
    context = null;
  });

  const streamPresets = (instance) =>
    Object.values(instance.presetDefinitions).filter(
      (preset) => preset.category === "Streams",
    );

  const MY_STREAMS =
    "Jazz=https://jazz.example/live; Rock = https://rock.example/stream?q=1&b=2";

  it("has no built-in stations", async () => {
    context = await createInstance();
    assert.deepEqual(streamPresets(context.instance), []);
  });

  it("creates a button for each configured stream", async () => {
    context = await createInstance({ streamPresets: MY_STREAMS });
    const presets = streamPresets(context.instance);
    assert.deepEqual(
      presets.map((preset) => [
        preset.name,
        preset.style.text,
        preset.steps[0].down[0].options.selectedStreamUrl,
      ]),
      [
        ["Jazz", "Jazz", "https://jazz.example/live"],
        ["Rock", "Rock", "https://rock.example/stream?q=1&b=2"],
      ],
    );
  });

  it("start the stream and light up for that same stream", async () => {
    context = await createInstance({ streamPresets: MY_STREAMS });
    for (const preset of streamPresets(context.instance)) {
      const action = preset.steps[0].down[0];
      const feedback = preset.feedbacks[0];
      assert.equal(action.actionId, "setStream", preset.name);
      assert.equal(feedback.feedbackId, "activeStream", preset.name);
      assert.equal(
        feedback.options.stream,
        action.options.selectedStreamUrl,
        preset.name,
      );
    }
  });

  it("light up after the preset's stream was started", async () => {
    context = await createInstance({ streamPresets: MY_STREAMS });
    const { instance } = context;
    const [, rock] = streamPresets(instance);
    const action = rock.steps[0].down[0];
    await runAction(instance, action.actionId, action.options);
    assert.equal(
      await runFeedback(instance, "activeStream", rock.feedbacks[0].options),
      true,
    );
  });

  it("are updated when the config changes", async () => {
    context = await createInstance({ streamPresets: MY_STREAMS });
    const { instance } = context;
    await instance.configUpdated({
      ...instance.config,
      streamPresets: "Talk=https://talk.example/live",
    });
    assert.deepEqual(
      streamPresets(instance).map((preset) => preset.name),
      ["Talk"],
    );
  });

  it("pass the station name and logo to the action", async () => {
    context = await createInstance({
      streamPresets:
        "Jazz=https://jazz.example/live|https://jazz.example/logo.png; Rock=https://rock.example/live",
    });
    assert.deepEqual(
      streamPresets(context.instance).map(
        (preset) => preset.steps[0].down[0].options,
      ),
      [
        {
          selectedStreamUrl: "https://jazz.example/live",
          stationName: "Jazz",
          imageUrl: "https://jazz.example/logo.png",
        },
        {
          selectedStreamUrl: "https://rock.example/live",
          stationName: "Rock",
          imageUrl: "",
        },
      ],
    );
  });

  it("skips invalid entries with a warning", async () => {
    context = await createInstance({
      streamPresets:
        "Jazz=https://jazz.example/live; no-url; =https://x.example; Ftp=ftp://x.example; ;",
    });
    const { instance } = context;
    assert.deepEqual(
      streamPresets(instance).map((preset) => preset.name),
      ["Jazz"],
    );
    const warnings = instance.logs.filter((log) => log.level === "warn");
    assert.equal(warnings.length, 3);
    assert.ok(warnings.every((log) => /Name=https/.test(log.message)));
  });

  it("show the volume of this connection", async () => {
    context = await createInstance();
    const preset = context.instance.presetDefinitions.showVolume;
    assert.match(preset.style.text, /\$\(hifi-remote:volume\)/);
  });
});

describe("parseStreamPresets", () => {
  const { parseStreamPresets } = require("../presets");

  it("returns nothing for an empty field", () => {
    assert.deepEqual(parseStreamPresets(""), {
      streams: [],
      invalidEntries: [],
    });
    assert.deepEqual(parseStreamPresets(undefined).streams, []);
  });

  it("splits on the first = only", () => {
    assert.deepEqual(parseStreamPresets("A=http://a.example/?x=1=2").streams, [
      { label: "A", url: "http://a.example/?x=1=2" },
    ]);
  });

  it("reads an optional logo URL after a |", () => {
    assert.deepEqual(
      parseStreamPresets("A = https://a.example/live | https://a.example/l.png")
        .streams,
      [
        {
          label: "A",
          url: "https://a.example/live",
          image: "https://a.example/l.png",
        },
      ],
    );
  });

  it("rejects invalid logo URLs", () => {
    for (const entry of [
      "A=https://a.example|ftp://a.example/l.png",
      "A=https://a.example|",
      "A=https://a.example|https://a.example/l.png|https://x.example",
    ]) {
      assert.deepEqual(parseStreamPresets(entry), {
        streams: [],
        invalidEntries: [entry],
      });
    }
  });

  it("trims names and URLs", () => {
    assert.deepEqual(
      parseStreamPresets("  My Radio  =  https://r.example  ").streams,
      [{ label: "My Radio", url: "https://r.example" }],
    );
  });
});

describe("upgrade scripts", () => {
  const [splitVolumeStep] = require("../upgrades");
  const upgrade = (config) =>
    splitVolumeStep({}, { config, actions: [], feedbacks: [] }).updatedConfig;

  it("copies the single volume step to both the up and down step", () => {
    assert.deepEqual(upgrade({ host: "living.local", volumeStepDb: 4 }), {
      host: "living.local",
      volumeUpStepDb: 4,
      volumeDownStepDb: 4,
    });
  });

  it("leaves configs without the single volume step alone", () => {
    assert.equal(upgrade(null), null);
    assert.equal(upgrade({ volumeUpStepDb: 3, volumeDownStepDb: 1 }), null);
  });
});

describe("variables", () => {
  let context;
  afterEach(async () => {
    await context?.cleanup();
    context = null;
  });

  it("are all set at startup", async () => {
    context = await createInstance({ host: "" });
    const { variableDefinitions, variableValues } = context.instance;
    for (const { variableId } of variableDefinitions) {
      assert.ok(variableId in variableValues, variableId);
    }
  });

  it("only set values for defined variables", async () => {
    context = await createInstance();
    await context.instance.updateDeviceStatusAsync();
    const defined = context.instance.variableDefinitions.map(
      (v) => v.variableId,
    );
    for (const id of Object.keys(context.instance.variableValues)) {
      assert.ok(defined.includes(id), id);
    }
  });
});
