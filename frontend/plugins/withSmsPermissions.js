const { 
  withAndroidManifest, 
  withSettingsGradle, 
  withAppBuildGradle,
  withMainApplication,
  createRunOncePlugin
} = require('@expo/config-plugins');

const pkg = require('react-native-get-sms-android/package.json');

// Add SMS permissions to AndroidManifest
const withSmsPermissions = (config) => {
  return withAndroidManifest(config, async (config) => {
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
};

// Add native module to settings.gradle
const withSmsSettingsGradle = (config) => {
  return withSettingsGradle(config, (config) => {
    const contents = config.modResults.contents;
    
    const smsInclude = `include ':react-native-get-sms-android'`;
    const smsProjectDir = `project(':react-native-get-sms-android').projectDir = new File(rootProject.projectDir, '../node_modules/react-native-get-sms-android/android')`;
    
    if (!contents.includes('react-native-get-sms-android')) {
      config.modResults.contents = contents + `\n${smsInclude}\n${smsProjectDir}\n`;
    }
    
    return config;
  });
};

// Add dependency to app/build.gradle
const withSmsBuildGradle = (config) => {
  return withAppBuildGradle(config, (config) => {
    const contents = config.modResults.contents;
    
    const dependency = `implementation project(':react-native-get-sms-android')`;
    
    if (!contents.includes('react-native-get-sms-android')) {
      // Find dependencies block and add our dependency
      const dependenciesRegex = /dependencies\s*\{/;
      config.modResults.contents = contents.replace(
        dependenciesRegex,
        `dependencies {\n    ${dependency}`
      );
    }
    
    return config;
  });
};

// Register SMS package in MainApplication
const withSmsMainApplication = (config) => {
  return withMainApplication(config, (config) => {
    let contents = config.modResults.contents;
    
    // Check if it's Kotlin or Java
    const isKotlin = config.modResults.language === 'kt';
    
    if (isKotlin) {
      // Add import for Kotlin
      const importLine = 'import com.react.SmsPackage';
      if (!contents.includes(importLine)) {
        contents = contents.replace(
          /^(package .+)$/m,
          `$1\n\n${importLine}`
        );
      }
      
      // Add package to list - handle new expo Kotlin syntax
      if (!contents.includes('SmsPackage()')) {
        // Try to find the packages list in various formats
        if (contents.includes('PackageList(this).packages')) {
          // New Expo format
          contents = contents.replace(
            /PackageList\(this\)\.packages/,
            'PackageList(this).packages.apply { add(SmsPackage()) }'
          );
        }
      }
    } else {
      // Add import for Java
      const importLine = 'import com.react.SmsPackage;';
      if (!contents.includes(importLine)) {
        contents = contents.replace(
          /^(package .+;)$/m,
          `$1\n\n${importLine}`
        );
      }
      
      // Add package to getPackages method
      if (!contents.includes('new SmsPackage()')) {
        contents = contents.replace(
          /List<ReactPackage> packages = new PackageList\(this\)\.getPackages\(\);/,
          `List<ReactPackage> packages = new PackageList(this).getPackages();\n            packages.add(new SmsPackage());`
        );
      }
    }
    
    config.modResults.contents = contents;
    return config;
  });
};

// Main plugin that combines all modifications
const withSmsReader = (config) => {
  config = withSmsPermissions(config);
  config = withSmsSettingsGradle(config);
  config = withSmsBuildGradle(config);
  config = withSmsMainApplication(config);
  return config;
};

module.exports = createRunOncePlugin(withSmsReader, pkg.name, pkg.version);
