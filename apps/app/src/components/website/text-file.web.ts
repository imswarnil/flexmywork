// The browser's half of text-file.ts.
export const canSave = true;
export function saveText(name: string, text: string, type: string) {
  const link = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type }));
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
/** A drawing as a PNG, `size` pixels wide and high. */
export function savePicture(name: string, svg: string, size: number) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), image = new Image();
  image.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    canvas.getContext('2d')?.drawImage(image, 0, 0, size, size);
    URL.revokeObjectURL(url);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a'), at = URL.createObjectURL(blob);
      link.href = at;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(at), 2000);
    });
  };
  image.src = url;
}
export const copyText = (text: string): Promise<boolean> => navigator.clipboard.writeText(text).then(() => true, () => false);
