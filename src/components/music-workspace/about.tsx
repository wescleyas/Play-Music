import {
  ArrowUpRight,
  Cloud,
  Disc3,
  Headphones,
  Link2,
  Music2,
  Radio,
  Smartphone,
  WifiOff,
} from "lucide-react";
import { useEffect, useState } from "react";
import { APP_FEATURES, APP_UPDATED } from "@/lib/app-features";
import { nativeUpdater } from "@/lib/native-update";

const ICONS = [Music2, Disc3, Headphones, WifiOff, Cloud, Link2, Radio, Smartphone];

export function MusicAbout() {
  const [androidVersion, setAndroidVersion] = useState("");
  useEffect(() => {
    let active = true;
    void nativeUpdater()
      .then((updater) => updater?.appVersion())
      .then((version) => {
        if (active && version?.versionName) setAndroidVersion(version.versionName);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return (
    <section className="music-about" aria-label="Funcionalidades do aplicativo">
      <div className="about-intro">
        <div className="about-mark" aria-hidden="true">
          <Headphones size={42} />
        </div>
        <div>
          <p className="text-primary text-sm font-medium mb-2">Sua música. Seu espaço.</p>
          <p className="text-muted-foreground max-w-2xl leading-relaxed">
            Seus MP3, álbuns e artistas favoritos, sempre por perto. No aparelho, sem internet, ou
            na nuvem para acompanhar você em qualquer lugar.
          </p>
        </div>
      </div>
      <div className="about-feature-grid">
        {APP_FEATURES.map((group, index) => {
          const Icon = ICONS[index] || Music2;
          return (
            <article key={group.title} className="about-feature">
              <div className="flex items-center gap-3 mb-4">
                <span className="about-feature-icon">
                  <Icon size={21} />
                </span>
                <h2 className="text-lg font-semibold">{group.title}</h2>
              </div>
              <ul className="space-y-3">
                {group.items.map((item) => (
                  <li
                    key={item}
                    className="flex gap-3 text-sm text-muted-foreground leading-relaxed"
                  >
                    <ArrowUpRight size={14} className="mt-1 shrink-0 text-primary" />
                    <span className="min-w-0">{item}</span>
                  </li>
                ))}
              </ul>
            </article>
          );
        })}
      </div>
      <footer className="about-footer">
        <span>Music Online</span>
        {androidVersion && <span>Aplicativo Android {androidVersion}</span>}
        <span>Atualizado em {APP_UPDATED}</span>
      </footer>
    </section>
  );
}
