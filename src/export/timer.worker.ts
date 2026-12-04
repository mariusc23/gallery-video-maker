self.onmessage = (event: MessageEvent<{ delay: number; id: number }>) => {
  const { delay, id } = event.data;
  setTimeout(() => self.postMessage(id), delay);
};
