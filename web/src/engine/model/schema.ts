import { createTLSchema, defaultShapeSchemas } from "@tldraw/tlschema";
import { MEDIA_CARD, mediaCardProps } from "./mediaCard.ts";

// createTLSchema replaces the default shapes when given any, so spread them back in.
export const canvasSchema = createTLSchema({
  shapes: { ...defaultShapeSchemas, [MEDIA_CARD]: { props: mediaCardProps } },
});
