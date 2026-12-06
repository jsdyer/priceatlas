// Keep links out of the small visual frame, including the no-data fallback.
if (new URLSearchParams(location.search).get('embed') === '1') {
  document.documentElement.classList.add('till-embed');
  for (const link of document.querySelectorAll('#play a')) {
    link.target = '_blank';
    link.rel = 'noopener';
  }
}
