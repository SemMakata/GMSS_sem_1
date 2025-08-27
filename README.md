# Physics Drawing App

Interactive physics drawing app with device motion support for iOS.

## 🚀 Quick Start

### VS Code (Recommended)
1. `Cmd+Shift+P` → `Tasks: Run Task` → `Start HTTPS Server`
2. Access: `https://your-ip:5500`

### Terminal  
```bash
npm start
```

## 📱 iOS Setup (for shake detection)
1. Visit HTTPS URL on iPhone
2. Accept certificate warning
3. Settings → General → About → Certificate Trust Settings
4. Enable trust for your IP certificate

## 🎮 Controls
- **Draw**: Drag to connect lines
- **Adjust Width**: Scroll/pinch while drawing
- **Select Letters**: Tap letters after they become physics objects
- **Throw Letters**: Drag and release selected letters
- **Shake**: Manual button or shake phone (iOS with HTTPS)

## � Features
- Node-based line connection
- Physics simulation with Planck.js
- Multi-touch support
- Gyroscope shake detection
- Auto port detection for multiple projects
