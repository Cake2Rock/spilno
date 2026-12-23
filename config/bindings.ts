/** Local-only storage names. No production database identity is included. */
export const bindings = {
  main: "./worker/index.ts",
  compatibility_flags: ["nodejs_compat"],
  d1_databases: [
    {
      binding: "DB",
      database_name: "spilno-local",
      database_id: "00000000-0000-4000-8000-000000000000",
    },
  ],
  r2_buckets: [{ binding: "BUCKET", bucket_name: "spilno-local-files" }],
};
