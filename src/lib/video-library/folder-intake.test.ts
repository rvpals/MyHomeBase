import { describe, expect, it } from "vitest";
import {
  describePickedVideo,
  describeVideoNfo,
  fitNfoPersonalNote,
  findRelatedFiles,
  findScreenshotFileNames,
  isScreenshotFileName,
  findSameNameFiles,
  relatedFileRank,
  findNfoFileName,
  findThumbnailFileName,
  folderBaseName,
  isPathInside,
  parseIntakeFolderName,
  parseVideoNfo,
} from "./folder-intake";

describe("fitNfoPersonalNote", () => {
  it("keeps a note that fits, trimmed", () => {
    expect(fitNfoPersonalNote("  a note ")).toEqual({ personalNote: "a note", cut: false });
    expect(fitNfoPersonalNote("")).toEqual({ personalNote: "", cut: false });
  });

  it("cuts a note over 2,000 characters and says it did, never splitting a character", () => {
    expect(fitNfoPersonalNote("x".repeat(2005))).toEqual({ personalNote: "x".repeat(2000), cut: true });
    // An emoji (two UTF-16 units) straddling the cut is dropped whole.
    const straddling = fitNfoPersonalNote(`${"x".repeat(1999)}😀tail`);
    expect(straddling).toEqual({ personalNote: "x".repeat(1999), cut: true });
  });
});

describe("parseIntakeFolderName", () => {
  it("reads the ID, ignores the [company] and takes the description", () => {
    expect(parseIntakeFolderName("ABP-073 [Prestige] - some text description")).toEqual({
      videoCode: "ABP-073",
      company: "Prestige",
      description: "some text description",
    });
  });

  it("copes with no company, no description, and a lower-case ID", () => {
    expect(parseIntakeFolderName("abp-073 - Text")).toMatchObject({ videoCode: "ABP-073", company: "", description: "Text" });
    expect(parseIntakeFolderName("ABP-073 [Prestige]")).toMatchObject({ videoCode: "ABP-073", description: "" });
    expect(parseIntakeFolderName("ABP-073")).toMatchObject({ videoCode: "ABP-073", description: "" });
  });

  it("keeps a dash inside the description", () => {
    expect(parseIntakeFolderName("ABP-073 [X] - part one - the end").description).toBe("part one - the end");
  });

  it("falls back to guessing when the first word is not a clear ID", () => {
    const parsed = parseIntakeFolderName("Holiday 2026 - Beach day");
    expect(parsed.description).toBe("Beach day");
    expect(parsed.videoCode).not.toBe("HOLIDAY");
  });
});

describe("folder helpers", () => {
  it("takes the last segment of either kind of path", () => {
    expect(folderBaseName("/volume1/media/ABP-073 [P] - x/")).toBe("ABP-073 [P] - x");
    expect(folderBaseName("\\\\NAS\\media\\ABP-073")).toBe("ABP-073");
  });

  it("knows when a folder is inside another, ignoring case and separators", () => {
    expect(isPathInside("/volume1/videos", "/volume1/videos/Drama/x")).toBe(true);
    expect(isPathInside("\\\\NAS\\Videos", "//nas/videos")).toBe(true);
    expect(isPathInside("/volume1/videos", "/volume1/videos2/x")).toBe(false);
    expect(isPathInside("", "/anything")).toBe(false);
  });

  it("finds <ID>.nfo, else the only .nfo, and fanart.jpg in any case", () => {
    expect(findNfoFileName(["a.mp4", "abp-073.NFO", "other.nfo"], "ABP-073")).toBe("abp-073.NFO");
    expect(findNfoFileName(["movie.nfo"], "ABP-073")).toBe("movie.nfo");
    expect(findNfoFileName(["one.nfo", "two.nfo"], "ABP-073")).toBeUndefined();
    expect(findThumbnailFileName(["poster.jpg", "FanArt.JPEG"], "ABP-073")).toBe("FanArt.JPEG");
    expect(findThumbnailFileName(["poster.jpg"], "ABP-073")).toBeUndefined();
  });

  it("finds the folder's <ID>_SS_##.jpg screenshots, in number order, at most max (2026-12-27)", () => {
    const names = ["DEVR-0333_SS_02.jpg", "fanart.jpg", "devr-0333_ss_01.JPEG", "DEVR-0333_SS_10.jpg", "OTHER-1_SS_01.jpg", "DEVR-0333.jpg"];
    expect(findScreenshotFileNames(names, "DEVR-0333", 3)).toEqual(["devr-0333_ss_01.JPEG", "DEVR-0333_SS_02.jpg", "DEVR-0333_SS_10.jpg"]);
    expect(findScreenshotFileNames(names, "DEVR-0333", 2)).toEqual(["devr-0333_ss_01.JPEG", "DEVR-0333_SS_02.jpg"]);
    expect(findScreenshotFileNames(names, "", 3)).toEqual([]);
    // A screenshot is never the thumbnail.
    expect(findThumbnailFileName(names, "DEVR-0333")).toBe("DEVR-0333.jpg");
  });

  it("never offers a picked video's _SS_ screenshot as its thumbnail", () => {
    expect(findRelatedFiles(["ABP-4444_SS_01.jpg", "ABP-4444.mp4"], "ABP-4444").thumbnailFileName).toBeUndefined();
    expect(isScreenshotFileName("ABP-4444_SS_01.jpg")).toBe(true);
    expect(isScreenshotFileName("ABP-4444.jpg")).toBe(false);
  });

  it("takes <ID>.jpg for the thumbnail before fanart.jpg, any case", () => {
    expect(findThumbnailFileName(["fanart.jpg", "abp-073.JPG"], "ABP-073")).toBe("abp-073.JPG");
    expect(findThumbnailFileName(["fanart.jpg", "ABP-073.jpeg"], "ABP-073")).toBe("ABP-073.jpeg");
    // Another release's cover is not this one's.
    expect(findThumbnailFileName(["ABP-074.jpg", "fanart.jpg"], "ABP-073")).toBe("fanart.jpg");
    // No ID: only fanart can match.
    expect(findThumbnailFileName([".jpg", "fanart.jpg"], "")).toBe("fanart.jpg");
    expect(findThumbnailFileName(["ABP-073.png"], "ABP-073")).toBeUndefined();
  });
});

