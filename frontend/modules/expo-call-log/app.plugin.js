const { withAndroidManifest, createRunOncePlugin } = require('@expo/config-plugins');

const PACKAGE_NAME = 'expo-call-log';

// Add READ_CALL_LOG permission to AndroidManifest
const withCallLogPermission = (config) => {
  return withAndroidManifest(config, async (config) => {
    const manifest = config.modResults.manifest;
    
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
    
    const permission = 'android.permission.READ_CALL_LOG';
    const exists = manifest['uses-permission'].some(
      p => p.$?.['android:name'] === permission
    );
    
    if (!exists) {
      manifest['uses-permission'].push({
        $: { 'android:name': permission }
      });
    }
    
    return config;
  });
};

module.exports = createRunOncePlugin(withCallLogPermission, PACKAGE_NAME, '1.0.0');
