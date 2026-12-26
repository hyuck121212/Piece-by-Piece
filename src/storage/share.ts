import { Capacitor } from '@capacitor/core';

export const native = Capacitor.isNativePlatform();
const safe = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().slice(0, 60) || 'puzzle';

/** Saves a file, or hands it to the system share sheet when `share` is set. */
export async function deliver(blob: Blob, name: string, ext: string, share: boolean, text = ''): Promise<'saved' | 'shared' | 'cancelled'> {
  const file = `${safe(name)}.${ext}`;
  if (native) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
    const { uri } = await Filesystem.writeFile({ path: file, data, directory: Directory.Cache });
    // The share sheet also offers "save to device" and the gallery.
    try { await Share.share({ title: name, files: [uri] }); return 'shared'; } catch { return 'cancelled'; }
  }
  if (share && navigator.canShare) {
    const f = new File([blob], file, { type: blob.type });
    if (navigator.canShare({ files: [f] })) {
      try { await navigator.share({ files: [f], title: name, text }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
    }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = file; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'saved';
}
