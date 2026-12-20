// Load Buy Me a Coffee only when the visitor asks for it (no third-party requests on page load).
(function initBuyMeACoffee() {
  const dialog = document.getElementById('bmc-dialog');
  const frame = document.getElementById('bmc-frame');
  if (!dialog || !frame) return;

  document.getElementById('bmc-open')?.addEventListener('click', () => {
    if (!frame.src) frame.src = dialog.dataset.src || '';
    dialog.showModal();
  });
  document.getElementById('bmc-close')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
})();
