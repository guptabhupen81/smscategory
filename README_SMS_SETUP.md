# SMS Organizer - Setup Guide

## Important: SMS Reading on Android

This app requires **native Android functionality** to read SMS messages. Since it uses Expo, you have two options:

### Option 1: Expo Development Build (Recommended)

1. **Install EAS CLI**:
   ```bash
   npm install -g eas-cli
   ```

2. **Login to Expo**:
   ```bash
   eas login
   ```

3. **Configure and Build**:
   ```bash
   cd frontend
   eas build:configure
   eas build --platform android --profile development
   ```

4. **Install on Device**:
   - Download the `.apk` file from the build
   - Install on your Android device
   - The app will have full SMS reading capabilities

### Option 2: Using react-native-sms-android

The app currently uses `react-native-sms-android` which requires a custom development build. Follow these steps:

1. **Prebuild the project**:
   ```bash
   cd frontend
   npx expo prebuild
   ```

2. **Run on Android**:
   ```bash
   npx expo run:android
   ```

This will create the native Android project and allow SMS reading.

## Features Implemented

✅ **SMS Reading** - Reads all SMS from device (Android only)
✅ **Smart Categorization**:
   - **OTP**: One-time passwords (24-hour expiry tracking)
   - **Transact**: Financial transactions (debited, credited, payments)
   - **Promo**: Promotional offers and deals
   - **Personal**: Messages from phone numbers (9+ digits)
   - **Others**: Everything else

✅ **Learning System**:
   - Long-press any message to move it to a different category
   - App learns from your corrections
   - Future messages from the same sender will be categorized accordingly

✅ **Sender ID Processing**:
   - Automatically processes sender IDs in format `XX-XXXXXX`
   - Removes first 3 characters for cleaner display

✅ **Privacy First**:
   - All data stored locally using AsyncStorage
   - No server communication
   - No data leaves your device

✅ **Tab Navigation**:
   - All: View all messages
   - OTP: One-time passwords with expiry indicators
   - Transact: Financial messages
   - Promo: Promotional messages
   - Personal: Messages from contacts
   - Others: Remaining messages

## Permissions

The app requests only **READ_SMS** permission. It does NOT request:
- WRITE_SMS
- SEND_SMS
- RECEIVE_SMS

## Web Preview Limitation

The web preview (localhost:3000) shows the UI but cannot read SMS messages since:
1. Web browsers don't have SMS access
2. SMS reading is Android-specific

To test full functionality, use Expo Go on Android or create a development build.

## Architecture

- **Frontend**: Expo + React Native
- **Navigation**: Expo Router with tab navigation
- **Storage**: AsyncStorage for learned patterns
- **Permissions**: PermissionsAndroid
- **SMS Reading**: react-native-sms-android

## Keywords Used for Categorization

### OTP Keywords
- otp, verification, passcode, code is, verify, authentication, one time password

### Transaction Keywords
- debited, credited, payment, balance, spent, received, paid, transaction, transfer, withdraw, deposit, ₹, $, rs., inr, usd, account

### Promo Keywords
- offer, sale, discount, buy, shop, deal, free, coupon, limited time, hurry, exclusive, promotion

## Future Enhancements

The current implementation uses simple keyword-based learning. Future versions could include:
- Machine learning models (TensorFlow Lite)
- Pattern recognition for better accuracy
- User-defined rules
- Export/import learned patterns
- Backup and restore functionality
