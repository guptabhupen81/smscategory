#!/bin/bash

# SMS SmartView - APK Build Script
# This script helps you build the APK for manual distribution

echo "=================================="
echo "SMS SmartView - APK Builder"
echo "=================================="
echo ""

# Check if in correct directory
if [ ! -f "app.json" ]; then
    echo "❌ Error: Please run this script from the /app/frontend directory"
    exit 1
fi

# Check if EAS CLI is installed
if ! command -v eas &> /dev/null; then
    echo "❌ EAS CLI not found. Installing..."
    npm install -g eas-cli
fi

echo "✅ EAS CLI is ready"
echo ""

# Check if logged in
echo "Checking EAS login status..."
if ! eas whoami &> /dev/null; then
    echo ""
    echo "📝 You need to login to Expo first."
    echo "   If you don't have an account, sign up at: https://expo.dev/signup"
    echo ""
    eas login
else
    echo "✅ Already logged in as: $(eas whoami)"
fi

echo ""
echo "=================================="
echo "Build Options:"
echo "=================================="
echo ""
echo "1. Preview Build (Recommended for manual distribution)"
echo "   - Builds APK file"
echo "   - Internal distribution"
echo "   - Faster build time"
echo ""
echo "2. Production Build"
echo "   - Optimized APK"
echo "   - Can be used for Play Store"
echo ""
echo "3. Development Build"
echo "   - With dev tools"
echo "   - For testing"
echo ""

read -p "Select build type (1/2/3) [1]: " choice
choice=${choice:-1}

case $choice in
    1)
        echo ""
        echo "🚀 Starting Preview Build..."
        eas build --platform android --profile preview
        ;;
    2)
        echo ""
        echo "🚀 Starting Production Build..."
        eas build --platform android --profile production
        ;;
    3)
        echo ""
        echo "🚀 Starting Development Build..."
        eas build --platform android --profile development
        ;;
    *)
        echo "❌ Invalid choice. Exiting."
        exit 1
        ;;
esac

echo ""
echo "=================================="
echo "Build submitted!"
echo "=================================="
echo ""
echo "📱 Your build is now in progress on Expo's servers."
echo ""
echo "⏱️  This typically takes 10-20 minutes."
echo ""
echo "📊 Track your build at:"
echo "   https://expo.dev/accounts/$(eas whoami)/projects/sms-smartview/builds"
echo ""
echo "📥 Once complete, you'll get a download link for your APK."
echo ""
echo "📤 Share the APK with users who can then:"
echo "   1. Enable 'Install from unknown sources' in Android settings"
echo "   2. Download and install the APK"
echo "   3. Grant SMS permission when prompted"
echo ""
echo "✅ Your SMS SmartView app will be ready to use!"
echo ""