const NFO = `<?xml version="1.0" encoding="UTF-8"?>
<movie>
  <title>A Title &amp; More</title>
  <tagline>The tagline</tagline>
  <plot><![CDATA[Line one.
  Line   two.]]></plot>
  <genre>Drama</genre>
  <genre>Romance</genre>
  <genre>drama</genre>
  <actor><name> Actor One </name><role>Lead</role></actor>
  <actor><name>Actor &#x54;wo</name></actor>
</movie>`;

describe("parseVideoNfo / describeVideoNfo", () => {
  it("reads title, tagline, plot, every genre and every actor's name", () => {
    expect(parseVideoNfo(NFO)).toEqual({
      title: "A Title & More",
      tagline: "The tagline",
      plot: "Line one. Line two.",
      genres: ["Drama", "Romance"],
      actors: ["Actor One", "Actor Two"],
      personalNote: "",
    });
  });

  it("reads <personal_note> outside any <actor>, decoded, and keeps it out of the description (2026-12-22)", () => {
    const xml =
      "<movie><title>T</title><actor><name>A</name><personal_note>Not this</personal_note></actor>" +
      "<plot>P</plot><personal_note>hotel &amp; bar</personal_note></movie>";
    const nfo = parseVideoNfo(xml);
    expect(nfo.personalNote).toBe("hotel & bar");
    expect(describeVideoNfo(nfo)).toBe("Title = T\nPlot = P\nActor = A");
  });

  it("reads the note exactly as Video Library Preparation writes it", () => {
    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<movie>\n  <plot>The plot.</plot>\n  <personal_note>some note</personal_note>\n</movie>\n';
    expect(parseVideoNfo(xml).personalNote).toBe("some note");
  });

  it("splits a comma-packed <genre> into separate genres, de-duplicated", () => {
    expect(
      parseVideoNfo("<movie><genre>Drama, Romance ,drama</genre><genre>Comedy，Short、Romance</genre><genre> , </genre></movie>")
        .genres,
    ).toEqual(["Drama", "Romance", "Comedy", "Short"]);
  });

  it("does not take an actor's own title-like tags for the movie's", () => {
    expect(parseVideoNfo("<movie><actor><name>A</name><title>Not this</title></actor><title>This</title></movie>").title).toBe(
      "This",
    );
  });

  it("writes key = value lines, skipping what is missing", () => {
    expect(describeVideoNfo(parseVideoNfo(NFO))).toBe(
      [
        "Title = A Title & More",
        "Tagline = The tagline",
        "Plot = Line one. Line two.",
        "Genre = Drama, Romance",
        "Actor = Actor One, Actor Two",
      ].join("\n"),
    );
    expect(describeVideoNfo(parseVideoNfo("<movie><genre>Sea</genre></movie>"))).toBe("Genre = Sea");
    expect(describeVideoNfo(parseVideoNfo("not xml at all"))).toBe("");
  });

  it("keeps the description under its 5,000-character cap", () => {
    const long = describeVideoNfo(parseVideoNfo(`<plot>${"x".repeat(6000)}</plot>`));
    expect(long.length).toBe(5000);
    expect(long.endsWith("…")).toBe(true);
  });

  it("takes <artist> as an actor too, after the <actor> names, without repeats", () => {
    expect(
      parseVideoNfo("<movie><actor><name>Ann</name></actor><artist>Bea</artist><artist>ann</artist></movie>").actors,
    ).toEqual(["Ann", "Bea"]);
  });
});

