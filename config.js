const { Regex } = require("@companion-module/base");

const DEFAULTS = Object.freeze({
  host: "",
  port: 11000,
  pollIntervalSeconds: 5,
  volumeUpStepDb: 2,
  volumeDownStepDb: 2,
  resendVolumeOnSourceChange: false,
  streamPresets: "",
});

module.exports = {
  DEFAULTS,
  GetConfigurationFields,
  SetConfigurationFieldDefaultValues,
};

function SetConfigurationFieldDefaultValues(self, config) {
  config.host = (config.host || DEFAULTS.host).trim();
  config.port ||= DEFAULTS.port;
  config.pollIntervalSeconds ||= DEFAULTS.pollIntervalSeconds;
  config.volumeUpStepDb ||= DEFAULTS.volumeUpStepDb;
  config.volumeDownStepDb ||= DEFAULTS.volumeDownStepDb;
  config.resendVolumeOnSourceChange ??= DEFAULTS.resendVolumeOnSourceChange;
  config.streamPresets = (
    config.streamPresets || DEFAULTS.streamPresets
  ).trim();
  return config;
}

function GetConfigurationFields(self) {
  return [
    {
      id: "host",
      type: "textinput",
      label: "Player Hostname or IP Address",
      default: DEFAULTS.host,
      regex: Regex.HOSTNAME,
      required: true,
    },
    {
      id: "port",
      type: "number",
      label: "Player API Port",
      default: DEFAULTS.port,
      min: 1,
      max: 65535,
    },
    {
      id: "pollIntervalSeconds",
      type: "number",
      label: "Reconnect / Fallback Poll Interval (seconds)",
      tooltip:
        "Status updates are pushed by the player instantly. This interval is only used to retry while the player is unreachable, or to poll players that don't support instant updates (at most every 30 seconds).",
      default: DEFAULTS.pollIntervalSeconds,
      min: 1,
      max: 3600,
    },
    {
      id: "volumeUpStepDb",
      type: "number",
      label: "Volume increase step (dB)",
      default: DEFAULTS.volumeUpStepDb,
      min: 1,
      max: 10,
    },
    {
      id: "volumeDownStepDb",
      type: "number",
      label: "Volume decrease step (dB)",
      default: DEFAULTS.volumeDownStepDb,
      min: 1,
      max: 10,
    },
    {
      id: "resendVolumeOnSourceChange",
      type: "checkbox",
      label: "Re-send volume after a source change",
      tooltip:
        "Turn this on if your player stays silent after switching source, e.g. between TV and radio, until you change the volume. The current volume is sent again shortly after each switch. Nothing is sent while the player is muted.",
      default: DEFAULTS.resendVolumeOnSourceChange,
    },
    {
      id: "streamPresets",
      type: "textinput",
      label: "Stream presets",
      tooltip:
        "Your own stations, as Name=URL separated by semicolons, e.g. My Radio=https://radio.example/live; Jazz=https://jazz.example/stream. Add |LogoURL after the URL to show the station logo on the player, e.g. Jazz=https://jazz.example/stream|https://jazz.example/logo.png. Each one becomes a button in the Presets tab under Streams.",
      default: DEFAULTS.streamPresets,
    },
  ];
}
