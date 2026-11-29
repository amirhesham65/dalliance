For Macs with Apple Silicon or Intel, and Windows PCs with x64 or Arm processors.

**Installing on a Mac**

1. Open `Dalliance.dmg` and drag Dalliance into Applications.
2. The app isn't notarized yet, so macOS blocks the first launch. Open System Settings > Privacy & Security and click **Open Anyway**, once. Or skip both steps and install from Terminal: `curl -fsSL https://dalliance.io/install.sh | sh`

**Installing on Windows**

1. Run `Dalliance-Setup-x64.exe`, or `Dalliance-Setup-arm64.exe` on an Arm PC such as a Surface Pro X or a Copilot+ PC. It installs for your user, with no admin rights needed.
2. The installer isn't signed yet, so Windows SmartScreen may say it protected your PC. Click **More info**, then **Run anyway**, once.

**On both**

Dalliance needs Python 3.9 or newer. It can set up its own environment on first launch. On Windows, get Python from python.org and tick "Add python.exe to PATH" when installing it.
