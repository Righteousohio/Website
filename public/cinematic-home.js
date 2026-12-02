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
