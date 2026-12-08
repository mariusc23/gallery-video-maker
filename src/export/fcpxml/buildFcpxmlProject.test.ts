import { describe, expect, it } from "vitest";

import { COLLAGE_LAYOUTS } from "@/data/layouts";
import {
  makeAudioTrack,
  makePhoto,
  makeSlide,
  makeVideo,
} from "@/test/fixtures";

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

  it("retimes a clip that plays at another speed", () => {
    const fast = {
      ...clip,
      duration: 30,
      slotCrops: [{ ...clip.slotCrops[0], speed: 2 }],
    };
    const { xml } = build([fast]);
    const assetClip = element(xml, "asset-clip", 'name="v"');
    expect(assetClip).toContain('start="9000/6000s"');
    expect(assetClip).toContain('duration="3000/3000s"');
    const timeMap = xml.slice(
      xml.indexOf("<timeMap"),
      xml.indexOf("</timeMap>")
    );
    expect(element(timeMap, "timeMap", "")).toContain('preservesPitch="0"');
    expect(timeMap).toContain('<timept interp="linear" time="0s" value="0s"/>');
    expect(timeMap).toContain(
      '<timept interp="linear" time="30000/6000s" value="30000/3000s"/>'
    );
    expect(xml.indexOf("<timeMap")).toBeGreaterThan(xml.indexOf(assetClip));
  });

  it("does not retime a clip at normal speed", () => {
    expect(build([clip]).xml).not.toContain("timeMap");
  });

  it("holds the last frame of a slow clip at the end of its trim", () => {
    const collage = {
      ...makeSlide("collage", ["v", "p"], "split-horizontal"),
      duration: 300,
    };
    collage.slotCrops![0] = {
      ...collage.slotCrops![0],
      speed: 0.5,
      trimEnd: 60,
      trimStart: 0,
    };
    const { mediaFiles, xml } = build([collage]);
    expect(element(xml, "asset-clip", 'name="v"')).toContain(
      'duration="12000/3000s"'
    );
    const end = mediaFiles.find((media) => media.fileName === "v-end.jpg");
    expect(end?.frameTime).toBeCloseTo(2 - 0.5 / 30);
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

describe("music in the Final Cut project", () => {
  const photos = { p: makePhoto("p"), v: makeVideo("v", 10) };
  const slides = [
    { ...makeSlide("a", ["p"]), duration: 300 },
    { ...makeSlide("b", ["v"]), duration: 150 },
  ];
  const withMusic = (track: ReturnType<typeof makeAudioTrack>) =>
    buildFcpxmlProject({
      fps: 30,
      height: 1080,
      layouts: COLLAGE_LAYOUTS,
      music: [{ audioChannels: 2, audioRate: 44100, extension: ".mp3", track }],
      name: "Test",
      photos,
      slides,
      width: 1920,
    });

  it("adds the music file as an audio asset", () => {
    const { musicFiles, xml } = withMusic(
      makeAudioTrack("song", 120, { name: "My Song" })
    );
    expect(musicFiles).toEqual([{ fileName: "My_Song.mp3", trackId: "song" }]);
    const asset = element(xml, "asset", 'name="My_Song"');
    expect(asset).toContain('hasAudio="1"');
    expect(asset).toContain('audioRate="44100"');
    expect(xml).toContain('src="./Media/My_Song.mp3"');
  });

  it("connects the trimmed music below the first slide until the video ends", () => {
    const { xml } = withMusic(
      makeAudioTrack("song", 120, { startTime: 2, trimStart: 5 })
    );
    const clip = element(xml, "asset-clip", 'ref="am1"');
    expect(clip).toContain('lane="-1"');
    expect(clip).toContain('offset="6000/3000s"');
    expect(clip).toContain('start="15000/3000s"');
    expect(clip).toContain('duration="39000/3000s"');
    expect(clip).toContain('audioRole="music"');
  });

  it("sets the volume and fades, with an automatic fade at the video end", () => {
    const { xml } = withMusic(
      makeAudioTrack("song", 120, {
        duckUnderClips: false,
        fadeIn: 1,
        volume: 0.5,
      })
    );
    expect(xml).toContain('<adjust-volume amount="-6.0206dB">');
    expect(xml).toContain('<fadeIn duration="3000/3000s"/>');
    expect(xml).toContain('<fadeOut duration="6000/3000s"/>');
    expect(xml).not.toContain("keyframe");
  });

  it("lowers the music with keyframes while clip sound plays", () => {
    const { xml } = withMusic(makeAudioTrack("song", 120));
    const keyframes = [
      ...xml.matchAll(/<keyframe time="([^"]+)" value="([^"]+)"/g),
    ].map(([, time, value]) => [time, value]);
    expect(keyframes).toEqual([
      ["29100/3000s", "0dB"],
      ["30000/3000s", "-12.0412dB"],
      ["45000/3000s", "-12.0412dB"],
    ]);
  });

  it("leaves out music that starts after the video ends", () => {
    const { musicFiles, xml } = withMusic(
      makeAudioTrack("song", 120, { startTime: 60 })
    );
    expect(musicFiles).toEqual([]);
    expect(xml).not.toContain('ref="am1"');
  });
});

describe("framing in the Final Cut project", () => {
  const zoomIn = {
    end: { offsetX: 1, offsetY: 0, scale: 2 },
    start: { offsetX: 0, offsetY: 0, scale: 1 },
  };
  const withMotion = () => ({
    ...makeSlide("a", ["p"]),
    slotCrops: [
      {
        motion: zoomIn,
        objectFit: "cover" as const,
        offsetX: 0,
        offsetY: 0,
      },
    ],
  });
  const keyframeValues = (xml: string, name: string) => {
    const param = new RegExp(`<param name="${name}">([\\s\\S]*?)</param>`).exec(
      xml
    );
    if (!param) throw new Error(`No ${name} keyframes`);
    return [...param[1].matchAll(/time="([^"]+)" value="([^"]+)"/g)].map(
      ([, time, value]) => ({ time, value })
    );
  };

  it("crops a still from the side the preview shows", () => {
    const slide = {
      ...makeSlide("a", ["p", ""], "split-horizontal"),
      slotCrops: [{ objectFit: "cover" as const, offsetX: 1, offsetY: 0 }],
    };
    const { mediaFiles } = build([slide]);
    expect(mediaFiles[0].crop).toEqual({
      height: 1000,
      width: 889,
      x: 611,
      y: 0,
    });
  });

  it("crops a still to its zoom when there is no motion", () => {
    const slide = {
      ...makeSlide("a", ["p", ""], "split-horizontal"),
      slotCrops: [
        { objectFit: "cover" as const, offsetX: 1, offsetY: 0, scale: 2 },
      ],
    };
    const { mediaFiles } = build([slide]);
    expect(mediaFiles[0].crop).toEqual({
      height: 500,
      width: 444,
      x: 1056,
      y: 250,
    });
  });

  it("animates a photo with motion inside a nested clip the size of its slot", () => {
    const { mediaFiles, xml } = build([withMotion()]);
    expect(mediaFiles).toEqual([
      expect.objectContaining({ crop: null, fileName: "p.jpg" }),
    ]);
    expect(element(xml, "ref-clip", 'ref="m1-1"')).toContain(
      'srcEnable="video"'
    );
    const scales = keyframeValues(xml, "scale");
    expect(scales[0].time).toBe("0s");
    expect(scales.at(-1)!.time).toBe("9000/3000s");
    expect(scales.length).toBe(16);
  });

  it("starts and ends on the start and end framing", () => {
    const scales = keyframeValues(build([withMotion()]).xml, "scale");
    const first = Number(scales[0].value.split(" ")[0]);
    const last = Number(scales.at(-1)!.value.split(" ")[0]);
    expect(last / first).toBeCloseTo(2);
  });

  it("uses a custom frame for vertical projects", () => {
    const { xml } = buildFcpxmlProject({
      fps: 30,
      height: 1920,
      layouts: COLLAGE_LAYOUTS,
      name: "Test",
      photos: { p: makePhoto("p") },
      slides: [makeSlide("a", ["p"])],
      width: 1080,
    });
    const format = element(xml, "format", 'id="r1"');
    expect(format).toContain('height="1920"');
    expect(format).toContain('width="1080"');
    expect(format).toContain('colorSpace="1-1-1 (Rec. 709)"');
    expect(format).not.toContain("name=");
  });
});

describe("project style in the Final Cut project", () => {
  const styled = (
    slides: ReturnType<typeof makeSlide>[],
    extra: Partial<Parameters<typeof buildFcpxmlProject>[0]> = {}
  ) =>
    buildFcpxmlProject({
      fps: 30,
      height: 1080,
      layouts: COLLAGE_LAYOUTS,
      name: "Test",
      photos: { p: makePhoto("p") },
      slides,
      width: 1920,
      ...extra,
    });
  const look = { backdrop: "color" as const, collageGap: 0, cornerRadius: 0 };
  const pair = makeSlide("pair", ["p", "p"], "split-horizontal");

  it("leaves the space between photos", () => {
    const { xml } = styled([pair], { look: { ...look, collageGap: 0.05 } });
    expect(xml).toContain('position="-43.1944 0"');
    expect(styled([pair], { look }).xml).toContain('position="-44.4444 0"');
  });

  it("puts a blurred copy of a fitted photo behind it", () => {
    const fitted = {
      ...makeSlide("fit", ["p"]),
      slotCrops: [{ objectFit: "contain" as const, offsetX: 0, offsetY: 0 }],
    };
    const { mediaFiles, xml } = styled([fitted], {
      look: { ...look, backdrop: "blur" },
    });
    expect(mediaFiles.find((media) => media.backdrop)).toMatchObject({
      fileName: "p-backdrop.jpg",
      height: 1080,
      width: 1920,
    });
    expect(xml.indexOf('name="p-backdrop"')).toBeLessThan(
      xml.indexOf('name="p"')
    );
    expect(
      styled([fitted], { look }).mediaFiles.some((media) => media.backdrop)
    ).toBe(false);
  });

  it("rounds the corners with an overlay between the photos and the caption", () => {
    const captioned = {
      ...pair,
      caption: { position: "bottom" as const, text: "Hello" },
    };
    const { mediaFiles, xml } = styled([captioned], {
      look: { ...look, cornerRadius: 0.04 },
    });
    const overlay = mediaFiles.find((media) => media.holes);
    expect(overlay).toMatchObject({
      fileName: "corners-split-horizontal-000000.png",
      fill: "#000000",
    });
    expect(overlay?.holes).toHaveLength(2);
    expect(element(xml, "video", 'name="Rounded corners"')).toContain(
      'lane="3"'
    );
    expect(element(xml, "title", 'name="Slide 1 caption"')).toContain(
      'lane="4"'
    );
    expect(
      styled([captioned], { look }).mediaFiles.some((media) => media.holes)
    ).toBe(false);
  });

  it("zooms each slide on the beats, in the slide's own time", () => {
    const { xml } = styled([makeSlide("a", ["p"]), makeSlide("b", ["p"])], {
      beatPulse: { beats: [1, 2.7, 4], strength: 0.05 },
    });
    const [first, second] = xml
      .split("<ref-clip")
      .filter((part) => part.includes('name="Slide '))
      .slice(-2);
    const peak = (time: string) => `time="${time}" value="1.05 1.05"`;
    expect(first).toContain(peak("3000/3000s"));
    expect(first).toContain(peak("8100/3000s"));
    expect(first).not.toContain(peak("12000/3000s"));
    expect(second).toContain(peak("600/3000s"));
    expect(second).toContain(peak("4500/3000s"));
  });

  it("adds no keyframes without a pulse", () => {
    const { xml } = styled([makeSlide("a", ["p"])], {
      beatPulse: { beats: [1, 2], strength: 0 },
    });
    expect(xml).not.toContain("<keyframe ");
  });

  it("rests at full size until the rise just before a beat", () => {
    const { xml } = styled([makeSlide("a", ["p"])], {
      beatPulse: { beats: [1], strength: 0.04 },
    });
    expect(xml).toContain('time="2800/3000s" value="1 1"');
    expect(xml).toContain('time="3000/3000s" value="1.04 1.04"');
  });
});
