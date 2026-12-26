// The monthly and yearly switch on the pricing page. The page works without it: both prices are then shown.
const root = document.querySelector<HTMLElement>('[data-pricing]');
if (root) {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-period]')];
  const show = (period: string) => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.period === period)));
    root.querySelectorAll<HTMLElement>('[data-price]').forEach((p) => { p.hidden = p.dataset.price !== period; });
  };
  buttons.forEach((b) => b.addEventListener('click', () => show(b.dataset.period!)));
  show('yearly');
}
