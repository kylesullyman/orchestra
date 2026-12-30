import {
	allocateImageId,
	type Component,
	getCapabilities,
	isAppleTerminalSession,
	type TuiMouseEvent,
	type TuiMouseEventResult,
	truncateToWidth,
} from "@earendil-works/pi-tui";
import { LOGO, type Logo, logoDrawing, logoLines, SMALL_LOGO } from "./orchestra-logo.ts";
import { LOGO_IMAGE_COLUMNS, LOGO_IMAGE_ROWS, type LogoImage, logoImage } from "./orchestra-logo-image.ts";
import { titleLines } from "./orchestra-title.ts";
import { ThemedText } from "./themed-text.ts";

/** Where the full logo is on screen: its top-left cell, and the columns one pixel of the drawing covers. */
export interface LogoOrigin {
	column: number;
	row: number;
	pixelColumns: number;
}

/** Columns kept free at both edges of the header. */
const PADDING = 1;
/** Columns between the logo and the text. */
const GAP = 2;
/** Each logo with the narrowest text it may leave beside it. The first one that fits shows; 80 columns fit the full one. */
const LOGO_CHOICES: ReadonlyArray<{ logo: Logo; minTextWidth: number }> = [
	{ logo: LOGO, minTextWidth: 48 },
	{ logo: SMALL_LOGO, minTextWidth: 20 },
];
/**
 * For Apple Terminal, which misplaces half blocks and can only show the full logo simplified, and for iTerm2, which asks
 * for permission before it shows the full logo as an image.
 */
const SMALL_LOGO_CHOICES = LOGO_CHOICES.filter(({ logo }) => logo === SMALL_LOGO);

/**
 * The built-in startup header: the logo with the title, version and key hints beside it. Title and text shorter than
 * the logo are centered on it. Terminals too narrow for a logo show the title and text alone. The full logo is an image,
 * which is smaller, where the terminal has Kitty graphics and the settings allow images.
 */
export class StartupHeader implements Component {
	/** Called on a click on the logo. `origin` is the full logo's place on screen. */
	onLogoClick: ((origin: LogoOrigin | undefined) => void) | undefined;
	private readonly text: ThemedText;
	private readonly getShowImages: () => boolean;
	private readonly imageIds = Array.from({ length: LOGO_IMAGE_ROWS }, allocateImageId);
	private expanded: boolean;
	private logo: Logo | undefined;
	/** Set while the full logo shows as an image. */
	private image: LogoImage | undefined;
	private cache: { width: number; showImages: boolean; textLines: readonly string[]; lines: string[] } | undefined;

	constructor(
		getCollapsedText: () => string,
		getExpandedText: () => string,
		expanded: boolean,
		getShowImages: () => boolean,
	) {
		this.getShowImages = getShowImages;
		this.expanded = expanded;
		this.text = new ThemedText(() => (this.expanded ? getExpandedText() : getCollapsedText()), 0, 0);
	}

	setExpanded(expanded: boolean): void {
		this.expanded = expanded;
		this.invalidate();
	}

	invalidate(): void {
		this.text.invalidate();
		this.cache = undefined;
	}

	render(width: number): readonly string[] {
		const showImages = this.getShowImages();
		if (this.cache?.width === width && this.cache.showImages === showImages) {
			const textLines = this.text.render(this.textWidth(width));
			if (this.cache.textLines === textLines) return this.cache.lines;
		}

		const image = showImages ? logoImage(this.imageIds) : undefined;
		const choices = isAppleTerminalSession() || isITerm2Session() ? SMALL_LOGO_CHOICES : LOGO_CHOICES;
		const choice = choices.find(({ logo, minTextWidth }) => {
			const columns = logo === LOGO && image ? LOGO_IMAGE_COLUMNS : logo.rows[0]!.length;
			return width - columns - GAP - PADDING * 2 >= minTextWidth;
		});
		this.logo = choice?.logo;
		this.image = this.logo === LOGO ? image : undefined;

		const availableWidth = this.textWidth(width);
		const textLines = this.text.render(availableWidth);
		const content = [
			...titleLines(availableWidth).map((line) => truncateToWidth(line, availableWidth, "")),
			"",
			...textLines,
		];
		const padding = " ".repeat(width > PADDING * 2 ? PADDING : 0);
		const art = this.logo && !this.image ? logoLines(this.logo) : [];
		const artRows = this.image?.strips.length ?? art.length;
		const blank = " ".repeat(this.logoColumns());
		const gap = " ".repeat(this.logo ? GAP : 0);
		const contentTop = Math.max(0, Math.floor((artRows - content.length) / 2));
		const lines = Array.from({ length: Math.max(artRows, content.length) }, (_, row) => {
			const line = padding + (art[row] ?? blank) + gap + (content[row - contentTop] ?? "");
			// The strip comes after the text, which would erase it in terminals that keep images in cells.
			const strip = this.image?.strips[row];
			return strip === undefined ? line : `${line}\x1b[${PADDING + 1}G${strip}`;
		});
		this.cache = { width, showImages, textLines, lines };
		return lines;
	}

	handleMouse(event: TuiMouseEvent): TuiMouseEventResult | undefined {
		if (event.type !== "click" || !this.logo || !this.onLogoClick) return undefined;
		const column = event.x - PADDING;
		const rows = this.image?.strips.length ?? logoDrawing(this.logo).rows.length / 2;
		if (column < 0 || column >= this.logoColumns() || event.y >= rows) return undefined;
		const pixelColumns = this.image?.pixelColumns ?? 1;
		this.onLogoClick(
			this.logo === LOGO
				? { column: event.screenX - column, row: event.screenY - event.y, pixelColumns }
				: undefined,
		);
		return { handled: true };
	}

	/** Columns the shown logo covers. */
	private logoColumns(): number {
		if (this.image) return LOGO_IMAGE_COLUMNS;
		return this.logo ? this.logo.rows[0]!.length : 0;
	}

	/** Columns beside the shown logo. */
	private textWidth(width: number): number {
		return Math.max(1, width - PADDING * 2 - (this.logo ? this.logoColumns() + GAP : 0));
	}
}

/** Whether the terminal is iTerm2, also inside tmux, which passes these variables on. */
function isITerm2Session(): boolean {
	// Terminals started from an iTerm2 shell inherit the variables too; those with Kitty graphics are known.
	if (getCapabilities().images === "kitty") return false;
	const { TERM_PROGRAM, LC_TERMINAL, ITERM_SESSION_ID } = process.env;
	return TERM_PROGRAM === "iTerm.app" || LC_TERMINAL === "iTerm2" || Boolean(ITERM_SESSION_ID);
}
