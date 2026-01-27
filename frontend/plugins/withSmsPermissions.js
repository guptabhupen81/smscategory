const { withAndroidManifest, withInfoPlist } = require('@expo/config-plugins');

// This plugin adds SMS permissions to Android
const withSmsPermissions = (config) => {
  // Add Android permissions
  config = withAndroidManifest(config, async (config) => {
    const manifest = config.modResults.manifest;
    
    // Ensure permissions array exists
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
    
    const permissions = [
      'android.permission.READ_SMS',
      'android.permission.RECEIVE_SMS',
    ];
    
    permissions.forEach(permission => {
      const exists = manifest['uses-permission'].some(
        p => p.$?.['android:name'] === permission
      );
      if (!exists) {
        manifest['uses-permission'].push({
          $: { 'android:name': permission }
        });
      }
    });
    
    return config;
  });
  
  return config;
};

module.exports = withSmsPermissions;
