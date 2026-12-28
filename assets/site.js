// WhatsApp click tracking for every wa.me link, and hiding the floating button while the enquiry form is on screen.
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[href*="wa.me/"]');
  if (a && typeof window.gtag === 'function') window.gtag('event', 'whatsapp_click', { page_path: location.pathname });
});
(function () {
  var btn = document.querySelector('.bs-wa-float'), form = document.getElementById('contact-form');
  if (!btn || !form || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(function (es) { btn.classList.toggle('bs-hide', es[0].isIntersecting); }).observe(form);
})();
