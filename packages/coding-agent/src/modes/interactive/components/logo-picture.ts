// The full logo as a real picture, for terminals with the Kitty graphics protocol, such as Ghostty.

import { crc32, deflateSync } from "node:zlib";
import { getCapabilities, renderImage } from "@earendil-works/pi-tui";
import { LOGO, LOGO_COLORS } from "./orchestra-logo.ts";

export interface LogoPicture {
	/** Draws the picture from the cell it is written to, without moving the cursor. */
	sequence: string;
	columns: number;
	rows: number;
}

/** Terminal lines the picture takes. Half blocks need nine for the same drawing. */
const PICTURE_ROWS = 6;

/** Makes the full logo's picture, or undefined where the terminal cannot show it. Reuse `imageId` for the same place. */
export function createLogoPicture(imageId: number): LogoPicture | undefined {
	// iTerm2's own protocol is off in fullscreen mode, so only Kitty's counts.
	if (getCapabilities().images !== "kitty") return undefined;
	const { base64, widthPx, heightPx } = logoPng();
	const image = renderImage(
		base64,
		{ widthPx, heightPx },
		{ maxHeightCells: PICTURE_ROWS, imageId, moveCursor: false },
	);
	return image ?? undefined;
}

/** Picture pixels per side of one logo pixel. Enough that scaling down keeps the edges sharp. */
const PIXEL_SIZE = 16;

let png: { base64: string; widthPx: number; heightPx: number } | undefined;

function logoPng(): { base64: string; widthPx: number; heightPx: number } {
	if (png) return png;
	const widthPx = LOGO.rows[0]!.length * PIXEL_SIZE;
	const heightPx = LOGO.rows.length * PIXEL_SIZE;
	const header = Buffer.alloc(13);
	header.writeUInt32BE(widthPx, 0);
	header.writeUInt32BE(heightPx, 4);
	header.set([8, 6], 8); // 8 bits per channel, RGBA
	const scanlines = LOGO.rows.flatMap((row) => {
		const pixels = [...row].flatMap((pixel) => {
			const rgba = pixel === "." ? [0, 0, 0, 0] : [...LOGO_COLORS[pixel]!, 255];
			return Array.from({ length: PIXEL_SIZE }, () => rgba).flat();
		});
		// Each scanline starts with its filter type, 0 for none.
		return Array.from({ length: PIXEL_SIZE }, () => Buffer.from([0, ...pixels]));
	});
	const file = Buffer.concat([
		Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
		pngChunk("IHDR", header),
		pngChunk("IDAT", deflateSync(Buffer.concat(scanlines))),
		pngChunk("IEND", Buffer.alloc(0)),
	]);
	png = { base64: file.toString("base64"), widthPx, heightPx };
	return png;
}

function pngChunk(type: string, data: Buffer): Buffer {
	const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
	const chunk = Buffer.alloc(body.length + 8);
	chunk.writeUInt32BE(data.length, 0);
	chunk.set(body, 4);
	chunk.writeUInt32BE(crc32(body), body.length + 4);
	return chunk;
}
