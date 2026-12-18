const { spawnSync } = require("node:child_process");
const command = process.platform === "win32" ? "npm.cmd" : "npm";
function run(args, env = process.env) {
  const result = spawnSync(command, args, { stdio: "inherit", env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (process.env.RENDER_SERVICE_ID === "srv-dbop5brbc2fs73cqcp10" || process.env.RPL_STAGING === "true") {
  for (const [product, path] of [["solver", "/"], ["bankroll", "/bankroll/"], ["home-cash", "/home-cash/"]]) {
    run(["--workspace", `@river-poker-lab/${product}-frontend`, "run", "build", "--", `--base=${path}`], {
      ...process.env, VITE_API_URL: `${path}api`,
    });
  }
} else {
  run(["run", "build", "--workspaces", "--if-present"]);
}
