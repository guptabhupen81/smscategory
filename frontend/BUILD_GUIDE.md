# SMS SmartView - APK Build Guide

## App Details
- **Name**: SMS SmartView
- **Package**: com.smssmartview.app
- **Version**: 1.0.0
- **Platform**: Android

## Prerequisites

Before building the APK, you need:

1. **Expo Account** (Free)
   - Sign up at: https://expo.dev/signup

2. **EAS CLI** (Already installed)
   ```bash
   npm install -g eas-cli
   ```

## Build Steps

### Step 1: Login to Expo

```bash
cd /app/frontend
eas login
```

Enter your Expo credentials when prompted.

### Step 2: Configure EAS Build

```bash
eas build:configure
```

This will use the existing `eas.json` configuration.

### Step 3: Build APK for Manual Distribution

```bash
# For preview/testing (recommended for manual distribution)
eas build --platform android --profile preview

# OR for production
eas build --platform android --profile production
```

### Step 4: Download the APK

Once the build completes (10-20 minutes):
1. You'll receive a download link
2. Download the APK file
3. It will be named something like: `SMS-SmartView-1.0.0.apk`

### Step 5: Distribute the APK

**Share the APK file with users:**
- Upload to Google Drive, Dropbox, or your website
- Users need to:
  1. Enable "Install from unknown sources" in Android settings
  2. Download and install the APK
  3. Grant SMS permission when prompted

## Build Profiles Explained

### Preview Profile (Recommended)
- Builds APK (not AAB)
- Perfect for manual distribution
- Internal distribution
- Faster builds

### Production Profile
- Also builds APK
- Can be used for Play Store later
- More optimized

### Development Profile
- For development testing
- Includes dev tools

## Important Notes

### 1. First Build
The first build may take longer as Expo sets up your project.

### 2. SMS Permission
The app requests `READ_SMS` permission. Users will see this during installation.

### 3. No Backend Required
The app works entirely offline - no server setup needed!

### 4. Updates
To release a new version:
1. Update version in `app.json`
2. Run build command again
3. Distribute new APK

## Troubleshooting

### Issue: "Not logged in"
```bash
eas logout
eas login
```

### Issue: "Build failed"
Check the build logs at: https://expo.dev/accounts/[your-account]/projects/sms-smartview/builds

### Issue: "Module not found"
```bash
cd /app/frontend
yarn install
```

## Alternative: Local Build (Advanced)

If you want to build locally without EAS:

```bash
# Install Expo CLI
npm install -g expo-cli

# Prebuild native directories
npx expo prebuild

# Build with Android Studio or:
cd android
./gradlew assembleRelease

# APK will be at:
# android/app/build/outputs/apk/release/app-release.apk
```

## APK Features

Your SMS SmartView APK includes:

✅ SMS reading (READ_SMS permission)
✅ Smart categorization (OTP, Transact, Promo, Personal, Others)
✅ 24-hour OTP expiry tracking
✅ Learning system (remembers user corrections)
✅ Sender ID processing
✅ 100% local storage (no server)
✅ Pull-to-refresh
✅ Modern UI with tab navigation

## Build Configuration Files

- `eas.json` - EAS build configuration
- `app.json` - App metadata and permissions
- All source code in `/app/frontend`

## Next Steps After Building

1. **Test the APK** on a real Android device
2. **Share with users** via download link
3. **Collect feedback** for improvements
4. **Build new versions** with fixes/features

## Support

For build issues, check:
- Expo EAS Build docs: https://docs.expo.dev/build/introduction/
- Your build dashboard: https://expo.dev

---

**Ready to build?** Run: `eas build --platform android --profile preview`
