function openLinkedTopic() {
  const id = window.location.hash.slice(1);
  const topic = document.getElementById(id);
  if (topic instanceof HTMLDetailsElement) topic.open = true;
}

openLinkedTopic();
window.addEventListener('hashchange', openLinkedTopic);
