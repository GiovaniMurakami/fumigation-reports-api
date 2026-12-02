const esbuild = require("esbuild");

esbuild.build({
  entryPoints: ["src/handler.ts", "src/local.ts", "src/whatsappDiario.ts"],
  bundle: true,
  platform: "node",
  target: "node22",
  outdir: "build",
  sourcemap: true,
  external: ["@aws-sdk/client-s3", "@aws-sdk/s3-request-presigner"],
}).catch(() => process.exit(1));