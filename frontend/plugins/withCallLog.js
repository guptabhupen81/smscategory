const { 
  withAndroidManifest, 
  withSettingsGradle, 
  withAppBuildGradle,
  withMainApplication,
  createRunOncePlugin,
} = require('@expo/config-plugins');

const PACKAGE_NAME = 'react-native-call-log';

// Add CALL_LOG permission to AndroidManifest
const withCallLogPermissions = (config) => {
  return withAndroidManifest(config, async (config) => {
    const manifest = config.modResults.manifest;
    
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
    
    const permissions = [
      'android.permission.READ_CALL_LOG',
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
const withCallLogSettingsGradle = (config) => {
  return withSettingsGradle(config, (config) => {
    let contents = config.modResults.contents;
    
    if (!contents.includes(PACKAGE_NAME)) {
      const includeStatement = `include ':${PACKAGE_NAME}'`;
      const projectDir = `project(':${PACKAGE_NAME}').projectDir = new File(rootProject.projectDir, '../node_modules/${PACKAGE_NAME}/android')`;
      contents = contents + `\n${includeStatement}\n${projectDir}\n`;
    }
    
    config.modResults.contents = contents;
    return config;
  });
};

// Add dependency to app/build.gradle
const withCallLogBuildGradle = (config) => {
  return withAppBuildGradle(config, (config) => {
    let contents = config.modResults.contents;
    
    const dependenciesRegex = /dependencies\s*\{/;
    
    if (!contents.includes(PACKAGE_NAME)) {
      const dependency = `implementation project(':${PACKAGE_NAME}')`;
      contents = contents.replace(
        dependenciesRegex,
        `dependencies {\n    ${dependency}`
      );
    }
    
    config.modResults.contents = contents;
    return config;
  });
};

// Register CallLog package in MainApplication
const withCallLogMainApplication = (config) => {
  return withMainApplication(config, (config) => {
    let contents = config.modResults.contents;
    const language = config.modResults.language;
    
    if (language === 'kt' || contents.includes('class MainApplication')) {
      // Kotlin MainApplication
      const importLine = 'import com.reactnativecalllog.CallLogPackage';
      
      if (!contents.includes(importLine)) {
        contents = contents.replace(
          /(package\s+[\w.]+)/,
          `$1\n\n${importLine}`
        );
      }
      
      if (contents.includes('PackageList(this).packages')) {
        if (!contents.includes('CallLogPackage()')) {
          contents = contents.replace(
            /PackageList\(this\)\.packages/g,
            'PackageList(this).packages.apply { add(CallLogPackage()) }'
          );
        }
      }
    } else {
      // Java MainApplication
      const importLine = 'import com.reactnativecalllog.CallLogPackage;';
      
      if (!contents.includes(importLine)) {
        contents = contents.replace(
          /(package\s+[\w.]+;)/,
          `$1\n\n${importLine}`
        );
      }
      
      if (!contents.includes('new CallLogPackage()')) {
        contents = contents.replace(
          /(List<ReactPackage>\s+packages\s*=\s*new\s+PackageList\(this\)\.getPackages\(\);)/,
          `$1\n            packages.add(new CallLogPackage());`
        );
      }
    }
    
    config.modResults.contents = contents;
    return config;
  });
};

// Main plugin that combines all modifications
const withCallLog = (config) => {
  config = withCallLogPermissions(config);
  config = withCallLogSettingsGradle(config);
  config = withCallLogBuildGradle(config);
  config = withCallLogMainApplication(config);
  return config;
};

module.exports = createRunOncePlugin(withCallLog, PACKAGE_NAME, '3.0.0');
