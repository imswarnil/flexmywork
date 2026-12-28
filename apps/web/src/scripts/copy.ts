// "Copy" beside a template or an address: takes the text of the <pre> next to it.
document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
  const text = b.parentElement?.querySelector('pre')?.textContent ?? '';
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Select and copy it'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 2000);
}));
