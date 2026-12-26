// A photo for the head of a resume, from a file on the person's own device. It is cut to the shape of a
// passport picture and made small here in the browser; drawing it again also leaves behind where and when
// it was taken. Only that small copy is kept, inside the resume.
import { PHOTO_MAX, isPhoto } from '@/data/resume-layout';

const W = 360, H = 480;
/** Answers the small copy, or throws a line to show. */
export async function photoFrom(file: File): Promise<string> {
  const fail = () => new Error('We could not read that picture. Choose a JPEG, a PNG or a WebP.');
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw fail();
  const pic = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw fail(); });
  const canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  if (!pen) throw fail();
  for (const scale of [1, 0.8, 0.6]) {
    const w = Math.round(W * scale), h = Math.round(H * scale), zoom = Math.max(w / pic.width, h / pic.height);
    canvas.width = w; canvas.height = h;
    pen.fillStyle = '#fff'; pen.fillRect(0, 0, w, h);
    // A tall picture is cut from the bottom more than from the top: that is where the face is not.
    pen.drawImage(pic, (w - pic.width * zoom) / 2, (h - pic.height * zoom) * 0.3, pic.width * zoom, pic.height * zoom);
    for (const q of [0.86, 0.76, 0.66]) { const data = canvas.toDataURL('image/jpeg', q); if (data.length <= PHOTO_MAX && isPhoto(data)) { pic.close(); return data; } }
  }
  pic.close();
  throw fail();
}
