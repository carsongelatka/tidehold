// Website only: the tutorial video at the top of How to play. It downloads only when someone presses the button.
{
  const box = document.getElementById('box');
  const stop = () => { const v = box.querySelector('video'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } };
  box.addEventListener('click', e => {
    const b = e.target.closest('#watch'); if (!b) return;
    const v = document.createElement('video');
    Object.assign(v, { controls: true, playsInline: true, src: 'how-to-play.mp4?v=f3fe5c100e', className: 'tutorial' }); v.setAttribute('aria-label', 'Tutorial video with captions');
    v.addEventListener('error', () => { if (!v.isConnected) return; const p = document.createElement('p'); p.setAttribute('role', 'status'); p.textContent = 'The video couldn’t load. Check your connection and try again. The full rules are below.'; v.replaceWith(b, p); b.focus(); });
    if (b.nextElementSibling?.getAttribute('role') === 'status') b.nextElementSibling.remove();
    b.replaceWith(v); v.focus(); v.play().catch(() => {});
  });
  box.addEventListener('close', stop);
}
