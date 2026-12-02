const prompts = document.querySelector('.chat-prompts');
if (prompts) {
  prompts.hidden = false;
  prompts.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-topic]');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    for (const prompt of prompts.querySelectorAll('button')) {
      prompt.setAttribute('aria-pressed', String(prompt === button));
    }
    document.getElementById('chat-question').textContent = button.dataset.question;
    document.getElementById('chat-reply').textContent = button.dataset.reply;
  });
}

const menu = document.querySelector('.site-header .menu');
if (menu) {
  document.addEventListener('keydown', (event) => {
    if (menu.open && event.key === 'Escape') {
      menu.open = false;
      if (menu.contains(document.activeElement)) menu.querySelector('summary').focus();
    }
  });
  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
}

if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('reveal-in');
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.12 });
  for (const section of document.querySelectorAll('[data-reveal]')) observer.observe(section);
}
