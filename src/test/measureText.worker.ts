self.onmessage = (event: MessageEvent<{ fonts: string[]; sample: string }>) => {
  const { fonts, sample } = event.data;
  const ctx = new OffscreenCanvas(1, 1).getContext("2d")!;
  self.postMessage(
    fonts.map((font) => {
      ctx.font = font;
      return ctx.measureText(sample).width;
    })
  );
};
