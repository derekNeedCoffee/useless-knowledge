#!/bin/bash

# TriviaFlash iOS 构建和上传脚本 (Xcode 原生构建)
# 用法: ./build-ios.sh [build|archive|upload]

set -e

BUILD_TYPE=${1:-archive}

echo "=========================================="
echo "⚡ TriviaFlash iOS 构建脚本 (Xcode)"
echo "=========================================="

# 项目配置
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
IOS_DIR="$PROJECT_DIR/ios"
SCHEME="TriviaFlash"
WORKSPACE="$IOS_DIR/TriviaFlash.xcworkspace"
BUNDLE_ID="com.taotang.triviaflash"

# 构建目录
BUILD_DIR="$PROJECT_DIR/build"
ARCHIVE_PATH="$BUILD_DIR/TriviaFlash.xcarchive"
EXPORT_PATH="$BUILD_DIR/export"

# App Store Connect API 密钥配置
API_KEY_ID="95G6R4X3CS"
ISSUER_ID="69a6de87-e955-47e3-e053-5b8c7c11a4d1"
AUTH_KEY_FILE="$PROJECT_DIR/AuthKey_${API_KEY_ID}.p8"

# Provisioning Profile
PROVISIONING_PROFILE="$PROJECT_DIR/TriviaFlashappstore.mobileprovision"

# 创建构建目录
mkdir -p "$BUILD_DIR"

echo "📋 配置信息:"
echo "   Scheme: $SCHEME"
echo "   Bundle ID: $BUNDLE_ID"
echo "   Provisioning Profile: $(basename "$PROVISIONING_PROFILE")"
echo ""

# 安装 Provisioning Profile (仅在顶层执行，避免递归调用时出错)
if [ -z "$PROVISIONING_PROFILE_INSTALLED" ] && [ -f "$PROVISIONING_PROFILE" ]; then
    echo "📱 检查 Provisioning Profile..."
    PROFILES_DIR="$HOME/Library/MobileDevice/Provisioning Profiles"
    mkdir -p "$PROFILES_DIR"
    
    # 使用 security 命令提取 UUID
    PROFILE_UUID=$(security cms -D -i "$PROVISIONING_PROFILE" 2>/dev/null | grep -A1 'UUID' | tail -1 | sed 's/.*<string>\(.*\)<\/string>.*/\1/' | tr -d '[:space:]')
    
    if [ -n "$PROFILE_UUID" ]; then
        DEST_PATH="$PROFILES_DIR/${PROFILE_UUID}.mobileprovision"
        # 仅在文件不存在或不同时复制
        if [ ! -f "$DEST_PATH" ] || ! cmp -s "$PROVISIONING_PROFILE" "$DEST_PATH"; then
            cp -f "$PROVISIONING_PROFILE" "$DEST_PATH"
            echo "✅ Profile 已安装: $PROFILE_UUID"
        else
            echo "ℹ️  Profile 已存在且一致，跳过安装。"
        fi
    else
        cp -f "$PROVISIONING_PROFILE" "$PROFILES_DIR/"
        echo "✅ Profile 已复制 (使用原始文件名)"
    fi
    export PROVISIONING_PROFILE_INSTALLED=true
fi

case "$BUILD_TYPE" in
    "prebuild")
        echo "🔧 生成 iOS 原生项目..."
        cd "$PROJECT_DIR"
        npx expo prebuild --platform ios --clean
        echo "✅ Prebuild 完成!"
        echo ""
        echo "现在可以用 Xcode 打开: $WORKSPACE"
        ;;
    "build")
        echo "🔨 构建 Debug 版本..."
        cd "$IOS_DIR"
        xcodebuild build \
            -workspace "TriviaFlash.xcworkspace" \
            -scheme "$SCHEME" \
            -configuration Debug \
            -destination 'generic/platform=iOS Simulator' \
            | xcpretty || xcodebuild build \
            -workspace "TriviaFlash.xcworkspace" \
            -scheme "$SCHEME" \
            -configuration Debug \
            -destination 'generic/platform=iOS Simulator'
        echo "✅ Debug 构建完成!"
        ;;
    "archive")
        echo "🔨 构建 Release Archive..."
        cd "$IOS_DIR"
        
        # 清理
        xcodebuild clean \
            -workspace "TriviaFlash.xcworkspace" \
            -scheme "$SCHEME" \
            -configuration Release 2>/dev/null || true
        
        # 构建 Archive
        xcodebuild archive \
            -workspace "TriviaFlash.xcworkspace" \
            -scheme "$SCHEME" \
            -configuration Release \
            -destination 'generic/platform=iOS' \
            -archivePath "$ARCHIVE_PATH" \
            -allowProvisioningUpdates
        
        if [ ! -d "$ARCHIVE_PATH" ]; then
            echo "❌ Archive 构建失败"
            exit 1
        fi
        echo "✅ Archive 完成: $ARCHIVE_PATH"
        ;;
    "export")
        echo "📱 导出 IPA..."
        
        # 创建导出配置
        EXPORT_OPTIONS_PATH="$BUILD_DIR/ExportOptions.plist"
        cat > "$EXPORT_OPTIONS_PATH" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>method</key>
    <string>app-store-connect</string>
    <key>teamID</key>
    <string>EP73U6E2WX</string>
    <key>uploadBitcode</key>
    <false/>
    <key>uploadSymbols</key>
    <true/>
    <key>signingStyle</key>
    <string>manual</string>
    <key>provisioningProfiles</key>
    <dict>
        <key>com.taotang.triviaflash</key>
        <string>TriviaFlash-appstore</string>
    </dict>
    <key>destination</key>
    <string>export</string>
