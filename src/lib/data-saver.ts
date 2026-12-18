/** True on mobile data or when the phone asks to save data, so device songs never use the internet. */
export function onMobileData(
  nav: { connection?: { type?: string; saveData?: boolean } } | undefined = typeof navigator ===
  "undefined"
    ? undefined
    : (navigator as never),
) {
  const c = nav?.connection;
  return !!c && (c.type === "cellular" || c.saveData === true);
}

/** Preloading the next cloud song is skipped while a device song plays on mobile data. */
export function shouldPreload(currentIsLocal: boolean, mobileData: boolean) {
  return !(currentIsLocal && mobileData);
}
