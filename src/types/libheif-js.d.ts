declare module "libheif-js/libheif-wasm/libheif-bundle.mjs" {
  interface HeifImage {
    display(
      target: ImageData,
      callback: (result: ImageData | null) => void
    ): void;
    get_height(): number;
    get_width(): number;
    has_alpha_channel(): boolean;
    is_primary(): boolean;
  }

  interface LibHeif {
    HeifDecoder: new () => { decode(data: Uint8Array): HeifImage[] };
  }

  export default function libheif(): LibHeif;
}
