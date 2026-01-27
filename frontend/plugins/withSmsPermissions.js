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

const PACKAGE_NAME = 'react-native-get-sms-android';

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
    
    const includeStatement = `include ':${PACKAGE_NAME}'`;
    const projectDir = `project(':${PACKAGE_NAME}').projectDir = new File(rootProject.projectDir, '../node_modules/${PACKAGE_NAME}/android')`;
    
    if (!contents.includes(PACKAGE_NAME)) {
      config.modResults.contents = contents + `\n${includeStatement}\n${projectDir}\n`;
    }
    
    return config;
  });
};

// Add dependency to app/build.gradle
const withSmsBuildGradle = (config) => {
  return withAppBuildGradle(config, (config) => {
    const contents = config.modResults.contents;
    
    const dependency = `implementation project(':${PACKAGE_NAME}')`;
    
    if (!contents.includes(PACKAGE_NAME)) {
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
    const language = config.modResults.language;
    
    if (language === 'kt' || contents.includes('class MainApplication')) {
      // Kotlin MainApplication
      const importLine = 'import com.react.SmsPackage';
      
      // Add import if not exists
      if (!contents.includes(importLine)) {
        // Find the package declaration and add import after it
        contents = contents.replace(
          /(package\s+[\w.]+)/,
          `$1\n\n${importLine}`
        );
      }
      
      // Add package to getPackages - Expo SDK 54 uses a different approach
      if (!contents.includes('SmsPackage()')) {
        // Look for PackageList pattern
        if (contents.includes('PackageList(this).packages')) {
          contents = contents.replace(
            /PackageList\(this\)\.packages/g,
            'PackageList(this).packages.apply { add(SmsPackage()) }'
          );
        } else if (contents.includes('override fun getPackages()')) {
          // Try alternative pattern for override fun getPackages
          contents = contents.replace(
            /(override\s+fun\s+getPackages\s*\(\s*\)\s*:\s*List<ReactPackage>\s*(?:=|{))/,
            `$1\n        // @generated begin sms-package - expoass custom code\n        val packages = `
          );
        }
      }
    } else {
      // Java MainApplication
      const importLine = 'import com.react.SmsPackage;';
      
      if (!contents.includes(importLine)) {
        contents = contents.replace(
          /(package\s+[\w.]+;)/,
          `$1\n\n${importLine}`
        );
      }
      
      if (!contents.includes('new SmsPackage()')) {
        contents = contents.replace(
          /(List<ReactPackage>\s+packages\s*=\s*new\s+PackageList\(this\)\.getPackages\(\);)/,
          `$1\n            packages.add(new SmsPackage());`
        );
      }
    }
    
    config.modResults.contents = contents;
    return config;
  });
};

// Create react-native.config.js for the package if it doesn't exist
const withSmsNativeConfig = (config) => {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const configPath = path.join(
        projectRoot, 
        'node_modules', 
        PACKAGE_NAME, 
        'react-native.config.js'
      );
      
      const configContent = `module.exports = {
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
        fs.writeFileSync(configPath, configContent);
        console.log(`Created ${configPath}`);
      } catch (error) {
        console.log(`Could not create config: ${error.message}`);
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

module.exports = createRunOncePlugin(withSmsReader, PACKAGE_NAME, '2.1.0');
