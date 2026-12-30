import { crc32, deflateSync } from "node:zlib";
import { getCapabilities, getCellDimensions, renderImage } from "@earendil-works/pi-tui";
import { LOGO, LOGO_COLORS } from "./orchestra-logo.ts";

/** Terminal lines and columns the image covers. The same drawing in half blocks takes 9 lines and 28 columns. */
export const LOGO_IMAGE_ROWS = 7;
export const LOGO_IMAGE_COLUMNS = 22;

/** The full logo as a terminal image, cut into one strip per terminal line so that text can stand beside it. */
export interface LogoImage {
	/** The escape sequence that draws each line's strip at the cursor. */
	strips: string[];
	/** Columns one pixel of the drawing covers; in half blocks it is 1. */
	pixelColumns: number;
}

/**
 * Renders the full logo with all its pixels, but smaller than half blocks can. Undefined in terminals
 * without Kitty graphics, and in iTerm2, which asks for permission before it shows an image. `imageIds` holds one image
 * ID per strip.
 */
export function logoImage(imageIds: readonly number[]): LogoImage | undefined {
	if (getCapabilities().images !== "kitty") return undefined;
	const { widthPx: cellWidth, heightPx: cellHeight } = getCellDimensions();
	const { rows } = LOGO;
	// Whole numbers keep the drawing's pixels equally large and sharp. Width and height scale on their own, because
	// half blocks also follow the shape of the terminal's cells.
	const scaleX = Math.max(1, Math.floor((LOGO_IMAGE_COLUMNS * cellWidth) / rows[0]!.length));
	const scaleY = Math.max(1, Math.floor((LOGO_IMAGE_ROWS * cellHeight) / rows.length));
	const width = LOGO_IMAGE_COLUMNS * cellWidth;
	const top = Math.floor((LOGO_IMAGE_ROWS * cellHeight - rows.length * scaleY) / 2);
	const strips = Array.from({ length: LOGO_IMAGE_ROWS }, (_, strip) => {
		const png = encodePng(width, cellHeight, (x, y) => {
			const row = rows[Math.floor((strip * cellHeight + y - top) / scaleY)];
			return LOGO_COLORS[row?.[Math.floor(x / scaleX)] ?? "."];
		}).toString("base64");
		const size = { widthPx: width, heightPx: cellHeight };
		return renderImage(png, size, { maxWidthCells: LOGO_IMAGE_COLUMNS, imageId: imageIds[strip], moveCursor: false })!
			.sequence;
	});
	return { strips, pixelColumns: scaleX / cellWidth };
}

/** Encodes a PNG whose pixels are opaque colors, or transparent where `color` returns undefined. */
function encodePng(
	width: number,
	height: number,
	color: (x: number, y: number) => readonly [number, number, number] | undefined,
): Buffer {
	const chunk = (type: string, data: Buffer) => {
		const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
		const result = Buffer.alloc(body.length + 8);
		result.writeUInt32BE(data.length, 0);
		body.copy(result, 4);
		result.writeUInt32BE(crc32(body), body.length + 4);
		return result;
	};
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header[8] = 8; // Bits per channel
	header[9] = 6; // RGBA
	// Each line starts with its filter type, 0 for none.
	const stride = 1 + width * 4;
	const pixels = Buffer.alloc(stride * height);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const rgb = color(x, y);
			if (rgb) pixels.set([...rgb, 255], y * stride + 1 + x * 4);
		}
	}
	const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	return Buffer.concat([
		signature,
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(pixels)),
		chunk("IEND", Buffer.alloc(0)),
	]);
}
