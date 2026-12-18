import { useEffect, useState } from "react";

const KEY = "music-online-theme";

/** Light/dark preference saved on this device; dark stays the default. */
export function useTheme() {
  const [light, setLight] = useState(false);
  useEffect(() => setLight(localStorage.getItem(KEY) === "light"), []);
  useEffect(() => {
    document.documentElement.classList.toggle("theme-light", light);
  }, [light]);
  return {
    light,
    toggle: () =>
      setLight((value) => {
        localStorage.setItem(KEY, value ? "dark" : "light");
        return !value;
      }),
  };
}
