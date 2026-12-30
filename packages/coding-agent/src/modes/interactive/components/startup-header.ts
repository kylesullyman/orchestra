import {
	allocateImageId,
	type Component,
	isAppleTerminalSession,
	type TuiMouseEvent,
	type TuiMouseEventResult,
} from "@earendil-works/pi-tui";
import { createLogoPicture, type LogoPicture } from "./logo-picture.ts";
import { type Logo, logoDrawing, logoLines, MEDIUM_LOGO, SMALL_LOGO } from "./orchestra-logo.ts";
import { ThemedText } from "./themed-text.ts";

/** Columns kept free at both edges of the header. */
const PADDING = 1;
/** Columns between the logo and the text. */
const GAP = 2;
/** The narrowest text the picture or the medium logo may leave beside it. */
const MIN_TEXT_WIDTH = 48;
/** The narrowest text the small logo may leave beside it. */
const MIN_TEXT_WIDTH_SMALL = 20;

/** What the header shows beside its text. `width` and `height` are in cells. */
type Art =
	| { kind: "drawing"; logo: Logo; width: number; height: number }
	| { kind: "picture"; sequence: string; width: number; height: number };

function drawing(logo: Logo): Art {
	const { rows } = logoDrawing(logo);
	return { kind: "drawing", logo, width: rows[0]!.length, height: rows.length / 2 };
}

/**
 * The built-in startup header: the logo with the version and key hints beside it. Text shorter than the logo is
 * centered on it. Terminals too narrow for a logo show the text alone.
 */
export class StartupHeader implements Component {
	/** Called on a click on the logo. */
	onLogoClick: (() => void) | undefined;
	private readonly text: ThemedText;
	private readonly showImages: () => boolean;
	private readonly pictureId = allocateImageId();
	private expanded: boolean;
	private picture: LogoPicture | undefined;
	private art: Art | undefined;
	private cache: { width: number; textLines: readonly string[]; lines: string[] } | undefined;

	constructor(
		getCollapsedText: () => string,
		getExpandedText: () => string,
		expanded: boolean,
		showImages: () => boolean,
	) {
		this.expanded = expanded;
		this.showImages = showImages;
		this.text = new ThemedText(() => (this.expanded ? getExpandedText() : getCollapsedText()), 0, 0);
	}

	setExpanded(expanded: boolean): void {
		this.expanded = expanded;
		this.text.invalidate();
		this.cache = undefined;
	}

	/** Also called once the terminal reports its cell size, which the picture's width depends on. */
	invalidate(): void {
		this.text.invalidate();
		this.picture = undefined;
		this.cache = undefined;
	}

	render(width: number): readonly string[] {
		if (this.cache?.width !== width) this.art = this.chooseArt(width);
		const art = this.art;
		const textLines = this.text.render(art ? textWidthBeside(art, width) : Math.max(1, width - PADDING * 2));
		if (this.cache?.width === width && this.cache.textLines === textLines) return this.cache.lines;

		const padding = " ".repeat(width > PADDING * 2 ? PADDING : 0);
		const artLines = art?.kind === "drawing" ? logoLines(art.logo) : art ? [art.sequence] : [];
		const blank = " ".repeat(art?.width ?? 0);
		const gap = " ".repeat(art ? GAP : 0);
		const spare = Math.max(0, (art?.height ?? 0) - textLines.length);
		// The picture's first line holds only the picture: text after it would be written over it.
		const textTop = art?.kind === "picture" ? Math.max(1, Math.ceil(spare / 2)) : Math.floor(spare / 2);
		const lines = Array.from({ length: Math.max(art?.height ?? 0, textTop + textLines.length) }, (_, row) => {
			const text = textLines[row - textTop];
			return padding + (artLines[row] ?? blank) + (text === undefined ? "" : gap + text);
		});
		this.cache = { width, textLines, lines };
		return lines;
	}

	handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
		if (event.type !== "click" || !this.art || !this.onLogoClick) return undefined;
		const column = event.x - PADDING;
		if (column < 0 || column >= this.art.width || event.y >= this.art.height) return undefined;
		this.onLogoClick();
		return { handled: true };
	}

	private chooseArt(width: number): Art | undefined {
		const large = this.largeArt();
		if (large && textWidthBeside(large, width) >= MIN_TEXT_WIDTH) return large;
		const small = drawing(SMALL_LOGO);
		return textWidthBeside(small, width) >= MIN_TEXT_WIDTH_SMALL ? small : undefined;
	}

	private largeArt(): Art | undefined {
		if (this.showImages()) {
			this.picture ??= createLogoPicture(this.pictureId);
			if (this.picture) {
				const { sequence, columns, rows } = this.picture;
				return { kind: "picture", sequence, width: columns, height: rows };
			}
		}
		// Apple Terminal misplaces the half blocks that the medium logo needs.
		return isAppleTerminalSession() ? undefined : drawing(MEDIUM_LOGO);
	}
}

function textWidthBeside(art: Art, width: number): number {
	return width - art.width - GAP - PADDING * 2;
}
