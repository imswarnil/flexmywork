// YouTube videos that load only when asked. Until the play button is pressed the page holds a drawing or
// one of our own pictures, and nothing is asked from Google. Then the player comes from
// youtube-nocookie.com, YouTube's address for players that set no cookies until something is played.
// The same shape is written by hand here (roadmap, changelog) and by the blog's Markdown reader:
//   <figure class="video" data-video="<id>" data-title="..."><a href="...">poster, .play, title</a></figure>
export const mediaUrl = (v: unknown): string => (typeof v === 'string' && /^https:\/\/flexmywork\.com\/media\/[A-Za-z0-9][A-Za-z0-9/_.-]*$/.test(v) && !v.includes('..') ? v : '');
/** The id in a YouTube address, or "". */
export function youtubeId(v: unknown): string {
  try {
    const u = new URL(String(v)), host = u.hostname.replace(/^(www|m)\./, '');
    if (u.protocol !== 'https:') return '';
    const id = host === 'youtu.be' ? u.pathname.slice(1)
      : host === 'youtube.com' || host === 'youtube-nocookie.com' ? u.searchParams.get('v') || (u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/) || [])[1] || '' : '';
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : '';
  } catch { return ''; }
}
export function videoFigure(url: unknown, title: string, cover?: unknown): HTMLElement | null {
  const id = youtubeId(url);
  if (!id) return null;
  const fig = document.createElement('figure'), a = document.createElement('a'), play = document.createElement('span'), words = document.createElement('span');
  fig.className = 'video'; fig.dataset.video = id; fig.dataset.title = title;
  a.href = `https://www.youtube-nocookie.com/embed/${id}`; a.target = '_blank'; a.rel = 'noopener noreferrer';
  if (mediaUrl(cover)) { const img = document.createElement('img'); img.src = mediaUrl(cover); img.alt = ''; img.loading = 'lazy'; a.append(img); }
  play.className = 'play'; play.ariaHidden = 'true'; play.textContent = '\u25B6'; words.textContent = title;
  a.append(play, words); fig.append(a);
  return fig;
}
/** Listens for the press. One listener for the page, so figures added later work too. */
export function wireVideos() {
  document.addEventListener('click', (e) => {
    const fig = e.target instanceof Element ? e.target.closest<HTMLElement>('figure.video[data-video]') : null, id = fig?.dataset.video || '';
    if (!fig || fig.querySelector('iframe') || !/^[A-Za-z0-9_-]{11}$/.test(id) || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const player = document.createElement('iframe');
    player.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    player.title = fig.dataset.title || 'Video';
    player.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; player.allowFullscreen = true;
    player.referrerPolicy = 'strict-origin-when-cross-origin';
    fig.replaceChildren(player); player.focus();
  });
}
