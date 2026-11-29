**What's new in 0.8.0**

- **Free Starter credits.** A new account gets 100 credits to try Dalliance, with no card needed. Settings > Plan shows what's left and offers Pro when they run low.
- **Pro Annual.** Pro is $19.99 a month or $199 a year. On Annual, credits reset each month and unused ones roll over, up to 2,000.
- **Lab Pack seats.** A seat your lab arranges shows in Settings > Plan with this month's credits, when they reset and when the seat ends.
- **Models by plan.** Starter runs the default model and the ones priced like it or below. Pro unlocks the rest, Opus included; locked models show a lock in the model picker.
- Saved cells and Verify still rerun locally, with no credits and no sign-in.

For Macs with Apple Silicon or Intel, and Windows PCs with x64 or Arm processors.

**Installing on a Mac**

1. Open `Dalliance.dmg` and drag Dalliance into Applications.
2. The app isn't notarized yet, so macOS blocks the first launch. Open System Settings > Privacy & Security and click **Open Anyway**, once. Or skip both steps and install from Terminal: `curl -fsSL https://dalliance.io/install.sh | sh`

**Installing on Windows**

1. Run `Dalliance-Setup-x64.exe`, or `Dalliance-Setup-arm64.exe` on an Arm PC such as a Surface Pro X or a Copilot+ PC. It installs for your user, with no admin rights needed.
2. The installer isn't signed yet, so Windows SmartScreen may say it protected your PC. Click **More info**, then **Run anyway**, once.

**On both**

There's no Python to install. On first launch Dalliance downloads its own Python and the science libraries into its data folder, in about a minute. You can point it at your own Python in Settings instead.
