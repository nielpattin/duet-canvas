import { T } from "@tldraw/validate";

// One shape for an image, GIF or video together with its caption. The server
// owns the same props in server/src/mediaCard.ts; schema.test.ts keeps them equal.
export const MEDIA_CARD = "media-card";

/** Height of the caption strip under the picture. */
export const CAPTION_H = 48;

export interface MediaCardProps {
  /** Picture width. */
  w: number;
  /** Picture height (the caption strip comes on top of this). */
  h: number;
  kind: "image" | "video";
  /** Where the file is served from, e.g. /uploads/<uuid>-name.png */
  src: string;
  mimeType: string;
  name: string;
  caption: string;
}

export const mediaCardProps = {
  w: T.number,
  h: T.number,
  kind: T.literalEnum("image", "video"),
  src: T.string,
  mimeType: T.string,
  name: T.string,
  caption: T.string,
};

declare module "@tldraw/tlschema" {
  interface TLGlobalShapePropsMap {
    "media-card": MediaCardProps;
  }
}
