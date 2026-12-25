import { useEffect, useState } from "react";
import "./InstallApp.css";

export default function InstallApp({ compact = false }) {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const isIOS =
    /iphone|ipad|ipod/i.test(window.navigator.userAgent);

  useEffect(() => {
    const handlePrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };

    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);

    if (window.matchMedia("(display-mode: standalone)").matches) {
      setInstalled(true);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function installApp() {
    if (!installPrompt) {
      setShowHelp(true);
      return;
    }

    installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  if (installed) return null;

  return (
    <div className={`hospiq-install ${compact ? "compact" : ""}`}>
      <div className="hospiq-install-icon">H</div>

      <div className="hospiq-install-content">
        <strong>DOWNLOAD HOSPIQ</strong>
        <span>Install HOSPIQ on your device for quick access.</span>
      </div>

      <button
        type="button"
        className="hospiq-install-button"
        onClick={installApp}
      >
        INSTALL
      </button>

      {showHelp && (
        <div className="hospiq-install-overlay">
          <div className="hospiq-install-modal">
            <button
              className="hospiq-install-close"
              onClick={() => setShowHelp(false)}
              type="button"
            >
              ×
            </button>

            <h3>Install HOSPIQ</h3>

            {isIOS ? (
              <p>
                Open HOSPIQ in Safari, tap the Share icon,
                then select "Add to Home Screen".
              </p>
            ) : (
              <p>
                Open your browser menu and select
                "Install app" or "Add to Home Screen".
                The option may vary by browser.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowHelp(false)}
            >
              GOT IT
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