describe("relatedFileRank / findRelatedFiles (pick files on the NAS)", () => {
  it("ranks the bare ID first, then a name starting with it, then one containing it", () => {
    expect(relatedFileRank("ABP-4444.jpg", "ABP-4444")).toBe(0);
    expect(relatedFileRank("ABP-4444-poster.jpg", "ABP-4444")).toBe(1);
    expect(relatedFileRank("ABP-4444 (my description).nfo", "ABP-4444")).toBe(1);
    expect(relatedFileRank("[HD] ABP-4444.jpg", "ABP-4444")).toBe(2);
  });

  it("ignores case and the separator", () => {
    expect(relatedFileRank("abp4444.JPG", "ABP-4444")).toBe(0);
    expect(relatedFileRank("ABP_4444.nfo", "ABP-4444")).toBe(0);
    expect(relatedFileRank("abp 4444.nfo", "ABP-4444")).toBe(0);
  });

  it("never matches a longer ID or one glued to other letters", () => {
    expect(relatedFileRank("ABP-44440.jpg", "ABP-4444")).toBeUndefined();
    expect(relatedFileRank("XABP-4444.jpg", "ABP-4444")).toBeUndefined();
    expect(relatedFileRank("ABP-4445.jpg", "ABP-4444")).toBeUndefined();
    expect(relatedFileRank("anything.jpg", "")).toBeUndefined();
  });

  it("finds the closest .nfo and .jpg among a folder of many releases", () => {
    const folder = [
      "ABP-4444 (my description).mp4",
      "ABP-4444-poster.jpg",
      "ABP-4444.jpg",
      "ABP-4444.nfo",
      "ABP-4445 (another).mp4",
      "ABP-4445.jpg",
      "ABP-4445.nfo",
      "fanart.jpg",
    ];
    expect(findRelatedFiles(folder, "ABP-4444")).toEqual({ nfoFileName: "ABP-4444.nfo", thumbnailFileName: "ABP-4444.jpg" });
    expect(findRelatedFiles(folder, "ABP-4445")).toEqual({ nfoFileName: "ABP-4445.nfo", thumbnailFileName: "ABP-4445.jpg" });
  });

  it("takes a .jpeg, never fanart.jpg, and finds nothing for a video with no ID", () => {
    expect(findRelatedFiles(["abp-4444.JPEG", "fanart.jpg"], "ABP-4444")).toEqual({
      nfoFileName: undefined,
      thumbnailFileName: "abp-4444.JPEG",
    });
    expect(findRelatedFiles(["fanart.jpg", "a.nfo"], "ABP-4444")).toEqual({ nfoFileName: undefined, thumbnailFileName: undefined });
    expect(findRelatedFiles(["ABP-4444.jpg"], "")).toEqual({});
  });
});

describe("findSameNameFiles (2026-12-15)", () => {
  const NAMES = [
    "A123.mp4",
    "A123.srt",
    "a123.TXT",
    "A123.nfo",
    "A123.jpg",
    "A123.mkv",
    "A1234.srt",
    "A123-poster.jpg",
    "A123 (text).srt",
    "A123",
    "B9.srt",
  ];

  it("finds the files named like the video but for the extension, ignoring case, A–Z", () => {
    expect(findSameNameFiles(NAMES, "A123.mp4")).toEqual(["A123.jpg", "A123.nfo", "A123.srt", "a123.TXT"]);
  });

  it("leaves out the excluded .nfo and .jpg, other video files, and the video itself", () => {
    expect(findSameNameFiles(NAMES, "A123.mp4", ["a123.NFO", "A123.jpg", undefined])).toEqual(["A123.srt", "a123.TXT"]);
    expect(findSameNameFiles(["A123.mp4"], "A123.mp4")).toEqual([]);
  });

  it("matches a name with spaces and brackets literally", () => {
    expect(findSameNameFiles(NAMES, "A123 (text).mp4")).toEqual(["A123 (text).srt"]);
  });
});

describe("describePickedVideo", () => {
  it("puts the file name's text first, then the .nfo lines after a blank line", () => {
    expect(describePickedVideo("my description", "Title = T\nGenre = Drama")).toBe("my description\n\nTitle = T\nGenre = Drama");
    expect(describePickedVideo("", "Title = T")).toBe("Title = T");
    expect(describePickedVideo(" text ", "")).toBe("text");
  });

  it("keeps it under the 5,000-character cap", () => {
    const long = describePickedVideo("x".repeat(3000), "y".repeat(3000));
    expect(long.length).toBe(5000);
    expect(long.endsWith("…")).toBe(true);
  });
});
