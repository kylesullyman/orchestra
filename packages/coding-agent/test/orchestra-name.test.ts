import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const CONFIG_URL = new URL("../src/config.ts", import.meta.url).href;
const RESOLVER_URL = new URL("../src/experimental/source-resolver.ts", import.meta.url).href;
const PACKAGE_ROOT = fileURLToPath(new URL("..", import.meta.url));

describe("orchestra name", () => {
	it("is used for the app, its config directory and its environment variables outside the test configuration", () => {
		const env = { ...process.env };
		delete env.ORCHESTRA_TEST_UPSTREAM_NAMES;
		const script = `import { APP_NAME, CONFIG_DIR_NAME, ENV_AGENT_DIR } from ${JSON.stringify(CONFIG_URL)};
console.log([APP_NAME, CONFIG_DIR_NAME, ENV_AGENT_DIR].join(" "));`;
		const output = execFileSync(
			process.execPath,
			["--import", RESOLVER_URL, "--input-type=module", "--eval", script],
			{ cwd: PACKAGE_ROOT, env, encoding: "utf-8" },
		);
		expect(output.trim()).toBe("orchestra .orchestra ORCHESTRA_CODING_AGENT_DIR");
	});
});
