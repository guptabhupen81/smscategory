const { withAndroidManifest, withMainApplication, withSettingsGradle, withAppBuildGradle, withProjectBuildGradle } = require('@expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

// This plugin configures react-native-get-sms-android for Expo builds
const withSmsReader = (config) => {
  // Add Android permissions
  config = withAndroidManifest(config, async (config) => {
    const manifest = config.modResults.manifest;
    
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

  // Add to settings.gradle
  config = withSettingsGradle(config, (config) => {
    const newCode = `
include ':react-native-get-sms-android'
project(':react-native-get-sms-android').projectDir = new File(rootProject.projectDir, '../node_modules/react-native-get-sms-android/android')
`;
    
    if (!config.modResults.contents.includes('react-native-get-sms-android')) {
      config.modResults.contents = config.modResults.contents + newCode;
    }
    
    return config;
  });

  // Add to app/build.gradle dependencies
  config = withAppBuildGradle(config, (config) => {
    const newDependency = `    implementation project(':react-native-get-sms-android')`;
    
    if (!config.modResults.contents.includes('react-native-get-sms-android')) {
      config.modResults.contents = config.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n${newDependency}`
      );
    }
    
    return config;
  });

  // Add package import to MainApplication
  config = withMainApplication(config, (config) => {
    const mainApplication = config.modResults.contents;
    
    // Add import
    const importStatement = 'import com.react.SmsPackage;';
    if (!mainApplication.includes(importStatement)) {
      config.modResults.contents = mainApplication.replace(
        /import com\.facebook\.react\.ReactApplication;/,
        `import com.facebook.react.ReactApplication;\n${importStatement}`
      );
    }
    
    // Add package to getPackages
    const packageAddition = 'packages.add(new SmsPackage());';
    if (!config.modResults.contents.includes('SmsPackage()')) {
      // For Kotlin MainApplication
      if (config.modResults.contents.includes('override fun getPackages()')) {
        config.modResults.contents = config.modResults.contents.replace(
          /override fun getPackages\(\): List<ReactPackage>\s*\{/,
          `override fun getPackages(): List<ReactPackage> {\n            // SMS Reader Package`
        );
      }
    }
    
    return config;
  });
  
  return config;
};

module.exports = withSmsReader;
