# SMS Organizer - Android App

A privacy-first SMS organizing app that automatically categorizes your messages into OTP, Transactions, Promotional, Personal, and Others. All data stays on your device - no server storage!

## Features

✅ **Smart SMS Categorization**
- **OTP**: One-time passwords with 24-hour expiry tracking
- **Transact**: Financial transactions (debited, credited, payments)
- **Promo**: Promotional offers and deals
- **Personal**: Messages from phone numbers (9+ digits)
- **Others**: Everything else

✅ **Machine Learning**
- Long-press any message to move it to a different category
- App learns from your corrections
- Future messages from the same sender will be categorized accordingly

✅ **Sender ID Processing**
- Automatically processes sender IDs in format `XX-XXXXXX`
- Removes first 3 characters for cleaner display

✅ **Privacy First**
- All data stored locally using AsyncStorage
- Only READ_SMS permission required
- No server communication
- No data leaves your device

✅ **Modern UI**
- Tab-based navigation for easy access
- Pull-to-refresh to sync new messages
- OTP expiry indicators
- Clean, native Android feel

## Tech Stack

- **Framework**: Expo (React Native)
- **Navigation**: Expo Router with tab navigation
- **Storage**: AsyncStorage for learned patterns
- **Permissions**: PermissionsAndroid
- **SMS Reading**: react-native-sms-android

## Installation & Setup

### Prerequisites

- Node.js 18+
- Yarn or npm
- Android device or emulator
- EAS CLI (for building)

### Local Development

1. **Clone and Install**:
   ```bash
   cd frontend
   yarn install
   ```

2. **Run on Web (Demo Mode)**:
   ```bash
   yarn start
   ```
   The app will open in your browser with mock data for demonstration.

3. **Run on Android Device**:
   
   For full SMS functionality, you need to build a development build:

   ```bash
   # Install EAS CLI
   npm install -g eas-cli

   # Login to Expo
   eas login

   # Build for Android
   eas build --platform android --profile development

   # After build completes, download and install the APK
   ```

### Building for Production

To create a production APK:

```bash
cd frontend
eas build --platform android --profile production
```

## Permissions

The app requests only **READ_SMS** permission on Android:

```json
{
  "android": {
    "permissions": ["android.permission.READ_SMS"]
  }
}
```

## How It Works

### Categorization Logic

1. **OTP Detection**:
   - Keywords: otp, verification, passcode, code is, verify, authentication

2. **Transaction Detection**:
   - Keywords: debited, credited, payment, balance, spent, received, paid, transaction
   - Currency symbols: ₹, $, rs., inr, usd
   - Bank-related terms: account, transfer, withdraw, deposit

3. **Promotional Detection**:
   - Keywords: offer, sale, discount, buy, shop, deal, free, coupon, limited time

4. **Personal Messages**:
   - Sender is a 9+ digit phone number
   - Not matching any other category

5. **Others**:
   - All remaining messages

### Learning System

1. Long-press any message to open the move menu
2. Select the correct category
3. The app stores this as a learned pattern
4. Future messages from the same sender will be categorized using the learned pattern
5. Learned patterns are stored locally and persist across app restarts

## Project Structure

```
frontend/
├── app/
│   ├── (tabs)/              # Tab screens
│   │   ├── _layout.tsx      # Tab navigator
│   │   ├── all.tsx          # All messages
│   │   ├── otp.tsx          # OTP messages
│   │   ├── transact.tsx     # Transaction messages
│   │   ├── promo.tsx        # Promotional messages
│   │   ├── personal.tsx     # Personal messages
│   │   └── others.tsx       # Other messages
│   ├── _layout.tsx          # Root layout
│   └── index.tsx            # Welcome screen
├── components/
│   └── SMSList.tsx          # Main list component
├── contexts/
│   └── SMSContext.tsx       # SMS data & logic
├── app.json                 # Expo config
└── package.json
```

## Known Limitations

1. **Platform**: Android only (iOS has severe restrictions on SMS access)
2. **Native Module**: Requires development build for real SMS reading
3. **Web Demo**: Web version shows mock data only (browsers can't access SMS)
4. **Google Play**: Apps requesting READ_SMS may require additional justification

## Development Notes

### Demo Mode

The app includes a demo mode with mock data that works on:
- Web browsers
- iOS (for UI testing)
- Expo Go (limited)

This allows you to test the UI and categorization logic without needing actual SMS access.

### Real SMS Mode

For actual SMS reading on Android:
1. Build using EAS Build or prebuild
2. Install on physical Android device
3. Grant SMS permission when prompted
4. App will automatically read and categorize SMS

## Environment Variables

No environment variables required! Everything is local.

## Testing

The app includes mock data for testing:
- 10 sample messages across all categories
- OTP messages with different expiry states
- Transaction messages from banks
- Promotional messages
- Personal messages from phone numbers

## License

MIT License

## Screenshots

See the app in action at http://localhost:3000 (demo mode with mock data)

## Future Enhancements

- Machine learning models (TensorFlow Lite)
- Pattern recognition for better accuracy
- User-defined rules
- Export/import learned patterns
- Backup and restore functionality
- Dark mode
- Search functionality
- Message filtering by date
- Statistics dashboard
