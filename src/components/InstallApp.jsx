import { useEffect, useState } from "react";
import { Download, Smartphone, MonitorDown, X } from "lucide-react";
import "./InstallApp.css";

export default function InstallApp({ compact = false }) {
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [platform, setPlatform] = useState("other");

  useEffect(() => {
    const ua = navigator.userAgent || "";
    setPlatform(/iPhone|iPad|iPod/i.test(ua) ? "ios" : /Android/i.test(ua) ? "android" : /Windows|Macintosh|Linux/i.test(ua) ? "desktop" : "other");
    const onPrompt = event => { event.preventDefault(); setInstallPrompt(event); };
    const onInstalled = () => { setInstalled(true); setInstallPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone) setInstalled(true);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } else {
      setHelpOpen(true);
    }
  }

  if (installed) return <span className="hospiq-installed-label">HOSPIQ APP INSTALLED</span>;

  return <>
    <button type="button" className={compact ? "hospiq-install compact" : "hospiq-install"} onClick={install}>
      {platform === "desktop" ? <MonitorDown size={17}/> : <Download size={17}/>}
      <span>{compact ? "Download HOSPIQ" : "INSTALL HOSPIQ"}</span>
    </button>
    {helpOpen && <div className="hospiq-install-backdrop" role="dialog" aria-modal="true" aria-label="Install HOSPIQ">
      <div className="hospiq-install-dialog">
        <button className="hospiq-install-close" onClick={() => setHelpOpen(false)} aria-label="Close"><X size={20}/></button>
        <div className="hospiq-install-symbol"><Smartphone size={26}/></div>
        <h3>Install HOSPIQ</h3>
        {platform === "ios"
          ? <p>Open this page in Safari, tap the Share icon, then choose <b>Add to Home Screen</b>.</p>
          : <p>Open HOSPIQ in Chrome or Edge, open the browser menu, then choose <b>Install HOSPIQ</b> or <b>Add to Home screen</b>. If the install option is unavailable, update your browser and try again.</p>}
        <button className="hospiq-install-confirm" onClick={() => setHelpOpen(false)}>Got it</button>
      </div>
    </div>}
  </>;
}