</dict>
</plist>
EOF
        
        rm -rf "$EXPORT_PATH"
        mkdir -p "$EXPORT_PATH"
        
        xcodebuild -exportArchive \
            -archivePath "$ARCHIVE_PATH" \
            -exportOptionsPlist "$EXPORT_OPTIONS_PATH" \
            -exportPath "$EXPORT_PATH" \
            -allowProvisioningUpdates
        
        IPA_FILE=$(find "$EXPORT_PATH" -name "*.ipa" -type f | head -1)
        echo "✅ IPA 导出完成: $IPA_FILE"
        ;;
    "upload")
        echo "🚀 上传到 App Store Connect..."
        
        IPA_FILE=$(find "$EXPORT_PATH" -name "*.ipa" -type f | head -1)
        if [ -z "$IPA_FILE" ]; then
            echo "❌ 未找到 IPA 文件，请先运行: ./build-ios.sh export"
            exit 1
        fi
        
        if [ ! -f "$AUTH_KEY_FILE" ]; then
            echo "❌ 未找到 API 密钥: $AUTH_KEY_FILE"
            exit 1
        fi
        
        # 安装密钥
        PRIVATE_KEYS_DIR="$HOME/.private_keys"
        mkdir -p "$PRIVATE_KEYS_DIR"
        cp "$AUTH_KEY_FILE" "$PRIVATE_KEYS_DIR/"
        
        echo "📤 上传中..."
        xcrun altool --upload-app \
            -f "$IPA_FILE" \
            -t ios \
            --apiKey "$API_KEY_ID" \
            --apiIssuer "$ISSUER_ID"
        
        echo "✅ 上传完成!"
        ;;
    "release")
        echo "🚀 开始完整 Release 流程..."
        
        # 1. 增加版本号
        echo "🔢 增加 Build Version..."
        node -e "
            const fs = require('fs');
            const pkg = JSON.parse(fs.readFileSync('app.json', 'utf8'));
            const version = pkg.expo.version.split('.');
            version[2] = parseInt(version[2]) + 1;
            pkg.expo.version = version.join('.');
            // 对于 iOS，增加 buildNumber (如果是整数)
            if (pkg.expo.ios && pkg.expo.ios.buildNumber) {
                pkg.expo.ios.buildNumber = (parseInt(pkg.expo.ios.buildNumber) + 1).toString();
            } else if (pkg.expo.ios) {
                pkg.expo.ios.buildNumber = '1';
            }
            fs.writeFileSync('app.json', JSON.stringify(pkg, null, 2));
            console.log('New version:', pkg.expo.version);
        "
        
        # 2. 执行 Archive
        "$0" archive
        
        # 3. 执行 Export
        "$0" export
        
        # 4. 执行 Upload
        "$0" upload
        
        echo "🎉 Release 流程完成!"
        ;;
    "xcode")
        echo "🔧 打开 Xcode..."
        open "$WORKSPACE"
        ;;
    *)
        echo "用法: ./build-ios.sh [prebuild|build|archive|export|upload|release|xcode]"
        echo ""
        echo "  prebuild - 生成 iOS 原生项目"
        echo "  build    - 构建 Debug 版本"
        echo "  archive  - 构建 Release Archive"
        echo "  export   - 导出 IPA 文件"
        echo "  upload   - 上传到 App Store Connect"
        echo "  release  - 完整流程: 增版本号 -> Archive -> Export -> Upload"
        echo "  xcode    - 用 Xcode 打开项目"
        exit 1
        ;;
esac

echo ""
echo "✅ 完成!"
