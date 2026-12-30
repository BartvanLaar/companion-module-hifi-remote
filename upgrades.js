/**
 * 1.1.9: the single volume step became separate steps for up and down. Both
 * start at the old value, so existing buttons keep working the same way.
 */
function splitVolumeStep(_context, { config }) {
  if (!config || config.volumeStepDb === undefined) {
    return { updatedConfig: null, updatedActions: [], updatedFeedbacks: [] };
  }

  const { volumeStepDb, ...rest } = config;
  return {
    updatedConfig: {
      ...rest,
      volumeUpStepDb: rest.volumeUpStepDb ?? volumeStepDb,
      volumeDownStepDb: rest.volumeDownStepDb ?? volumeStepDb,
    },
    updatedActions: [],
    updatedFeedbacks: [],
  };
}

// Upgrade scripts run in order and can never be removed once released
module.exports = [splitVolumeStep];
