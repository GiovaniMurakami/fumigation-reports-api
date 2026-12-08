const esbuild = require("esbuild");

esbuild.build({
  entryPoints: ["src/handler.ts", "src/local.ts", "src/purgeRelatorios.ts"],
  bundle: true,
  platform: "node",
  target: "node22",
  outdir: "build",
  sourcemap: true,
  external: [
    "@aws-sdk/client-s3",
    "@aws-sdk/s3-request-presigner",
    "@aws-sdk/client-dynamodb",
    "@aws-sdk/lib-dynamodb",
  ],
}).catch(() => process.exit(1));
