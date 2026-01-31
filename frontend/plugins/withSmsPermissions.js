const { 
  withAndroidManifest, 
  withSettingsGradle, 
  withAppBuildGradle,
  withMainApplication,
  createRunOncePlugin,
  withDangerousMod,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const SMS_PACKAGE_NAME = 'react-native-get-sms-android';
const CALL_LOG_PACKAGE_NAME = 'react-native-call-log';

// Add SMS and Call Log permissions to AndroidManifest
const withSmsPermissions = (config) => {
  return withAndroidManifest(config, async (config) => {
    const manifest = config.modResults.manifest;
    
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }
    
    const permissions = [
      'android.permission.READ_SMS',
      'android.permission.RECEIVE_SMS',
      'android.permission.READ_CALL_LOG',
      'android.permission.READ_CONTACTS',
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

// Add native modules to settings.gradle
const withSmsSettingsGradle = (config) => {
  return withSettingsGradle(config, (config) => {
    let contents = config.modResults.contents;
    
    // Add SMS package
    if (!contents.includes(SMS_PACKAGE_NAME)) {
      const includeStatement = `include ':${SMS_PACKAGE_NAME}'`;
      const projectDir = `project(':${SMS_PACKAGE_NAME}').projectDir = new File(rootProject.projectDir, '../node_modules/${SMS_PACKAGE_NAME}/android')`;
      contents = contents + `\n${includeStatement}\n${projectDir}\n`;
    }
    
    // Add Call Log package
    if (!contents.includes(CALL_LOG_PACKAGE_NAME)) {
      const includeStatement = `include ':${CALL_LOG_PACKAGE_NAME}'`;
      const projectDir = `project(':${CALL_LOG_PACKAGE_NAME}').projectDir = new File(rootProject.projectDir, '../node_modules/${CALL_LOG_PACKAGE_NAME}/android')`;
      contents = contents + `\n${includeStatement}\n${projectDir}\n`;
    }
    
    config.modResults.contents = contents;
    return config;
  });
};

// Add dependencies to app/build.gradle
const withSmsBuildGradle = (config) => {
  return withAppBuildGradle(config, (config) => {
    let contents = config.modResults.contents;
    
    const dependenciesRegex = /dependencies\s*\{/;
    
    // Add SMS dependency
    if (!contents.includes(SMS_PACKAGE_NAME)) {
      const dependency = `implementation project(':${SMS_PACKAGE_NAME}')`;
      contents = contents.replace(
        dependenciesRegex,
        `dependencies {\n    ${dependency}`
      );
    }
    
    // Add Call Log dependency
    if (!contents.includes(CALL_LOG_PACKAGE_NAME)) {
      const dependency = `implementation project(':${CALL_LOG_PACKAGE_NAME}')`;
      contents = contents.replace(
        dependenciesRegex,
        `dependencies {\n    ${dependency}`
      );
    }
    
    config.modResults.contents = contents;
    return config;
  });
};

// Register packages in MainApplication
const withSmsMainApplication = (config) => {
  return withMainApplication(config, (config) => {
    let contents = config.modResults.contents;
    const language = config.modResults.language;
    
    if (language === 'kt' || contents.includes('class MainApplication')) {
      // Kotlin MainApplication
      const smsImportLine = 'import com.react.SmsPackage';
      const callLogImportLine = 'import com.reactnativecalllog.CallLogPackage';
      
      // Add SMS import
      if (!contents.includes(smsImportLine)) {
        contents = contents.replace(
          /(package\s+[\w.]+)/,
          `$1\n\n${smsImportLine}`
        );
      }
      
      // Add Call Log import
      if (!contents.includes(callLogImportLine)) {
        contents = contents.replace(
          /(package\s+[\w.]+)/,
          `$1\n${callLogImportLine}`
        );
      }
      
      // Add packages
      if (contents.includes('PackageList(this).packages')) {
        if (!contents.includes('SmsPackage()')) {
          contents = contents.replace(
            /PackageList\(this\)\.packages/g,
            'PackageList(this).packages.apply { add(SmsPackage()); add(CallLogPackage()) }'
          );
        }
      }
    } else {
      // Java MainApplication
      const smsImportLine = 'import com.react.SmsPackage;';
      const callLogImportLine = 'import com.reactnativecalllog.CallLogPackage;';
      
      if (!contents.includes(smsImportLine)) {
        contents = contents.replace(
          /(package\s+[\w.]+;)/,
          `$1\n\n${smsImportLine}`
        );
      }
      
      if (!contents.includes(callLogImportLine)) {
        contents = contents.replace(
          /(package\s+[\w.]+;)/,
          `$1\n${callLogImportLine}`
        );
      }
      
      if (!contents.includes('new SmsPackage()')) {
        contents = contents.replace(
          /(List<ReactPackage>\s+packages\s*=\s*new\s+PackageList\(this\)\.getPackages\(\);)/,
          `$1\n            packages.add(new SmsPackage());\n            packages.add(new CallLogPackage());`
        );
      }
    }
    
    config.modResults.contents = contents;
    return config;
  });
};

// Create react-native.config.js for packages if needed
const withSmsNativeConfig = (config) => {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      
      // SMS package config
      const smsConfigPath = path.join(
        projectRoot, 
        'node_modules', 
        SMS_PACKAGE_NAME, 
        'react-native.config.js'
      );
      
      const smsConfigContent = `module.exports = {
  dependency: {
    platforms: {
      android: {
        sourceDir: './android',
        packageImportPath: 'import com.react.SmsPackage;',
        packageInstance: 'new SmsPackage()',
      },
    },
  },
};
`;
      
      try {
        fs.writeFileSync(smsConfigPath, smsConfigContent);
        console.log(`Created ${smsConfigPath}`);
      } catch (error) {
        console.log(`Could not create SMS config: ${error.message}`);
      }
      
      return config;
    },
  ]);
};

// Main plugin that combines all modifications
const withSmsReader = (config) => {
  config = withSmsPermissions(config);
  config = withSmsNativeConfig(config);
  config = withSmsSettingsGradle(config);
  config = withSmsBuildGradle(config);
  config = withSmsMainApplication(config);
  return config;
};

module.exports = createRunOncePlugin(withSmsReader, SMS_PACKAGE_NAME, '2.1.0');
