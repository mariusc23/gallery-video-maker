import { describe, expect, it } from "vitest";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import { makePhoto, makeSlide, makeVideo } from "@/test/fixtures";

import { buildFcpxmlProject } from "./buildFcpxmlProject";

function build(slides: ReturnType<typeof makeSlide>[]) {
  return buildFcpxmlProject({
    fps: 30,
    height: 1080,
    layouts: COLLAGE_LAYOUTS,
    name: "Test",
    photos: {
      p: makePhoto("p"),
      v: makeVideo("v", 10, { frameRate: 29.97 }),
    },
    slides,
    width: 1920,
  });
}

function element(xml: string, tag: string, containing: string): string {
  const match = new RegExp(`<${tag} [^>]*${containing}[^>]*>`).exec(xml);
  if (!match) throw new Error(`No <${tag}> with ${containing}`);
  return match[0];
}

describe("clips in the Final Cut project", () => {
  const clip = {
    ...makeSlide("clip", ["v"]),
    duration: 60,
    slotCrops: [
      {
        objectFit: "cover" as const,
        offsetX: 0,
        offsetY: 0,
        trimEnd: 150,
        trimStart: 90,
      },
    ],
  };

  it("copies the original video once and describes its timing and sound", () => {
    const { mediaFiles, xml } = build([makeSlide("a", ["p"]), clip]);
    const video = mediaFiles.find((media) => media.kind === "video");
    expect(video).toMatchObject({
      crop: null,
      fileName: "v.mp4",
      frameTime: null,
    });
    expect(element(xml, "asset", 'name="v"')).toContain('hasAudio="1"');
    expect(element(xml, "asset", 'name="v"')).toContain(
      'duration="1000000/100000s"'
    );
    expect(xml).toContain('frameDuration="1001/30000s"');
  });

  it("plays the trim after holding the first frame during the incoming dissolve", () => {
    const { mediaFiles, xml } = build([makeSlide("a", ["p"]), clip]);
    const assetClip = element(xml, "asset-clip", 'name="v"');
    expect(assetClip).toContain('start="9000/3000s"');
    expect(assetClip).toContain('offset="1500/3000s"');
    expect(assetClip).toContain('duration="6000/3000s"');
    expect(assetClip).toContain('srcEnable="all"');

    const stills = mediaFiles.filter((media) => media.frameTime !== null);
    expect(stills.map((media) => media.fileName)).toEqual(["v-start.jpg"]);
    expect(stills[0].frameTime).toBeCloseTo(3);
    expect(element(xml, "video", 'name="v-start"')).toContain(
      'duration="1500/3000s"'
    );
  });

  it("holds the last frame when a collage outlasts its clip", () => {
    const collage = {
      ...makeSlide("collage", ["v", "p"], "split-horizontal"),
      duration: 300,
    };
    collage.slotCrops![0] = {
      ...collage.slotCrops![0],
      trimEnd: 60,
      trimStart: 0,
    };
    const { mediaFiles, xml } = build([collage]);
    expect(element(xml, "asset-clip", 'name="v"')).toContain(
      'duration="6000/3000s"'
    );
    const end = mediaFiles.find((media) => media.fileName === "v-end.jpg");
    expect(end?.frameTime).toBeCloseTo(2 - 1 / 30);
    expect(element(xml, "video", 'name="v-end"')).toContain(
      'offset="6000/3000s"'
    );
  });

  it("crops the clip to its slot inside a nested clip the size of the slot", () => {
    const collage = makeSlide("collage", ["v", "p"], "split-horizontal");
    const { xml } = build([collage]);
    expect(xml).toMatch(
      /<format colorSpace="1-1-1 \(Rec. 709\)" frameDuration="100\/3000s" height="1080" id="s1" width="960"\/>/
    );
    expect(element(xml, "ref-clip", 'ref="m1-1"')).toContain('lane="1"');
  });

  it("leaves out the sound of muted clips", () => {
    const muted = {
      ...clip,
      slotCrops: [{ ...clip.slotCrops[0], muted: true }],
    };
    const { xml } = build([muted]);
    expect(element(xml, "asset-clip", 'name="v"')).toContain(
      'srcEnable="video"'
    );
    expect(element(xml, "ref-clip", 'ref="m1"')).toContain('srcEnable="video"');
  });

  it("names a WebM clip as the MP4 that Final Cut will receive", () => {
    const { mediaFiles, xml } = buildFcpxmlProject({
      fps: 30,
      height: 1080,
      layouts: COLLAGE_LAYOUTS,
      name: "Test",
      photos: {
        w: {
          ...makeVideo("w", 3),
          file: new File(["w"], "w.webm", { type: "video/webm" }),
        },
      },
      slides: [makeSlide("a", ["w"])],
      width: 1920,
    });
    expect(mediaFiles[0]).toMatchObject({ fileName: "w.mp4", kind: "video" });
    expect(xml).toContain('src="./Media/w.mp4"');
  });

  it("keeps a photo-only project unchanged", () => {
    const { mediaFiles, xml } = build([makeSlide("a", ["p"])]);
    expect(mediaFiles).toEqual([
      expect.objectContaining({ fileName: "p-crop.jpg", kind: "image" }),
    ]);
    expect(xml).not.toContain("asset-clip");
  });
});
