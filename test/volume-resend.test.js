const { describe, it, afterEach } = require("node:test");
const assert = require("node:assert/strict");

const { createInstance, runAction, waitFor } = require("./helpers");

const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

describe("re-sending the volume after a source change", () => {
  let context;
  afterEach(async () => {
    await context?.cleanup();
    context = null;
  });

  async function setup(config = { resendVolumeOnSourceChange: true }) {
    context = await createInstance(config);
    context.instance.volumeResendDelayMs = 20;
    await waitFor(() => context.player.waitingLongPolls === 1);
    return context;
  }

  function switchTo(player, service, inputId = "") {
    player.service = service;
    player.inputId = inputId;
    player.changed();
  }

  it("re-sends the current volume once when the source changes", async () => {
    const { player } = await setup();
    switchTo(player, "Capture", "input4");
    await waitFor(() => player.paths.length > 0);
    await settle();
    assert.deepEqual(player.paths, ["/Volume?level=30"]);
  });

  it("re-sends it after starting a stream from Companion", async () => {
    const { instance, player } = await setup();
    const url = "https://radio.example/live";
    await runAction(instance, "setStream", { selectedStreamUrl: url });
    await waitFor(() => player.paths.length > 1);
    assert.equal(player.paths[1], "/Volume?level=30");
  });

  it("re-sends it when switching between two inputs", async () => {
    const { player } = await setup();
    switchTo(player, "Capture", "input2");
    await waitFor(() => player.paths.length === 1);
    switchTo(player, "Capture", "input4");
    await waitFor(() => player.paths.length === 2);
  });

  it("does nothing when the setting is off", async () => {
    const { player } = await setup({});
    switchTo(player, "Capture", "input4");
    await settle();
    assert.deepEqual(player.paths, []);
  });

  it("does nothing on the first status or when the source stays the same", async () => {
    const { player } = await setup();
    player.title = "Next song";
    player.changed();
    await settle();
    assert.deepEqual(player.paths, []);
  });

  it("does nothing when the player is muted or has a fixed volume", async () => {
    const { player } = await setup();
    player.mute = 1;
    switchTo(player, "Capture", "input4");
    await settle();
    player.mute = 0;
    player.volume = -1;
    switchTo(player, "Bluetooth");
    await settle();
    assert.deepEqual(player.paths, []);
  });

  it("does not override a volume change made right after the switch", async () => {
    const { instance, player } = await setup();
    switchTo(player, "Capture", "input4");
    await waitFor(() => instance.playbackSource === "capture");
    await runAction(instance, "volumeUp");
    await settle();
    assert.deepEqual(player.paths, ["/Volume?db=2"]);
  });

  it("sends nothing after the module is stopped", async () => {
    const { instance, player } = await setup();
    switchTo(player, "Capture", "input4");
    await waitFor(() => instance.playbackSource === "capture");
    await instance.destroy();
    await settle();
    assert.deepEqual(player.paths, []);
  });
});
