const fs = require('node:fs');
const path = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

const HOUR = 60 * 60 * 1000;

/**
 * expo-widgets never lets Android redraw a widget on its own (updatePeriodMillis="0"), so the word would only
 * change when the app is opened. This sets it to one hour. List it BEFORE expo-widgets in app.json: of these
 * steps the one listed first runs last, and this one needs the files expo-widgets writes.
 */
module.exports = (config) =>
  withDangerousMod(config, ['android', (config) => {
    const folder = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res/xml');
    const files = fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => name.endsWith('_widget_info.xml')) : [];
    if (files.length === 0) throw new Error('with-hourly-widgets: no widget files. Is it listed before expo-widgets in app.json?');
    for (const name of files) {
      const file = path.join(folder, name);
      const before = fs.readFileSync(file, 'utf8');
      const after = before.replace(/updatePeriodMillis="\d+"/, `updatePeriodMillis="${HOUR}"`);
      if (after === before && !before.includes(`updatePeriodMillis="${HOUR}"`)) throw new Error(`with-hourly-widgets: ${name} has no updatePeriodMillis.`);
      fs.writeFileSync(file, after);
    }
    return config;
  }]);
